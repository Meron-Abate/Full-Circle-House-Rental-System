import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, ViewingStatus as PrismaViewingStatus } from '@prisma/client';
import { PERMISSIONS } from '../common/access-control.js';
import type { AuthenticatedUser } from '../common/types/authenticated-user.js';
import { AuditService } from '../shared/audit/audit.service.js';
import { PrismaService } from '../shared/prisma/prisma.service.js';
import { paginated, paginationArgs, Paginated } from '../shared/pagination/pagination.js';
import {
  canGiveFeedback,
  firstName,
  isOpenViewing,
  nextViewingStatus,
  validateProposedTime,
  validateRequestedWindow,
  ViewingAction,
  ViewingStatus,
} from './viewing.rules.js';
import type {
  FeedbackDto,
  OutcomeDto,
  ProposeViewingDto,
  ReasonDto,
  RequestViewingDto,
  RespondViewingDto,
  ViewingQueueQueryDto,
} from './dto/viewing.dto.js';
import type { NoteDto } from '../renters/dto/renter.dto.js';

const ACTION_LABEL: Record<ViewingAction, string> = {
  PROPOSE: 'propose a time for',
  ACCEPT: 'accept',
  DECLINE: 'decline',
  COMPLETE: 'complete',
  NO_SHOW: 'mark as no-show',
  CANCEL: 'cancel',
};

@Injectable()
export class ViewingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /**
   * Viewing requests are open to unverified accounts for now (email verification is not yet
   * enforced for viewings). Suspended accounts are still refused.
   */
  private requireConfirmed(user: AuthenticatedUser): void {
    if (user.status === 'SUSPENDED') {
      throw new ForbiddenException('Your account cannot request viewings');
    }
  }

  /** The team needs a way to reach the renter, so a request needs a mobile number on the account. */
  private async requireContactPhone(userId: string): Promise<void> {
    const u = await this.prisma.user.findUnique({ where: { id: userId }, select: { phone: true } });
    if (!u?.phone) {
      throw new BadRequestException('Add a mobile number to your account before sending a request');
    }
  }

  private requireManage(user: AuthenticatedUser): void {
    if (!user.permissions.includes(PERMISSIONS.VIEWING_MANAGE)) {
      throw new ForbiddenException('You do not have permission to perform this action');
    }
  }

  // ------------------------------------------------------------------ renter

  async request(user: AuthenticatedUser, propertyId: string, dto: RequestViewingDto, ip?: string) {
    this.requireConfirmed(user);
    await this.requireContactPhone(user.id);
    const property = await this.prisma.property.findUnique({
      where: { id: propertyId },
      select: { status: true, isAvailable: true },
    });
    if (!property || property.status !== 'APPROVED') throw new NotFoundException('Property not found');
    if (!property.isAvailable)
      throw new ConflictException('This home is not available for viewing right now');

    const from = new Date(dto.from);
    const to = new Date(dto.to);
    const problem = validateRequestedWindow(from, to, new Date());
    if (problem) throw new BadRequestException(problem);

    const open = await this.prisma.viewingAppointment.findFirst({
      where: { propertyId, renterId: user.id, status: { in: ['REQUESTED', 'PROPOSED', 'CONFIRMED'] } },
      select: { id: true },
    });
    if (open) throw new ConflictException('You already have an open viewing request for this home');

    const created = await this.prisma.viewingAppointment.create({
      data: {
        propertyId,
        renterId: user.id,
        preferredFrom: from,
        preferredTo: to,
        renterNote: dto.note || null,
      },
    });
    await this.audit.record({
      actorId: user.id,
      action: 'VIEWING_REQUESTED',
      entityType: 'ViewingAppointment',
      entityId: created.id,
      metadata: { propertyId },
      ipAddress: ip,
    });
    return { id: created.id, status: created.status };
  }

  async mine(user: AuthenticatedUser, page: { page: number; pageSize: number }) {
    const where = { renterId: user.id };
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.viewingAppointment.count({ where }),
      this.prisma.viewingAppointment.findMany({
        where,
        ...paginationArgs(page),
        orderBy: { createdAt: 'desc' },
        include: { property: { select: { reference: true, title: true } } },
      }),
    ]);
    return paginated(rows, total, page);
  }

  async renterCancel(user: AuthenticatedUser, id: string, dto: NoteDto, ip?: string) {
    return this.transition(
      id,
      'CANCEL',
      user,
      { renterId: user.id },
      { cancelReason: dto.note ?? null, cancelledById: user.id },
      null,
      ip,
    );
  }

  async feedback(user: AuthenticatedUser, id: string, dto: FeedbackDto, ip?: string) {
    const v = await this.prisma.viewingAppointment.findFirst({ where: { id, renterId: user.id } });
    if (!v) throw new NotFoundException('Viewing not found');
    if (!canGiveFeedback(v.status as ViewingStatus, v.renterRating)) {
      throw new ConflictException('Feedback can be given once, after the viewing has taken place');
    }
    const updated = await this.prisma.viewingAppointment.updateMany({
      where: { id, renterId: user.id, renterRating: null, status: 'COMPLETED' },
      data: { renterRating: dto.rating, renterFeedback: dto.comment?.trim() || null },
    });
    if (updated.count === 0) throw new ConflictException('Feedback has already been given');
    await this.audit.record({
      actorId: user.id,
      action: 'VIEWING_FEEDBACK_GIVEN',
      entityType: 'ViewingAppointment',
      entityId: id,
      metadata: { rating: dto.rating },
      ipAddress: ip,
    });
    return { id, rating: dto.rating };
  }

  // ------------------------------------------------------------------ team

  async queue(user: AuthenticatedUser, q: ViewingQueueQueryDto): Promise<Paginated<unknown>> {
    this.requireManage(user);
    const where: Prisma.ViewingAppointmentWhereInput = q.status
      ? { status: q.status as PrismaViewingStatus }
      : { status: { in: ['REQUESTED', 'PROPOSED', 'CONFIRMED'] } };
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.viewingAppointment.count({ where }),
      this.prisma.viewingAppointment.findMany({
        where,
        ...paginationArgs(q),
        orderBy: { createdAt: 'asc' },
        include: {
          property: {
            select: {
              reference: true,
              title: true,
              location: { select: { neighborhood: true, city: true } },
            },
          },
          renter: { select: { fullName: true, email: true, phone: true } },
        },
      }),
    ]);
    return paginated(rows, total, q);
  }

  async propose(user: AuthenticatedUser, id: string, dto: ProposeViewingDto, ip?: string) {
    this.requireManage(user);
    const at = new Date(dto.at);
    const problem = validateProposedTime(at, new Date());
    if (problem) throw new BadRequestException(problem);
    return this.transition(
      id,
      'PROPOSE',
      user,
      {},
      { proposedAt: at, coordinatorId: user.id, landlordNote: null },
      dto.note ?? null,
      ip,
    );
  }

  async complete(user: AuthenticatedUser, id: string, dto: OutcomeDto, ip?: string) {
    this.requireManage(user);
    return this.transition(
      id,
      'COMPLETE',
      user,
      {},
      { outcome: dto.outcome?.trim() || null, coordinatorId: user.id },
      null,
      ip,
    );
  }

  async noShow(user: AuthenticatedUser, id: string, dto: NoteDto, ip?: string) {
    this.requireManage(user);
    return this.transition(
      id,
      'NO_SHOW',
      user,
      {},
      { outcome: dto.note?.trim() || null, coordinatorId: user.id },
      null,
      ip,
    );
  }

  async teamCancel(user: AuthenticatedUser, id: string, dto: ReasonDto, ip?: string) {
    this.requireManage(user);
    return this.transition(
      id,
      'CANCEL',
      user,
      {},
      { cancelReason: dto.reason.trim(), cancelledById: user.id },
      null,
      ip,
    );
  }

  // ------------------------------------------------------------------ landlord

  async forLandlord(user: AuthenticatedUser, page: { page: number; pageSize: number }) {
    const where: Prisma.ViewingAppointmentWhereInput = { property: { landlordId: user.id } };
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.viewingAppointment.count({ where }),
      this.prisma.viewingAppointment.findMany({
        where,
        ...paginationArgs(page),
        orderBy: { updatedAt: 'desc' },
        include: {
          property: { select: { reference: true, title: true, landlordId: true } },
          renter: { select: { fullName: true } },
        },
      }),
    ]);
    // Landlords see the renter's first name only; full details are shared by the team.
    return paginated(
      rows.map((v) => ({
        id: v.id,
        status: v.status,
        preferredFrom: v.preferredFrom,
        preferredTo: v.preferredTo,
        proposedAt: v.proposedAt,
        landlordNote: v.landlordNote,
        renterFirstName: firstName(v.renter.fullName),
        property: { reference: v.property.reference, title: v.property.title },
      })),
      total,
      page,
    );
  }

  async landlordRespond(user: AuthenticatedUser, id: string, dto: RespondViewingDto, ip?: string) {
    if (!user.permissions.includes(PERMISSIONS.VIEWING_RESPOND)) {
      throw new ForbiddenException('You do not have permission to perform this action');
    }
    const v = await this.prisma.viewingAppointment.findUnique({
      where: { id },
      include: { property: { select: { landlordId: true } } },
    });
    if (!v || v.property.landlordId !== user.id) throw new NotFoundException('Viewing not found');
    return this.transition(
      id,
      dto.accept ? 'ACCEPT' : 'DECLINE',
      user,
      { propertyId: v.propertyId },
      // Declining clears the proposed time, so the team can propose another.
      { landlordNote: dto.note?.trim() || null, ...(dto.accept ? {} : { proposedAt: null }) },
      null,
      ip,
    );
  }

  // ------------------------------------------------------------------ shared transition

  /**
   * Applies one transition atomically. `scope` restricts which rows may change (renter id, property id)
   * so a caller cannot act on someone else's viewing even with a guessed id.
   */
  private async transition(
    id: string,
    action: ViewingAction,
    actor: AuthenticatedUser,
    scope: { renterId?: string; propertyId?: string },
    changes: Prisma.ViewingAppointmentUpdateManyMutationInput,
    note: string | null,
    ip?: string,
  ) {
    const result = await this.prisma.$transaction(async (tx) => {
      const current = await tx.viewingAppointment.findFirst({
        where: { id, ...scope },
        select: { status: true },
      });
      if (!current) throw new NotFoundException('Viewing not found');
      const to = nextViewingStatus(action, current.status as ViewingStatus);
      if (!to) {
        throw new ConflictException(
          `You cannot ${ACTION_LABEL[action]} a viewing that is ${current.status.toLowerCase().replace('_', ' ')}`,
        );
      }
      const moved = await tx.viewingAppointment.updateMany({
        where: { id, status: current.status },
        data: { ...changes, status: to },
      });
      if (moved.count === 0)
        throw new ConflictException('This viewing was changed by someone else. Reload and try again.');
      return { from: current.status as ViewingStatus, to, note };
    });

    await this.audit.record({
      actorId: actor.id,
      action: `VIEWING_${result.to}`,
      entityType: 'ViewingAppointment',
      entityId: id,
      metadata: { from: result.from, to: result.to, note: result.note ? 'provided' : null },
      ipAddress: ip,
    });
    return { id, status: result.to, isOpen: isOpenViewing(result.to) };
  }
}
