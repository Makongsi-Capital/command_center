import { describe, expect, it } from 'bun:test';
import type { DatabaseClient } from '@cc/db';
import { AuthFlowError, resolveAppUser, toSessionUser } from '../src/lib/auth/users';

interface FakeRole {
  id: string;
  code: string;
  name: string;
}

interface FakeUnit {
  id: string;
  code: string;
  name: string;
}

interface FakeUserRow {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  ssoSub: string | null;
  profile: { status: string; lastActiveAt?: Date | null } | null;
  unitRoles: Array<{ roleId: string; unitId: string }>;
}

function createFakeDb(seed: { users?: FakeUserRow[] } = {}) {
  const roleList: FakeRole[] = [
    { id: 'role-sys', code: 'system_admin', name: 'System Administrator' },
    { id: 'role-ro', code: 'read_only', name: 'Read only' },
    { id: 'role-hb', code: 'head_bu', name: 'Head of Business Unit' },
  ];
  const unitList: FakeUnit[] = [
    { id: 'unit-group', code: 'GROUP', name: 'MAW Group' },
    { id: 'unit-kendali', code: 'KENDALI', name: 'KENDALI' },
  ];
  const users: FakeUserRow[] = (seed.users ?? []).map((row) => ({
    ...row,
    unitRoles: [...row.unitRoles],
  }));
  const calls: string[] = [];

  const roleById = (id: string) => roleList.find((role) => role.id === id) as FakeRole;
  const unitById = (id: string) => unitList.find((unit) => unit.id === id) as FakeUnit;

  const hydrate = (row: FakeUserRow) => ({
    id: row.id,
    name: row.name,
    email: row.email,
    emailVerified: row.emailVerified,
    ssoSub: row.ssoSub,
    profile: row.profile
      ? { status: row.profile.status, lastActiveAt: row.profile.lastActiveAt ?? null }
      : null,
    unitRoles: row.unitRoles.map((entry) => ({
      role: roleById(entry.roleId),
      unit: unitById(entry.unitId),
    })),
  });

  const db = {
    user: {
      findUnique: async ({
        where,
      }: {
        where: { ssoSub?: string; email?: string; id?: string };
      }) => {
        const row = users.find(
          (candidate) =>
            (where.ssoSub !== undefined && candidate.ssoSub === where.ssoSub) ||
            (where.email !== undefined && candidate.email === where.email) ||
            (where.id !== undefined && candidate.id === where.id),
        );
        return row ? hydrate(row) : null;
      },
      update: async ({
        where,
        data,
      }: {
        where: { id: string };
        data: {
          name?: string;
          ssoSub?: string;
          emailVerified?: boolean;
          profile?: {
            upsert?: {
              create: { status: string; lastActiveAt: Date };
              update: { lastActiveAt: Date };
            };
          };
        };
      }) => {
        const row = users.find((candidate) => candidate.id === where.id) as FakeUserRow;
        if (data.name !== undefined) row.name = data.name;
        if (data.ssoSub !== undefined) row.ssoSub = data.ssoSub;
        if (data.emailVerified !== undefined) row.emailVerified = data.emailVerified;
        if (data.profile?.upsert) {
          row.profile ??= { status: data.profile.upsert.create.status };
          row.profile.lastActiveAt = data.profile.upsert.update.lastActiveAt;
        }
        return hydrate(row);
      },
      create: async ({
        data,
      }: {
        data: {
          id: string;
          name: string;
          email: string;
          emailVerified: boolean;
          ssoSub: string;
          profile: { create: { status: string; lastActiveAt: Date } };
          unitRoles: { create: { unitId: string; roleId: string } };
        };
      }) => {
        const row: FakeUserRow = {
          id: data.id,
          name: data.name,
          email: data.email,
          emailVerified: data.emailVerified,
          ssoSub: data.ssoSub,
          profile: {
            status: data.profile.create.status,
            lastActiveAt: data.profile.create.lastActiveAt,
          },
          unitRoles: [
            { unitId: data.unitRoles.create.unitId, roleId: data.unitRoles.create.roleId },
          ],
        };
        users.push(row);
        return hydrate(row);
      },
    },
    role: {
      findUnique: async ({ where }: { where: { code: string } }) =>
        roleList.find((role) => role.code === where.code) ?? null,
    },
    unit: {
      findUnique: async ({ where }: { where: { code: string } }) =>
        unitList.find((unit) => unit.code === where.code) ?? null,
    },
    userUnitRole: {
      deleteMany: async ({ where }: { where: { userId: string; unitId: string } }) => {
        calls.push('deleteMany');
        const row = users.find((candidate) => candidate.id === where.userId);
        if (!row) return { count: 0 };
        const before = row.unitRoles.length;
        row.unitRoles = row.unitRoles.filter((entry) => entry.unitId !== where.unitId);
        return { count: before - row.unitRoles.length };
      },
      create: async ({ data }: { data: { userId: string; unitId: string; roleId: string } }) => {
        calls.push('create');
        const row = users.find((candidate) => candidate.id === data.userId) as FakeUserRow;
        row.unitRoles.push({ unitId: data.unitId, roleId: data.roleId });
        return data;
      },
    },
    $transaction: async (operations: Array<Promise<unknown>>) => {
      calls.push('transaction');
      return Promise.all(operations);
    },
  };

  return { db: db as unknown as DatabaseClient, calls, users };
}

const activeProfile = { status: 'ACTIVE' };

describe('resolveAppUser', () => {
  it('creates a new user with the mapped role at GROUP', async () => {
    const { db } = createFakeDb();

    const user = await resolveAppUser(db, {
      sub: 'sub-1',
      email: 'alice@example.com',
      emailVerified: true,
      name: 'Alice',
      role: 'superadmin',
    });

    expect(user.ssoSub).toBe('sub-1');
    expect(toSessionUser(user)).toEqual({
      id: user.id,
      name: 'Alice',
      email: 'alice@example.com',
      roles: ['system_admin'],
      units: ['GROUP'],
    });
  });

  it('re-syncs the GROUP role when the SSO role claim changes', async () => {
    const { db, calls } = createFakeDb({
      users: [
        {
          id: 'usr_1',
          name: 'Old Name',
          email: 'sari@example.com',
          emailVerified: true,
          ssoSub: 'sub-1',
          profile: activeProfile,
          unitRoles: [
            { roleId: 'role-ro', unitId: 'unit-group' },
            { roleId: 'role-hb', unitId: 'unit-kendali' },
          ],
        },
      ],
    });

    const user = await resolveAppUser(db, {
      sub: 'sub-1',
      email: 'sari@example.com',
      emailVerified: true,
      name: 'Sari Dewi',
      role: 'admin',
    });

    const session = toSessionUser(user);
    expect(session.roles.sort()).toEqual(['head_bu', 'system_admin']);
    expect(session.units.sort()).toEqual(['GROUP', 'KENDALI']);
    expect(user.name).toBe('Sari Dewi');
    expect(calls).toContain('deleteMany');
    expect(calls).toContain('create');
  });

  it('leaves the GROUP assignment untouched when the mapped role matches', async () => {
    const { db, calls } = createFakeDb({
      users: [
        {
          id: 'usr_1',
          name: 'Rahmat',
          email: 'rahmat@example.com',
          emailVerified: true,
          ssoSub: 'sub-1',
          profile: activeProfile,
          unitRoles: [{ roleId: 'role-sys', unitId: 'unit-group' }],
        },
      ],
    });

    const user = await resolveAppUser(db, {
      sub: 'sub-1',
      email: 'rahmat@example.com',
      emailVerified: true,
      name: 'Rahmat',
      role: 'superadmin',
    });

    expect(toSessionUser(user).roles).toEqual(['system_admin']);
    expect(calls).not.toContain('deleteMany');
    expect(calls).not.toContain('create');
  });

  it('maps the SSO user role to read_only', async () => {
    const { db } = createFakeDb();

    const user = await resolveAppUser(db, {
      sub: 'sub-2',
      email: 'user@example.com',
      name: 'User',
      role: 'user',
    });

    expect(toSessionUser(user).roles).toEqual(['read_only']);
  });

  it('fails closed on an unknown SSO role', async () => {
    const { db } = createFakeDb();

    await expect(
      resolveAppUser(db, {
        sub: 'sub-3',
        email: 'guest@example.com',
        name: 'Guest',
        role: 'guest',
      }),
    ).rejects.toMatchObject({ code: 'role_not_allowed' });
  });

  it('rejects suspended local accounts', async () => {
    const { db } = createFakeDb({
      users: [
        {
          id: 'usr_7',
          name: 'Lina',
          email: 'lina@example.com',
          emailVerified: true,
          ssoSub: 'sub-7',
          profile: { status: 'SUSPENDED' },
          unitRoles: [{ roleId: 'role-ro', unitId: 'unit-group' }],
        },
      ],
    });

    let error: unknown;
    try {
      await resolveAppUser(db, {
        sub: 'sub-7',
        email: 'lina@example.com',
        name: 'Lina',
        role: 'user',
      });
    } catch (caught) {
      error = caught;
    }

    expect(error).toBeInstanceOf(AuthFlowError);
    expect((error as AuthFlowError).code).toBe('account_suspended');
  });
});
