import { randomUUID } from 'node:crypto';
import type { DatabaseClient } from '@cc/db';
import { mapSsoRole } from './roles';

export class AuthFlowError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'AuthFlowError';
  }
}

interface SsoIdentity {
  sub: string;
  email?: string;
  emailVerified?: boolean;
  name?: string;
  role?: unknown;
}

const userInclude = {
  profile: true,
  unitRoles: { include: { role: true, unit: true } },
} as const;

export interface AppUserWithAccess {
  id: string;
  name: string;
  email: string;
  profile: { status: string } | null;
  unitRoles: Array<{ role: { code: string }; unit: { code: string } }>;
}

/**
 * Maps an SSO identity onto the local user table. The SSO `sub` is stored in
 * `user.sso_sub` and reused on every login; a pre-provisioned row may be
 * linked once by email.
 */
export async function resolveAppUser(db: DatabaseClient, identity: SsoIdentity) {
  const mappedRole = mapSsoRole(identity.role);
  if (!mappedRole) {
    throw new AuthFlowError('role_not_allowed', 'Role SSO tidak dikenali Command Center.');
  }

  const email = identity.email?.trim();
  if (!email) {
    throw new AuthFlowError('email_missing', 'SSO tidak mengirim alamat email pengguna.');
  }
  const name = identity.name?.trim() || email.split('@')[0] || 'Pengguna';

  let user = await db.user.findUnique({ where: { ssoSub: identity.sub }, include: userInclude });

  if (!user) {
    const byEmail = await db.user.findUnique({ where: { email }, include: userInclude });
    if (byEmail) {
      if (byEmail.ssoSub && byEmail.ssoSub !== identity.sub) {
        throw new AuthFlowError('account_conflict', 'Email sudah tertaut ke akun SSO lain.');
      }
      user = await db.user.update({
        where: { id: byEmail.id },
        data: {
          ssoSub: identity.sub,
          emailVerified: identity.emailVerified ?? byEmail.emailVerified,
        },
        include: userInclude,
      });
    }
  }

  if (!user) {
    const [role, unit] = await Promise.all([
      db.role.findUnique({ where: { code: mappedRole } }),
      db.unit.findUnique({ where: { code: 'GROUP' } }),
    ]);
    if (!role || !unit) {
      throw new AuthFlowError(
        'role_not_configured',
        `Role ${mappedRole} atau unit GROUP belum tersedia di database.`,
      );
    }

    user = await db.user.create({
      data: {
        id: `usr_${randomUUID()}`,
        name,
        email,
        emailVerified: identity.emailVerified ?? false,
        ssoSub: identity.sub,
        profile: { create: { status: 'ACTIVE', lastActiveAt: new Date() } },
        unitRoles: { create: { unitId: unit.id, roleId: role.id } },
      },
      include: userInclude,
    });
  } else {
    user = await db.user.update({
      where: { id: user.id },
      data: {
        name,
        profile: {
          upsert: {
            create: { status: 'ACTIVE', lastActiveAt: new Date() },
            update: { lastActiveAt: new Date() },
          },
        },
      },
      include: userInclude,
    });
  }

  if (user.profile?.status === 'SUSPENDED') {
    throw new AuthFlowError('account_suspended', 'Akun Command Center Anda sedang ditangguhkan.');
  }

  return user;
}

export function toSessionUser(user: AppUserWithAccess) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    roles: [...new Set(user.unitRoles.map((assignment) => assignment.role.code))],
    units: [...new Set(user.unitRoles.map((assignment) => assignment.unit.code))],
  };
}
