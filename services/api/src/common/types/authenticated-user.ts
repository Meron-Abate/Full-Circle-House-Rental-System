import type { PermissionKey, RoleKey } from '../access-control';

/** The caller as resolved from a valid access token on every request. */
export interface AuthenticatedUser {
  id: string;
  email: string;
  fullName: string;
  status: 'PENDING_VERIFICATION' | 'ACTIVE' | 'SUSPENDED';
  roles: RoleKey[];
  permissions: PermissionKey[];
  sessionId: string;
}
