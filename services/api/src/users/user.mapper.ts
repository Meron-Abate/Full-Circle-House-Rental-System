import type { RoleKey } from '../common/access-control.js';

/** Shape of a user as returned to clients. Never includes password hashes. */
export interface PublicUser {
  id: string;
  email: string;
  phone: string | null;
  fullName: string;
  status: string;
  emailVerifiedAt: Date | null;
  lastLoginAt: Date | null;
  createdAt: Date;
  roles: RoleKey[];
}

export interface UserWithRoles {
  id: string;
  email: string;
  phone: string | null;
  fullName: string;
  status: string;
  emailVerifiedAt: Date | null;
  lastLoginAt: Date | null;
  createdAt: Date;
  roles: { role: { key: string } }[];
}

export function toPublicUser(user: UserWithRoles): PublicUser {
  return {
    id: user.id,
    email: user.email,
    phone: user.phone,
    fullName: user.fullName,
    status: user.status,
    emailVerifiedAt: user.emailVerifiedAt,
    lastLoginAt: user.lastLoginAt,
    createdAt: user.createdAt,
    roles: user.roles.map((r) => r.role.key as RoleKey),
  };
}

/** Prisma `include` used wherever a user is returned with roles. */
export const USER_WITH_ROLES_INCLUDE = {
  roles: { include: { role: { select: { key: true } } } },
} as const;
