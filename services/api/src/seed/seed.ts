import type { PrismaClient } from '@prisma/client';
import { PASSWORD_RULES } from '../auth/dto/auth.dto.js';
import { hashPassword } from '../shared/crypto/password.js';
import { PERMISSION_CATALOG, ROLE_CATALOG, permissionsForRole, ROLES } from '../common/access-control.js';
import { AMENITY_CATALOG } from '../properties/amenity.catalog.js';

export interface SeedReport {
  permissions: number;
  roles: number;
  rolePermissionLinks: number;
  bootstrapAdmin: 'created' | 'already-exists' | 'skipped';
}

/**
 * Idempotent: safe to run on every deploy.
 * - Upserts the permission catalog and roles.
 * - Makes each role's permission links match the catalog exactly.
 * - Creates the first Super Administrator when none exists (from env), otherwise does nothing.
 */
export async function runSeed(
  prisma: PrismaClient,
  options: { bootstrapEmail?: string; bootstrapPassword?: string } = {},
): Promise<SeedReport> {
  for (const p of PERMISSION_CATALOG) {
    await prisma.permission.upsert({
      where: { key: p.key },
      create: { key: p.key, description: p.description },
      update: { description: p.description },
    });
  }

  let links = 0;
  for (const r of ROLE_CATALOG) {
    const role = await prisma.role.upsert({
      where: { key: r.key },
      create: { key: r.key, name: r.name, description: r.description },
      update: { name: r.name, description: r.description },
    });

    const wanted = await prisma.permission.findMany({
      where: { key: { in: permissionsForRole(r) } },
      select: { id: true },
    });
    const wantedIds = new Set(wanted.map((p) => p.id));

    const current = await prisma.rolePermission.findMany({
      where: { roleId: role.id },
      select: { permissionId: true },
    });
    const staleIds = current.map((c) => c.permissionId).filter((id) => !wantedIds.has(id));

    if (staleIds.length > 0) {
      await prisma.rolePermission.deleteMany({ where: { roleId: role.id, permissionId: { in: staleIds } } });
    }
    await prisma.rolePermission.createMany({
      data: [...wantedIds].map((permissionId) => ({ roleId: role.id, permissionId })),
      skipDuplicates: true,
    });
    links += wantedIds.size;
  }

  for (const a of AMENITY_CATALOG) {
    await prisma.amenity.upsert({
      where: { key: a.key },
      create: a,
      update: { name: a.name, category: a.category },
    });
  }

  const bootstrapAdmin = await ensureBootstrapAdmin(prisma, options);

  return {
    permissions: PERMISSION_CATALOG.length,
    roles: ROLE_CATALOG.length,
    rolePermissionLinks: links,
    bootstrapAdmin,
  };
}

async function ensureBootstrapAdmin(
  prisma: PrismaClient,
  options: { bootstrapEmail?: string; bootstrapPassword?: string },
): Promise<SeedReport['bootstrapAdmin']> {
  const { bootstrapEmail, bootstrapPassword } = options;
  if (!bootstrapEmail || !bootstrapPassword) return 'skipped';

  const existingSuperAdmin = await prisma.user.findFirst({
    where: { roles: { some: { role: { key: ROLES.SUPER_ADMIN } } } },
    select: { id: true },
  });
  if (existingSuperAdmin) return 'already-exists';

  if (
    bootstrapPassword.length < PASSWORD_RULES.minLength ||
    !PASSWORD_RULES.pattern.test(bootstrapPassword)
  ) {
    throw new Error(`BOOTSTRAP_ADMIN_PASSWORD does not meet the password policy: ${PASSWORD_RULES.message}`);
  }

  const role = await prisma.role.findUniqueOrThrow({ where: { key: ROLES.SUPER_ADMIN } });
  const email = bootstrapEmail.trim().toLowerCase();

  const existingUser = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (existingUser) {
    // An account already uses this email: grant it Super Admin rather than replacing it.
    await prisma.userRole.upsert({
      where: { userId_roleId: { userId: existingUser.id, roleId: role.id } },
      create: { userId: existingUser.id, roleId: role.id },
      update: {},
    });
    await prisma.user.update({ where: { id: existingUser.id }, data: { status: 'ACTIVE' } });
    return 'created';
  }

  await prisma.user.create({
    data: {
      email,
      fullName: 'Platform Administrator',
      passwordHash: await hashPassword(bootstrapPassword),
      status: 'ACTIVE',
      emailVerifiedAt: new Date(),
      roles: { create: { roleId: role.id } },
    },
  });
  return 'created';
}
