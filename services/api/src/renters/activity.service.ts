import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ApplicationStatus as PrismaApplicationStatus, InquiryStatus, Prisma } from '@prisma/client';
import { PERMISSIONS } from '../common/access-control.js';
import type { AuthenticatedUser } from '../common/types/authenticated-user.js';
import { AuditService } from '../shared/audit/audit.service.js';
import { PrismaService } from '../shared/prisma/prisma.service.js';
import { RateLimitService } from '../shared/rate-limit/rate-limit.service.js';
import { paginated, paginationArgs, Paginated } from '../shared/pagination/pagination.js';
import { PROPERTY_INCLUDE, PropertiesService, PropertyRecord } from '../properties/properties.service.js';
import { ApplicationAction, ApplicationStatus, isOpen, nextApplicationStatus } from './application.rules.js';
import { PassportService } from './passport.service.js';
import { firstName } from '../viewings/viewing.rules.js';
import type {
  ApplicationQueueQueryDto,
  InquiryQueueQueryDto,
  InquiryDto,
  MessageDto,
  NoteDto,
  StaffApplicationDto,
  StaffInquiryDto,
} from './dto/renter.dto.js';

const ACTIVITY_LIMIT_PER_DAY = 20;
const DAY_SECONDS = 24 * 60 * 60;

const ACTION_LABEL: Record<ApplicationAction, string> = {
  START_REVIEW: 'start a review of',
  REQUEST_INFO: 'request more information for',
  RESPOND: 'respond to',
  ACCEPT: 'accept',
  REJECT: 'reject',
  WITHDRAW: 'withdraw',
};

@Injectable()
export class ActivityService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly rateLimit: RateLimitService,
    private readonly properties: PropertiesService,
    private readonly passport: PassportService,
  ) {}

  // ------------------------------------------------------------------ helpers

  /** Enquiries and applications need a confirmed email, which keeps spam and fake accounts out. */
  private requireConfirmed(user: AuthenticatedUser): void {
    if (user.status !== 'ACTIVE') {
      throw new ForbiddenException('Confirm your email before sending enquiries or applications');
    }
  }

  /** The team must be able to reach the renter, so enquiries and applications need a mobile number. */
  private async requireContactPhone(userId: string): Promise<void> {
    const u = await this.prisma.user.findUnique({ where: { id: userId }, select: { phone: true } });
    if (!u?.phone) {
      throw new BadRequestException('Add a mobile number to your account before sending a request');
    }
  }

  private async requireApprovedProperty(propertyId: string) {
    const p = await this.prisma.property.findUnique({ where: { id: propertyId }, include: PROPERTY_INCLUDE });
    if (!p || p.status !== 'APPROVED') throw new NotFoundException('Property not found');
    return p;
  }

  private requireApplicationReview(user: AuthenticatedUser): void {
    if (!user.permissions.includes(PERMISSIONS.APPLICATION_REVIEW)) {
      throw new ForbiddenException('You do not have permission to perform this action');
    }
  }

  private requireInquiryManage(user: AuthenticatedUser): void {
    if (!user.permissions.includes(PERMISSIONS.INQUIRY_MANAGE)) {
      throw new ForbiddenException('You do not have permission to perform this action');
    }
  }

  // ------------------------------------------------------------------ saved homes

  async save(user: AuthenticatedUser, propertyId: string): Promise<{ saved: true }> {
    await this.requireApprovedProperty(propertyId);
    await this.prisma.savedProperty.upsert({
      where: { userId_propertyId: { userId: user.id, propertyId } },
      create: { userId: user.id, propertyId },
      update: {},
    });
    return { saved: true };
  }

  async unsave(user: AuthenticatedUser, propertyId: string): Promise<void> {
    await this.prisma.savedProperty.deleteMany({ where: { userId: user.id, propertyId } });
  }

  async listSaved(
    user: AuthenticatedUser,
    page: { page: number; pageSize: number },
  ): Promise<Paginated<unknown>> {
    const where: Prisma.SavedPropertyWhereInput = {
      userId: user.id,
      property: { status: 'APPROVED' },
    };
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.savedProperty.count({ where }),
      this.prisma.savedProperty.findMany({
        where,
        ...paginationArgs(page),
        orderBy: { createdAt: 'desc' },
        include: { property: { include: PROPERTY_INCLUDE } },
      }),
    ]);
    return paginated(
      rows.map((r) => ({
        savedAt: r.createdAt,
        property: this.properties.toView(r.property as PropertyRecord, user),
      })),
      total,
      page,
    );
  }

  // ------------------------------------------------------------------ enquiries

  async createInquiry(user: AuthenticatedUser, propertyId: string, dto: InquiryDto, ip?: string) {
    this.requireConfirmed(user);
    await this.requireContactPhone(user.id);
    const scope = 'activity-per-day';
    await this.rateLimit.assertNotLimited(scope, user.id, ACTIVITY_LIMIT_PER_DAY);
    await this.rateLimit.hit(scope, user.id, DAY_SECONDS);
    await this.requireApprovedProperty(propertyId);

    const inquiry = await this.prisma.rentalInquiry.create({
      data: { propertyId, renterId: user.id, message: dto.message },
    });
    await this.audit.record({
      actorId: user.id,
      action: 'INQUIRY_CREATED',
      entityType: 'RentalInquiry',
      entityId: inquiry.id,
      metadata: { propertyId },
      ipAddress: ip,
    });
    return { id: inquiry.id, status: inquiry.status, createdAt: inquiry.createdAt };
  }

  async myInquiries(user: AuthenticatedUser, page: { page: number; pageSize: number }) {
    const where = { renterId: user.id };
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.rentalInquiry.count({ where }),
      this.prisma.rentalInquiry.findMany({
        where,
        ...paginationArgs(page),
        orderBy: { createdAt: 'desc' },
        include: { property: { select: { reference: true, title: true, status: true } } },
      }),
    ]);
    return paginated(
      rows.map((i) => ({
        id: i.id,
        message: i.message,
        status: i.status,
        createdAt: i.createdAt,
        property: i.property,
      })),
      total,
      page,
    );
  }

  async staffInquiries(user: AuthenticatedUser, q: InquiryQueueQueryDto): Promise<Paginated<unknown>> {
    this.requireInquiryManage(user);
    const where: Prisma.RentalInquiryWhereInput = q.status ? { status: q.status as InquiryStatus } : {};
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.rentalInquiry.count({ where }),
      this.prisma.rentalInquiry.findMany({
        where,
        ...paginationArgs(q),
        orderBy: { createdAt: 'asc' },
        include: {
          property: { select: { reference: true, title: true } },
          renter: { select: { fullName: true, email: true, phone: true } },
        },
      }),
    ]);
    return paginated(rows, total, q);
  }

  async updateInquiry(user: AuthenticatedUser, id: string, dto: StaffInquiryDto, ip?: string) {
    this.requireInquiryManage(user);
    const exists = await this.prisma.rentalInquiry.findUnique({ where: { id }, select: { id: true } });
    if (!exists) throw new NotFoundException('Enquiry not found');
    const updated = await this.prisma.rentalInquiry.update({
      where: { id },
      data: { status: dto.status, staffNote: dto.staffNote ?? undefined, handledById: user.id },
    });
    await this.audit.record({
      actorId: user.id,
      action: 'INQUIRY_UPDATED',
      entityType: 'RentalInquiry',
      entityId: id,
      metadata: { status: dto.status },
      ipAddress: ip,
    });
    return { id: updated.id, status: updated.status, staffNote: updated.staffNote };
  }

  // ------------------------------------------------------------------ applications

  async apply(user: AuthenticatedUser, propertyId: string, dto: MessageDto, ip?: string) {
    this.requireConfirmed(user);
    await this.requireContactPhone(user.id);
    const scope = 'activity-per-day';
    await this.rateLimit.assertNotLimited(scope, user.id, ACTIVITY_LIMIT_PER_DAY);
    await this.rateLimit.hit(scope, user.id, DAY_SECONDS);

    const property = await this.requireApprovedProperty(propertyId);
    if (!property.isAvailable) throw new ConflictException('This home is not available right now');

    const open = await this.prisma.rentalApplication.findFirst({
      where: {
        propertyId,
        renterId: user.id,
        status: { in: ['SUBMITTED', 'UNDER_REVIEW', 'INFO_REQUESTED'] },
      },
      select: { id: true },
    });
    if (open) throw new ConflictException('You already have an open application for this home');

    // Snapshot the passport now, so the team reviews what the renter submitted, even if they edit later.
    const passport = await this.passport.passport(user.id);
    const snapshot = {
      takenAt: new Date().toISOString(),
      householdSize: passport.profile.householdSize,
      preferences: passport.preferences,
      documents: passport.documents.map((d) => ({ kind: d.kind, status: d.status })),
      completeness: passport.completeness,
    };

    const app = await this.prisma.$transaction(async (tx) => {
      const created = await tx.rentalApplication.create({
        data: {
          propertyId,
          renterId: user.id,
          message: dto.message?.trim() || null,
          passportSnapshot: snapshot as unknown as Prisma.InputJsonValue,
        },
      });
      await tx.applicationReview.create({
        data: { applicationId: created.id, fromStatus: null, toStatus: 'SUBMITTED', actorId: user.id },
      });
      return created;
    });

    await this.audit.record({
      actorId: user.id,
      action: 'APPLICATION_SUBMITTED',
      entityType: 'RentalApplication',
      entityId: app.id,
      metadata: { propertyId },
      ipAddress: ip,
    });
    return { id: app.id, status: app.status, createdAt: app.createdAt };
  }

  async myApplications(user: AuthenticatedUser, page: { page: number; pageSize: number }) {
    const where = { renterId: user.id };
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.rentalApplication.count({ where }),
      this.prisma.rentalApplication.findMany({
        where,
        ...paginationArgs(page),
        orderBy: { createdAt: 'desc' },
        include: { property: { select: { reference: true, title: true, monthlyRentMinor: true } } },
      }),
    ]);
    return paginated(
      rows.map((a) => ({
        id: a.id,
        status: a.status,
        createdAt: a.createdAt,
        updatedAt: a.updatedAt,
        decidedAt: a.decidedAt,
        property: a.property,
      })),
      total,
      page,
    );
  }

  /** Full tracking view for the renter: status, timeline of decisions and requests. */
  async myApplication(user: AuthenticatedUser, id: string) {
    const app = await this.prisma.rentalApplication.findFirst({
      where: { id, renterId: user.id },
      include: {
        property: { select: { reference: true, title: true } },
        reviews: {
          orderBy: { createdAt: 'asc' },
          select: { fromStatus: true, toStatus: true, note: true, createdAt: true },
        },
      },
    });
    if (!app) throw new NotFoundException('Application not found');
    return {
      id: app.id,
      status: app.status,
      isOpen: isOpen(app.status),
      createdAt: app.createdAt,
      decidedAt: app.decidedAt,
      property: app.property,
      timeline: app.reviews,
    };
  }

  async withdraw(user: AuthenticatedUser, id: string, dto: NoteDto, ip?: string) {
    return this.transition(user, id, 'WITHDRAW', dto.note, ip, { renterId: user.id });
  }

  async respond(user: AuthenticatedUser, id: string, dto: NoteDto, ip?: string) {
    return this.transition(user, id, 'RESPOND', dto.note, ip, { renterId: user.id });
  }

  // ------------------------------------------------------------------ staff

  async staffApplications(user: AuthenticatedUser, q: ApplicationQueueQueryDto): Promise<Paginated<unknown>> {
    this.requireApplicationReview(user);
    const where: Prisma.RentalApplicationWhereInput = q.status
      ? { status: q.status as PrismaApplicationStatus }
      : { status: { in: ['SUBMITTED', 'UNDER_REVIEW', 'INFO_REQUESTED'] } };
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.rentalApplication.count({ where }),
      this.prisma.rentalApplication.findMany({
        where,
        ...paginationArgs(q),
        orderBy: { createdAt: 'asc' },
        include: {
          property: { select: { reference: true, title: true } },
          renter: { select: { fullName: true, email: true } },
        },
      }),
    ]);
    return paginated(rows, total, q);
  }

  async staffApplication(user: AuthenticatedUser, id: string) {
    this.requireApplicationReview(user);
    const app = await this.prisma.rentalApplication.findUnique({
      where: { id },
      include: {
        property: { select: { reference: true, title: true } },
        renter: { select: { fullName: true, email: true, phone: true } },
        reviews: { orderBy: { createdAt: 'asc' } },
      },
    });
    if (!app) throw new NotFoundException('Application not found');
    return app;
  }

  async staffTransition(user: AuthenticatedUser, id: string, dto: StaffApplicationDto, ip?: string) {
    this.requireApplicationReview(user);
    return this.transition(user, id, dto.action, dto.note, ip, {});
  }

  // ------------------------------------------------------------------ landlord

  /**
   * Applications for a landlord's homes, once the team has passed them on (UNDER_REVIEW or later).
   * The renter is shown as a summary: first name, household size, identity check, move-in date and
   * the message they wrote. Contact details and documents are not included.
   */
  async forLandlord(user: AuthenticatedUser, page: { page: number; pageSize: number }) {
    const where: Prisma.RentalApplicationWhereInput = {
      property: { landlordId: user.id },
      status: { in: ['UNDER_REVIEW', 'INFO_REQUESTED', 'ACCEPTED', 'REJECTED'] },
    };
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.rentalApplication.count({ where }),
      this.prisma.rentalApplication.findMany({
        where,
        ...paginationArgs(page),
        orderBy: { updatedAt: 'desc' },
        include: {
          property: { select: { reference: true, title: true } },
          renter: { select: { fullName: true } },
        },
      }),
    ]);
    return paginated(
      rows.map((a) => {
        const snap = a.passportSnapshot as {
          householdSize?: number | null;
          preferences?: { expectedMoveInDate?: string | null };
          documents?: { kind: string; status: string }[];
        };
        return {
          id: a.id,
          status: a.status,
          submittedAt: a.createdAt,
          updatedAt: a.updatedAt,
          message: a.message,
          property: a.property,
          renter: {
            firstName: firstName(a.renter.fullName),
            householdSize: snap.householdSize ?? null,
            identityVerified: (snap.documents ?? []).some(
              (d) => (d.kind === 'IDENTITY_CARD' || d.kind === 'PASSPORT') && d.status === 'VERIFIED',
            ),
            expectedMoveInDate: snap.preferences?.expectedMoveInDate ?? null,
          },
        };
      }),
      total,
      page,
    );
  }

  // ------------------------------------------------------------------ shared transition

  private async transition(
    actor: AuthenticatedUser,
    id: string,
    action: ApplicationAction,
    note: string | undefined,
    ip: string | undefined,
    scope: { renterId?: string },
  ) {
    if ((action === 'REQUEST_INFO' || action === 'REJECT') && (note ?? '').trim().length < 10) {
      throw new BadRequestException('Add a short note (at least 10 characters) explaining this decision');
    }

    const result = await this.prisma.$transaction(async (tx) => {
      const current = await tx.rentalApplication.findFirst({
        where: { id, ...scope },
        select: { status: true },
      });
      if (!current) throw new NotFoundException('Application not found');

      const to = nextApplicationStatus(action, current.status as ApplicationStatus);
      if (!to) {
        throw new ConflictException(
          `You cannot ${ACTION_LABEL[action]} an application that is ${current.status.toLowerCase().replace('_', ' ')}`,
        );
      }

      const moved = await tx.rentalApplication.updateMany({
        where: { id, status: current.status },
        data: {
          status: to,
          decidedAt: to === 'ACCEPTED' || to === 'REJECTED' || to === 'WITHDRAWN' ? new Date() : undefined,
        },
      });
      if (moved.count === 0)
        throw new ConflictException('This application was changed by someone else. Reload and try again.');

      await tx.applicationReview.create({
        data: {
          applicationId: id,
          fromStatus: current.status,
          toStatus: to,
          actorId: actor.id,
          note: note?.trim() || null,
        },
      });
      return { from: current.status, to };
    });

    await this.audit.record({
      actorId: actor.id,
      action: `APPLICATION_${result.to}`,
      entityType: 'RentalApplication',
      entityId: id,
      metadata: { from: result.from, to: result.to },
      ipAddress: ip,
    });
    return { id, status: result.to };
  }
}
