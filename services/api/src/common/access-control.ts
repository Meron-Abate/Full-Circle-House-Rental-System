/**
 * Access-control catalog: the single source of truth for permission keys and
 * the roles that hold them. The seed step writes this catalog to the database;
 * guards check permission keys at runtime.
 *
 * The Stage 0 permission matrix is covered stage by stage. Viewings, moving and
 * finance permissions are added in their own stages.
 */

export const PERMISSIONS = {
  USER_READ: 'user:read',
  USER_MANAGE: 'user:manage',
  STAFF_MANAGE: 'staff:manage',
  ROLE_READ: 'role:read',
  AUDIT_READ: 'audit:read',
  LANDLORD_PROFILE: 'landlord:profile',
  RENTER_PROFILE: 'renter:profile',
  PROPERTY_OWN: 'property:own',
  PROPERTY_REVIEW: 'property:review',
  PROPERTY_MODERATE: 'property:moderate',
  RENTER_ACTIVITY: 'renter:activity',
  INQUIRY_MANAGE: 'inquiry:manage',
  APPLICATION_REVIEW: 'application:review',
  DOCUMENT_REVIEW: 'document:review',
  VIEWING_MANAGE: 'viewing:manage',
  VIEWING_RESPOND: 'viewing:respond',
  AGREEMENT_MANAGE: 'agreement:manage',
  AGREEMENT_PARTICIPATE: 'agreement:participate',
  PAYMENT_RECORD: 'payment:record',
} as const;

export type PermissionKey = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export const PERMISSION_CATALOG: { key: PermissionKey; description: string }[] = [
  { key: PERMISSIONS.USER_READ, description: 'List and view user accounts' },
  { key: PERMISSIONS.USER_MANAGE, description: 'Suspend or reactivate user accounts' },
  { key: PERMISSIONS.STAFF_MANAGE, description: 'Create staff accounts and assign staff roles' },
  { key: PERMISSIONS.ROLE_READ, description: 'View roles and their permissions' },
  { key: PERMISSIONS.AUDIT_READ, description: 'View the audit log' },
  { key: PERMISSIONS.LANDLORD_PROFILE, description: 'Manage own landlord profile' },
  { key: PERMISSIONS.RENTER_PROFILE, description: 'Manage own renter profile and passport' },
  { key: PERMISSIONS.PROPERTY_OWN, description: 'Create and manage own property listings' },
  { key: PERMISSIONS.PROPERTY_REVIEW, description: 'Review and verify property listings' },
  { key: PERMISSIONS.PROPERTY_MODERATE, description: 'Edit any listing, suspend and restore listings' },
  { key: PERMISSIONS.RENTER_ACTIVITY, description: 'Save homes, send enquiries, apply and upload documents' },
  { key: PERMISSIONS.INQUIRY_MANAGE, description: 'Handle renter enquiries' },
  { key: PERMISSIONS.APPLICATION_REVIEW, description: 'Review rental applications' },
  { key: PERMISSIONS.DOCUMENT_REVIEW, description: 'Verify renter documents' },
  { key: PERMISSIONS.VIEWING_MANAGE, description: 'Schedule and run property viewings' },
  { key: PERMISSIONS.VIEWING_RESPOND, description: 'Accept or decline proposed viewing times for own homes' },
  { key: PERMISSIONS.AGREEMENT_MANAGE, description: 'Prepare, review, sign and manage rental agreements' },
  {
    key: PERMISSIONS.AGREEMENT_PARTICIPATE,
    description: 'Negotiate, approve and sign the agreement for own home or application',
  },
  { key: PERMISSIONS.PAYMENT_RECORD, description: 'Record rent and advance payments against agreements' },
];

export const ROLES = {
  SUPER_ADMIN: 'SUPER_ADMIN',
  OPS_MANAGER: 'OPS_MANAGER',
  VERIFIER: 'VERIFIER',
  VIEWING_COORDINATOR: 'VIEWING_COORDINATOR',
  MOVING_COORDINATOR: 'MOVING_COORDINATOR',
  FINANCE: 'FINANCE',
  LANDLORD: 'LANDLORD',
  RENTER: 'RENTER',
} as const;

export type RoleKey = (typeof ROLES)[keyof typeof ROLES];

/** Roles that only staff can hold. Customers self-register as LANDLORD or RENTER. */
export const STAFF_ROLE_KEYS: RoleKey[] = [
  ROLES.SUPER_ADMIN,
  ROLES.OPS_MANAGER,
  ROLES.VERIFIER,
  ROLES.VIEWING_COORDINATOR,
  ROLES.MOVING_COORDINATOR,
  ROLES.FINANCE,
];

/** Roles a visitor may choose when registering. */
export const SELF_REGISTER_ROLE_KEYS = [ROLES.RENTER, ROLES.LANDLORD] as const;

const ALL_PERMISSIONS = PERMISSION_CATALOG.map((p) => p.key);

export const ROLE_CATALOG: {
  key: RoleKey;
  name: string;
  description: string;
  permissions: PermissionKey[] | 'ALL';
}[] = [
  {
    key: ROLES.SUPER_ADMIN,
    name: 'Super Administrator',
    description: 'Full access, including staff and role management.',
    permissions: 'ALL',
  },
  {
    key: ROLES.OPS_MANAGER,
    name: 'Operations Manager',
    description: 'Oversees operations, listings, applications and activity.',
    permissions: [
      PERMISSIONS.USER_READ,
      PERMISSIONS.ROLE_READ,
      PERMISSIONS.AUDIT_READ,
      PERMISSIONS.PROPERTY_REVIEW,
      PERMISSIONS.PROPERTY_MODERATE,
      PERMISSIONS.APPLICATION_REVIEW,
      PERMISSIONS.DOCUMENT_REVIEW,
      PERMISSIONS.INQUIRY_MANAGE,
      PERMISSIONS.VIEWING_MANAGE,
      PERMISSIONS.AGREEMENT_MANAGE,
      PERMISSIONS.PAYMENT_RECORD,
    ],
  },
  {
    key: ROLES.VERIFIER,
    name: 'Verifier',
    description: 'Verifies listings, renter documents and applications.',
    permissions: [
      PERMISSIONS.USER_READ,
      PERMISSIONS.PROPERTY_REVIEW,
      PERMISSIONS.APPLICATION_REVIEW,
      PERMISSIONS.DOCUMENT_REVIEW,
    ],
  },
  {
    key: ROLES.VIEWING_COORDINATOR,
    name: 'Viewing Coordinator',
    description: 'Handles renter enquiries and schedules viewings. Viewing permissions arrive in Stage 6.',
    permissions: [PERMISSIONS.USER_READ, PERMISSIONS.INQUIRY_MANAGE, PERMISSIONS.VIEWING_MANAGE],
  },
  {
    key: ROLES.MOVING_COORDINATOR,
    name: 'Moving Coordinator',
    description: 'Coordinates moving requests. Moving permissions arrive in Stage 9.',
    permissions: [PERMISSIONS.USER_READ],
  },
  {
    key: ROLES.FINANCE,
    name: 'Finance',
    description: 'Finance staff. Payment permissions arrive in Stage 11.',
    permissions: [PERMISSIONS.USER_READ, PERMISSIONS.AUDIT_READ, PERMISSIONS.PAYMENT_RECORD],
  },
  {
    key: ROLES.LANDLORD,
    name: 'Landlord',
    description: 'Property owner who lists properties.',
    permissions: [
      PERMISSIONS.LANDLORD_PROFILE,
      PERMISSIONS.PROPERTY_OWN,
      PERMISSIONS.VIEWING_RESPOND,
      PERMISSIONS.AGREEMENT_PARTICIPATE,
    ],
  },
  {
    key: ROLES.RENTER,
    name: 'Renter',
    description: 'Person looking for a rental property.',
    permissions: [PERMISSIONS.RENTER_PROFILE, PERMISSIONS.RENTER_ACTIVITY, PERMISSIONS.AGREEMENT_PARTICIPATE],
  },
];

export function permissionsForRole(role: (typeof ROLE_CATALOG)[number]): PermissionKey[] {
  return role.permissions === 'ALL' ? [...ALL_PERMISSIONS] : role.permissions;
}
