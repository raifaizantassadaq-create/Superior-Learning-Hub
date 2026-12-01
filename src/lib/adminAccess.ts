const ADMIN_USERNAMES = new Set(['faizan00']);
const ADMIN_EMAILS = new Set(['su92-bssem-f25-231@superior.edu.pk']);

export function normalizeHandle(username?: string | null): string {
  return (username ?? '').trim().replace(/^@+/, '').toLowerCase();
}

export function normalizeEmail(email?: string | null): string {
  return (email ?? '').trim().toLowerCase();
}

export function isDesignatedAdmin(identity: {
  username?: string | null;
  email?: string | null;
}): boolean {
  const handle = normalizeHandle(identity.username);
  const email = normalizeEmail(identity.email);
  return ADMIN_USERNAMES.has(handle) || ADMIN_EMAILS.has(email);
}

export function resolveAccountRole(identity: {
  username?: string | null;
  email?: string | null;
}): 'admin' | 'student' {
  return isDesignatedAdmin(identity) ? 'admin' : 'student';
}
