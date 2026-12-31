import { describe, expect, it } from 'bun:test';
import { ApiError } from '../src/lib/http/errors';
import {
  assertPermission,
  canUseUnit,
  hasPermission,
  isSystemAdmin,
  principalFromUser,
  setPrincipal,
  type Principal,
} from '../src/lib/auth/principal';

function principal(overrides: Partial<Principal> = {}): Principal {
  return {
    userId: 'usr_1',
    name: 'Sari Dewi',
    email: 'sari@mawgroup.co.id',
    roles: ['head_bu'],
    permissions: new Set(['unit.read', 'kpi.write']),
    unitRoles: [{ role: 'head_bu', unit: 'KENDALI' }],
    ...overrides,
  };
}

describe('RBAC principal', () => {
  it('collects permissions and unit assignments from role assignments', () => {
    const built = principalFromUser({
      id: 'usr_1',
      name: 'Sari Dewi',
      email: 'sari@mawgroup.co.id',
      unitRoles: [
        {
          role: {
            code: 'head_bu',
            permissions: [{ permission: { code: 'kpi.write' } }],
          },
          unit: { code: 'KENDALI' },
        },
        {
          role: { code: 'manager', permissions: [{ permission: { code: 'request.write' } }] },
          unit: { code: 'TAJAMA' },
        },
      ],
    });

    expect(built.permissions).toEqual(new Set(['kpi.write', 'request.write']));
    expect(built.unitRoles).toEqual([
      { role: 'head_bu', unit: 'KENDALI' },
      { role: 'manager', unit: 'TAJAMA' },
    ]);
    expect(hasPermission(built, 'kpi.write')).toBe(true);
    expect(hasPermission(built, 'unit.write')).toBe(false);
  });

  it('scopes non-admin roles to their assigned units', () => {
    const headBu = principal();
    expect(isSystemAdmin(headBu)).toBe(false);
    expect(canUseUnit(headBu, 'KENDALI')).toBe(true);
    expect(canUseUnit(headBu, 'kendali')).toBe(true);
    expect(canUseUnit(headBu, 'TAJAMA')).toBe(false);
    expect(canUseUnit(headBu)).toBe(true);
  });

  it('lets system_admin reach every unit', () => {
    const admin = principal({
      roles: ['system_admin'],
      permissions: new Set(['unit.write']),
      unitRoles: [{ role: 'system_admin', unit: 'GROUP' }],
    });
    expect(isSystemAdmin(admin)).toBe(true);
    expect(canUseUnit(admin, 'TAJAMA')).toBe(true);
  });

  it('denies missing permissions with 403 FORBIDDEN', () => {
    const request = new Request('http://localhost/v1/units');
    setPrincipal(request, principal());

    expect(() => assertPermission(request, 'kpi.write', 'KENDALI')).not.toThrow();

    let error: unknown;
    try {
      assertPermission(request, 'unit.write');
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).status).toBe(403);
    expect((error as ApiError).code).toBe('FORBIDDEN');
  });

  it('denies a permitted action outside the unit scope', () => {
    const request = new Request('http://localhost/v1/units/TAJAMA');
    setPrincipal(request, principal());

    expect(() => assertPermission(request, 'kpi.write', 'TAJAMA')).toThrow(ApiError);
  });

  it('skips checks when no principal is attached (SSO-disabled dev bypass)', () => {
    const request = new Request('http://localhost/v1/units');
    expect(() => assertPermission(request, 'unit.write', 'ANY_UNIT')).not.toThrow();
  });
});
