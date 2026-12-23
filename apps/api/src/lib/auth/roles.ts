/**
 * The SSO emits a `role` claim per client. Command Center owns its own role
 * vocabulary, so only recognised values map to a local role; anything else is
 * denied (fail closed).
 */
const SSO_ROLE_TO_APP_ROLE: Record<string, string> = {
  superadmin: 'system_admin',
  admin: 'system_admin',
  system_admin: 'system_admin',
  board: 'board',
  head_bu: 'head_bu',
  manager: 'manager',
  finance: 'finance',
  read_only: 'read_only',
  viewer: 'read_only',
  user: 'read_only',
};

export function mapSsoRole(role: unknown): string | null {
  if (typeof role !== 'string') return null;
  return SSO_ROLE_TO_APP_ROLE[role] ?? null;
}
