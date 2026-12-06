import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuthService } from '../auth/auth.service.js';
import { hashPassword } from '../shared/crypto/password.js';
import { AuditService } from '../shared/audit/audit.service.js';
import { PrismaService } from '../shared/prisma/prisma.service.js';
import { paginated, paginationArgs, Paginated } from '../shared/pagination/pagination.js';
import { ROLE_CATALOG, ROLES, STAFF_ROLE_KEYS, RoleKey } from '../common/access-control.js';
import type { AuthenticatedUser } from '../common/types/authenticated-user.js';
import { PublicUser, toPublicUser, USER_WITH_ROLES_INCLUDE } from '../users/user.mapper.js';
import type { CreateStaffDto, ListAuditQueryDto, ListUsersQueryDto } from './dto/admin.dto.js';

export interface AdminContext {
  actor: AuthenticatedUser;
  ip?: string;
}

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly auth: AuthService,
  ) {}

  async listUsers(q: ListUsersQueryDto): Promise<Paginated<PublicUser>> {
    const where: Prisma.UserWhereInput = {
      ...(q.status ? { status: q.status } : {}),
      ...(q.role ? { roles: { some: { role: { key: q.role } } } } : {}),
      ...(q.q
        ? {
            OR: [
              { email: { contains: q.q, mode: 'insensitive' } },
              { fullName: { contains: q.q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [total, users] = await this.prisma.$transaction([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        ...paginationArgs(q),
        orderBy: { createdAt: 'desc' },
        include: USER_WITH_ROLES_INCLUDE,
      }),
    ]);
    return paginated(users.map(toPublicUser), total, q);
  }

  async createStaff(dto: CreateStaffDto, ctx: AdminContext): Promise<PublicUser> {
    const roleKeys = [...new Set(dto.roleKeys)] as RoleKey[];
    const invalid = roleKeys.filter((k) => !STAFF_ROLE_KEYS.includes(k));
    if (invalid.length > 0) {
      throw new BadRequestException(`Not a staff role: ${invalid.join(', ')}`);
    }

    const exists = await this.prisma.user.findUnique({ where: { email: dto.email }, select: { id: true } });
    if (exists) throw new ConflictException('An account with this email already exists');

    const roles = await this.prisma.role.findMany({ where: { key: { in: roleKeys } } });
    const passwordHash = await hashPassword(dto.password);

    const created = await this.prisma.user.create({
      data: {
        email: dto.email,
        fullName: dto.fullName,
        passwordHash,
        // Staff accounts are created and vouched for by an administrator, so they are active immediately.
        status: 'ACTIVE',
        emailVerifiedAt: new Date(),
        roles: {
          create: roles.map((r) => ({ roleId: r.id, assignedBy: ctx.actor.id })),
        },
      },
      include: USER_WITH_ROLES_INCLUDE,
    });

    await this.audit.record({
      actorId: ctx.actor.id,
      action: 'STAFF_CREATED',
      entityType: 'User',
      entityId: created.id,
      metadata: { roles: roleKeys },
      ipAddress: ctx.ip,
    });
    return toPublicUser(created);
  }

  async setStatus(targetId: string, status: 'ACTIVE' | 'SUSPENDED', ctx: AdminContext): Promise<PublicUser> {
    if (targetId === ctx.actor.id) {
      throw new BadRequestException('You cannot change the status of your own account');
    }
    const target = await this.prisma.user.findUnique({ where: { id: targetId } });
    if (!target) throw new NotFoundException('User not found');

    await this.prisma.user.update({ where: { id: targetId }, data: { status } });
    if (status === 'SUSPENDED') {
      await this.auth.revokeAllSessions(targetId);
    }

    await this.audit.record({
      actorId: ctx.actor.id,
      action: 'USER_STATUS_CHANGED',
      entityType: 'User',
      entityId: targetId,
      metadata: { from: target.status, to: status },
      ipAddress: ctx.ip,
    });
    return this.getUser(targetId);
  }

  /**
   * Replaces the staff roles of a user. Customer roles (LANDLORD, RENTER) are not changed here.
   * Refuses to remove the last active Super Administrator, so the system cannot lock itself out.
   */
  async setStaffRoles(targetId: string, roleKeys: string[], ctx: AdminContext): Promise<PublicUser> {
    if (targetId === ctx.actor.id) {
      throw new BadRequestException('You cannot change your own roles');
    }
    const wanted = [...new Set(roleKeys)] as RoleKey[];
    const invalid = wanted.filter((k) => !STAFF_ROLE_KEYS.includes(k));
    if (invalid.length > 0) {
      throw new BadRequestException(`Not a staff role: ${invalid.join(', ')}`);
    }

    const target = await this.prisma.user.findUnique({
      where: { id: targetId },
      include: USER_WITH_ROLES_INCLUDE,
    });
    if (!target) throw new NotFoundException('User not found');

    const currentStaff = target.roles
      .map((r) => r.role.key as RoleKey)
      .filter((k) => STAFF_ROLE_KEYS.includes(k));
    const removingSuperAdmin =
      currentStaff.includes(ROLES.SUPER_ADMIN) && !wanted.includes(ROLES.SUPER_ADMIN);
    if (removingSuperAdmin) {
      const activeSuperAdmins = await this.prisma.user.count({
        where: { status: 'ACTIVE', roles: { some: { role: { key: ROLES.SUPER_ADMIN } } } },
      });
      if (activeSuperAdmins <= 1) {
        throw new ConflictException('At least one active Super Administrator must remain');
      }
    }

    const roles = await this.prisma.role.findMany({ where: { key: { in: wanted } } });
    const staffRoleIds = (
      await this.prisma.role.findMany({ where: { key: { in: STAFF_ROLE_KEYS } }, select: { id: true } })
    ).map((r) => r.id);

    await this.prisma.$transaction([
      this.prisma.userRole.deleteMany({ where: { userId: targetId, roleId: { in: staffRoleIds } } }),
      this.prisma.userRole.createMany({
        data: roles.map((r) => ({ userId: targetId, roleId: r.id, assignedBy: ctx.actor.id })),
      }),
    ]);

    await this.audit.record({
      actorId: ctx.actor.id,
      action: 'USER_ROLES_CHANGED',
      entityType: 'User',
      entityId: targetId,
      metadata: { from: currentStaff, to: wanted },
      ipAddress: ctx.ip,
    });
    return this.getUser(targetId);
  }

  listRoles() {
    return ROLE_CATALOG.map((r) => ({
      key: r.key,
      name: r.name,
      description: r.description,
      permissions: r.permissions === 'ALL' ? 'ALL' : r.permissions,
      staffRole: STAFF_ROLE_KEYS.includes(r.key),
    }));
  }

  async listAudit(q: ListAuditQueryDto): Promise<Paginated<unknown>> {
    const where: Prisma.AuditLogWhereInput = {
      ...(q.action ? { action: q.action } : {}),
      ...(q.actorId ? { actorId: q.actorId } : {}),
    };
    const [total, items] = await this.prisma.$transaction([
      this.prisma.auditLog.count({ where }),
      this.prisma.auditLog.findMany({ where, ...paginationArgs(q), orderBy: { createdAt: 'desc' } }),
    ]);
    return paginated(items, total, q);
  }

  private async getUser(id: string): Promise<PublicUser> {
    const user = await this.prisma.user.findUnique({ where: { id }, include: USER_WITH_ROLES_INCLUDE });
    if (!user) throw new NotFoundException('User not found');
    return toPublicUser(user);
  }
}
