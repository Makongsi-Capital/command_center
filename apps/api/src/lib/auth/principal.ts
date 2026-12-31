import type { DatabaseClient } from '@cc/db';
import { forbidden } from '../http/errors';
import type { SsoConfig } from './config';
import { verifyAccessToken } from './oidc';
import { mapSsoRole } from './roles';

const SYSTEM_ADMIN_ROLE = 'system_admin';

export interface Principal {
  userId: string | null;
  name: string;
  email: string | null;
  roles: string[];
  permissions: Set<string>;
  unitRoles: Array<{ role: string; unit: string }>;
}

const principals = new WeakMap<Request, Principal>();

export function setPrincipal(request: Request, principal: Principal): void {
  principals.set(request, principal);
}

export function getPrincipal(request: Request): Principal | undefined {
  return principals.get(request);
}

interface UserWithAccess {
  id: string;
  name: string;
  email: string;
  unitRoles: Array<{
    role: { code: string; permissions?: Array<{ permission: { code: string } }> };
    unit: { code: string };
  }>;
}

export function principalFromUser(user: UserWithAccess): Principal {
  const permissions = new Set<string>();
  const unitRoles: Array<{ role: string; unit: string }> = [];

  for (const assignment of user.unitRoles) {
    unitRoles.push({ role: assignment.role.code, unit: assignment.unit.code });
    for (const entry of assignment.role.permissions ?? []) {
      permissions.add(entry.permission.code);
    }
  }

  return {
    userId: user.id,
    name: user.name,
    email: user.email,
    roles: [...new Set(unitRoles.map((assignment) => assignment.role))],
    permissions,
    unitRoles,
  };
}

export function hasPermission(principal: Principal, permission: string): boolean {
  return principal.permissions.has(permission);
}

export function isSystemAdmin(principal: Principal): boolean {
  return principal.roles.includes(SYSTEM_ADMIN_ROLE);
}

/**
 * Unit scope: `system_admin` reaches every unit; other roles only the units
 * they are assigned to. When no unit is supplied the check is global.
 */
export function canUseUnit(principal: Principal, unitCode?: string): boolean {
  if (!unitCode || isSystemAdmin(principal)) return true;
  const target = unitCode.trim().toUpperCase();
  return principal.unitRoles.some((assignment) => assignment.unit === target);
}

/**
 * Enforces an action permission (optionally scoped to a unit) on the current
 * request. When SSO is not configured the auth guard is disabled (development
 * bypass), so there is no principal and the check is skipped to preserve the
 * existing dev behaviour.
 */
export function assertPermission(request: Request, permission: string, unitCode?: string): void {
  const principal = getPrincipal(request);
  if (!principal) return;
  if (!hasPermission(principal, permission) || !canUseUnit(principal, unitCode)) {
    throw forbidden();
  }
}

export async function resolveBearerPrincipal(
  db: DatabaseClient,
  config: SsoConfig,
  token: string,
): Promise<Principal | null> {
  const payload = await verifyAccessToken(config, token);
  const sub = typeof payload.sub === 'string' ? payload.sub : null;
  const email = typeof payload.email === 'string' ? payload.email : null;

  const user =
    sub || email
      ? await db.user.findFirst({
          where: sub ? { ssoSub: sub } : { email: email as string },
          include: {
            profile: true,
            unitRoles: {
              include: {
                role: { include: { permissions: { include: { permission: true } } } },
                unit: true,
              },
            },
          },
        })
      : null;

  if (user) {
    if (user.profile?.status === 'SUSPENDED') return null;
    return principalFromUser(user);
  }

  const roleCode = mapSsoRole(payload.role);
  if (!roleCode) return null;

  const role = await db.role.findUnique({
    where: { code: roleCode },
    include: { permissions: { include: { permission: true } } },
  });
  if (!role) return null;

  return {
    userId: null,
    name: email ?? sub ?? 'sso-token',
    email,
    roles: [role.code],
    permissions: new Set(role.permissions.map((entry) => entry.permission.code)),
    unitRoles: [],
  };
}
