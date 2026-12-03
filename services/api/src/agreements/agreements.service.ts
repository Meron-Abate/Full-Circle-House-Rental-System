import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  PayloadTooLargeException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { createReadStream, promises as fs } from 'node:fs';
import type { Readable } from 'node:stream';
import { PERMISSIONS } from '../common/access-control';
import type { AuthenticatedUser } from '../common/types/authenticated-user';
import { AuditService } from '../shared/audit/audit.service';
import { detectDocument, DOCUMENT_MAX_BYTES } from '../shared/media/file-signature';
import { MediaStorageService } from '../shared/media/media-storage.service';
import { PrismaService } from '../shared/prisma/prisma.service';
import { formatMinorAsEtb, parseEtbToMinor } from '../properties/money';
import {
  advanceOutstanding,
  AgreementAction,
  AgreementStatus,
  canRespondToOffer,
  fullyApproved,
  fullySigned,
  missingTerms,
  nextAgreementStatus,
  PartyRole,
  renderAgreementHtml,
  TermsInput,
  termsEditable,
} from './agreement.rules';
import type {
  CancelAgreementDto,
  HandoverDto,
  NegotiationMessageDto,
  OfferDto,
  OfferResponseDto,
  PaymentDto,
  TermsDto,
  TypedNameDto,
} from './dto/agreement.dto';

type Role = 'TEAM' | 'LANDLORD' | 'RENTER';

/** Who the caller is for one application or agreement. Null means no access (reported as 404). */
function roleFor(user: AuthenticatedUser, landlordId: string, renterId: string): Role | null {
  if (user.permissions.includes(PERMISSIONS.AGREEMENT_MANAGE)) return 'TEAM';
  if (!user.permissions.includes(PERMISSIONS.AGREEMENT_PARTICIPATE)) return null;
  if (user.id === renterId) return 'RENTER';
  if (user.id === landlordId) return 'LANDLORD';
  return null;
}

const AGREEMENT_INCLUDE = {
  terms: true,
  approvals: true,
  signatures: true,
  payments: { orderBy: { paidOn: 'asc' as const } },
  handover: true,
  attachments: { orderBy: { createdAt: 'asc' as const } },
  versions: {
    orderBy: { version: 'asc' as const },
    select: { version: true, reason: true, createdAt: true },
  },
} satisfies Prisma.RentalAgreementInclude;

@Injectable()
export class AgreementsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly storage: MediaStorageService,
  ) {}

  // ------------------------------------------------------------------ helpers

  private async loadApplication(id: string) {
    const app = await this.prisma.rentalApplication.findUnique({
      where: { id },
      include: {
        property: { include: { location: true } },
        agreement: { select: { id: true, status: true } },
      },
    });
    if (!app) throw new NotFoundException('Application not found');
    return app;
  }

  /** Participants may read the negotiation for an application they are part of. */
  private async applicationRole(user: AuthenticatedUser, id: string) {
    const app = await this.loadApplication(id);
    const role = roleFor(user, app.property.landlordId, app.renterId);
    if (!role) throw new NotFoundException('Application not found');
    return { app, role };
  }

  private async namesFor(ids: (string | null | undefined)[]): Promise<Map<string, string>> {
    const unique = [...new Set(ids.filter((x): x is string => !!x))];
    if (unique.length === 0) return new Map();
    const users = await this.prisma.user.findMany({
      where: { id: { in: unique } },
      select: { id: true, fullName: true },
    });
    return new Map(users.map((u) => [u.id, u.fullName]));
  }

  private firstName(full: string | undefined): string {
    return (full ?? '').trim().split(/\s+/)[0] ?? '';
  }

  private assertNegotiationOpen(app: { status: string }): void {
    if (app.status !== 'ACCEPTED') {
      throw new ConflictException('Negotiation opens once the application has been accepted');
    }
  }

  // ------------------------------------------------------------------ negotiation

  async negotiation(user: AuthenticatedUser, applicationId: string) {
    const { app, role } = await this.applicationRole(user, applicationId);
    const entries = await this.prisma.negotiationEntry.findMany({
      where: { applicationId },
      orderBy: { createdAt: 'asc' },
    });
    const names = await this.namesFor(entries.map((e) => e.authorId));
    const agreement = await this.prisma.rentalAgreement.findUnique({
      where: { applicationId },
      select: { id: true, status: true },
    });
    return {
      applicationId,
      status: app.status,
      agreement: agreement ? { id: agreement.id, status: agreement.status } : null,
      yourRole: role,
      negotiationOpen: app.status === 'ACCEPTED',
      entries: entries.map((e) => ({
        id: e.id,
        kind: e.kind,
        authorRole: e.authorRole,
        authorName:
          e.authorRole === 'TEAM' ? 'Home Rental team' : this.firstName(names.get(e.authorId ?? '')),
        body: e.body,
        offer:
          e.kind === 'OFFER'
            ? {
                rent: e.offerRentMinor != null ? formatMinorAsEtb(e.offerRentMinor) : null,
                advance: e.offerAdvanceMinor != null ? formatMinorAsEtb(e.offerAdvanceMinor) : null,
                months: e.offerMonths,
                status: e.offerStatus,
                respondedAt: e.respondedAt,
              }
            : null,
        createdAt: e.createdAt,
      })),
    };
  }

  async postMessage(user: AuthenticatedUser, applicationId: string, dto: NegotiationMessageDto, ip?: string) {
    const { app, role } = await this.applicationRole(user, applicationId);
    this.assertNegotiationOpen(app);
    const entry = await this.prisma.negotiationEntry.create({
      data: { applicationId, authorId: user.id, authorRole: role, kind: 'MESSAGE', body: dto.body },
    });
    await this.audit.record({
      actorId: user.id,
      action: 'NEGOTIATION_MESSAGE',
      entityType: 'RentalApplication',
      entityId: applicationId,
      metadata: { entryId: entry.id },
      ipAddress: ip,
    });
    return { id: entry.id };
  }

  async postOffer(user: AuthenticatedUser, applicationId: string, dto: OfferDto, ip?: string) {
    const { app, role } = await this.applicationRole(user, applicationId);
    this.assertNegotiationOpen(app);
    if (app.agreement && !termsEditable(app.agreement.status as AgreementStatus)) {
      throw new ConflictException('The agreement is already signed. Changes now go through the team.');
    }
    if (dto.rent === undefined && dto.advance === undefined && dto.months === undefined) {
      throw new BadRequestException('An offer needs a rent, an advance or a lease length');
    }
    const entry = await this.prisma.$transaction(async (tx) => {
      // A new offer replaces older open offers from the same side, so there is one live proposal at a time.
      await tx.negotiationEntry.updateMany({
        where: { applicationId, kind: 'OFFER', offerStatus: 'OPEN', authorRole: role },
        data: { offerStatus: 'SUPERSEDED' },
      });
      return tx.negotiationEntry.create({
        data: {
          applicationId,
          authorId: user.id,
          authorRole: role,
          kind: 'OFFER',
          body: dto.note?.trim() || null,
          offerRentMinor: dto.rent !== undefined ? parseEtbToMinor(dto.rent) : null,
          offerAdvanceMinor: dto.advance !== undefined ? parseEtbToMinor(dto.advance) : null,
          offerMonths: dto.months ?? null,
          offerStatus: 'OPEN',
        },
      });
    });
    await this.audit.record({
      actorId: user.id,
      action: 'NEGOTIATION_OFFER',
      entityType: 'RentalApplication',
      entityId: applicationId,
      metadata: { entryId: entry.id, by: role },
      ipAddress: ip,
    });
    return { id: entry.id, status: 'OPEN' };
  }

  async respondToOffer(
    user: AuthenticatedUser,
    applicationId: string,
    entryId: string,
    dto: OfferResponseDto,
    ip?: string,
  ) {
    const { app, role } = await this.applicationRole(user, applicationId);
    this.assertNegotiationOpen(app);
    const offer = await this.prisma.negotiationEntry.findFirst({
      where: { id: entryId, applicationId, kind: 'OFFER' },
    });
    if (!offer) throw new NotFoundException('Offer not found');
    if (offer.offerStatus !== 'OPEN') throw new ConflictException('This offer has already been answered');
    if (!canRespondToOffer(offer.authorRole as 'TEAM' | 'LANDLORD' | 'RENTER', role)) {
      throw new ForbiddenException('You cannot answer this offer');
    }

    const agreement = app.agreement
      ? await this.prisma.rentalAgreement.findUnique({
          where: { id: app.agreement.id },
          select: { id: true, status: true },
        })
      : null;

    if (!dto.accept) {
      await this.prisma.negotiationEntry.update({
        where: { id: entryId },
        data: { offerStatus: 'REJECTED', respondedById: user.id, respondedAt: new Date() },
      });
      await this.audit.record({
        actorId: user.id,
        action: 'NEGOTIATION_OFFER_REJECTED',
        entityType: 'RentalApplication',
        entityId: applicationId,
        metadata: { entryId },
        ipAddress: ip,
      });
      return { id: entryId, status: 'REJECTED' };
    }

    if (agreement && !termsEditable(agreement.status as AgreementStatus)) {
      throw new ConflictException('The agreement is already signed. Changes now go through the team.');
    }

    await this.prisma.$transaction(async (tx) => {
      const moved = await tx.negotiationEntry.updateMany({
        where: { id: entryId, offerStatus: 'OPEN' },
        data: { offerStatus: 'ACCEPTED', respondedById: user.id, respondedAt: new Date() },
      });
      if (moved.count === 0) throw new ConflictException('This offer has already been answered');
      // Accepting one offer supersedes the others still open.
      await tx.negotiationEntry.updateMany({
        where: { applicationId, kind: 'OFFER', offerStatus: 'OPEN', id: { not: entryId } },
        data: { offerStatus: 'SUPERSEDED' },
      });
      if (agreement) {
        await this.applyOfferToTerms(tx, agreement.id, offer, user.id);
      }
    });

    await this.audit.record({
      actorId: user.id,
      action: 'NEGOTIATION_OFFER_ACCEPTED',
      entityType: 'RentalApplication',
      entityId: applicationId,
      metadata: { entryId },
      ipAddress: ip,
    });
    return { id: entryId, status: 'ACCEPTED' };
  }

  /** When an accepted offer lands on a live agreement, the terms change and the new version is recorded. */
  private async applyOfferToTerms(
    tx: Prisma.TransactionClient,
    agreementId: string,
    offer: { offerRentMinor: number | null; offerAdvanceMinor: number | null; offerMonths: number | null },
    actorId: string,
  ) {
    const patch: Prisma.AgreementTermsUpdateInput = {};
    if (offer.offerRentMinor != null) patch.monthlyRentMinor = offer.offerRentMinor;
    if (offer.offerAdvanceMinor != null) patch.advanceMinor = offer.offerAdvanceMinor;
    if (offer.offerMonths != null) patch.leaseMonths = offer.offerMonths;
    if (Object.keys(patch).length === 0) return;
    await tx.agreementTerms.update({ where: { agreementId }, data: patch });
    await this.newVersion(tx, agreementId, 'Terms changed by an accepted offer', actorId);
  }

  // ------------------------------------------------------------------ agreement: create and terms

  async createFromApplication(user: AuthenticatedUser, applicationId: string, ip?: string) {
    this.requireTeam(user);
    const app = await this.loadApplication(applicationId);
    if (app.status !== 'ACCEPTED')
      throw new ConflictException('An agreement can be prepared once the application is accepted');
    if (app.agreement) throw new ConflictException('An agreement already exists for this application');

    // Start from the latest accepted offer, otherwise from the listing.
    const accepted = await this.prisma.negotiationEntry.findFirst({
      where: { applicationId, kind: 'OFFER', offerStatus: 'ACCEPTED' },
      orderBy: { respondedAt: 'desc' },
    });

    const agreement = await this.prisma.$transaction(async (tx) => {
      const [{ nextval }] = await tx.$queryRaw<
        { nextval: bigint }[]
      >`SELECT nextval('agreement_reference_seq') AS nextval`;
      const created = await tx.rentalAgreement.create({
        data: {
          reference: `AG-${String(nextval).padStart(6, '0')}`,
          applicationId,
          propertyId: app.propertyId,
          renterId: app.renterId,
          landlordId: app.property.landlordId,
          status: 'DRAFTING',
          terms: {
            create: {
              monthlyRentMinor: accepted?.offerRentMinor ?? app.property.monthlyRentMinor,
              advanceMinor: accepted?.offerAdvanceMinor ?? app.property.advanceMinor,
              leaseMonths: accepted?.offerMonths ?? null,
            },
          },
        },
      });
      await this.newVersion(tx, created.id, 'Agreement prepared', user.id);
      return created;
    });

    await this.audit.record({
      actorId: user.id,
      action: 'AGREEMENT_CREATED',
      entityType: 'RentalAgreement',
      entityId: agreement.id,
      metadata: { applicationId },
      ipAddress: ip,
    });
    return { id: agreement.id, reference: agreement.reference, status: agreement.status };
  }

  async updateTerms(user: AuthenticatedUser, id: string, dto: TermsDto, ip?: string) {
    this.requireTeam(user);
    const agreement = await this.loadAgreement(id);
    if (!termsEditable(agreement.status as AgreementStatus)) {
      throw new ConflictException(
        `Terms cannot change while the agreement is ${agreement.status.toLowerCase()}`,
      );
    }
    const patch: Prisma.AgreementTermsUpdateInput = {};
    if (dto.monthlyRent !== undefined) patch.monthlyRentMinor = parseEtbToMinor(dto.monthlyRent);
    if (dto.advance !== undefined) patch.advanceMinor = parseEtbToMinor(dto.advance);
    if (dto.leaseMonths !== undefined) patch.leaseMonths = dto.leaseMonths;
    if (dto.startDate !== undefined) patch.startDate = new Date(dto.startDate);
    if (dto.paymentTerms !== undefined) patch.paymentTerms = dto.paymentTerms || null;
    if (dto.responsibilities !== undefined) patch.responsibilities = dto.responsibilities || null;
    if (dto.terminationTerms !== undefined) patch.terminationTerms = dto.terminationTerms || null;

    await this.prisma.$transaction(async (tx) => {
      await tx.agreementTerms.update({ where: { agreementId: id }, data: patch });
      await this.newVersion(tx, id, dto.reason.trim(), user.id);
    });
    await this.audit.record({
      actorId: user.id,
      action: 'AGREEMENT_TERMS_CHANGED',
      entityType: 'RentalAgreement',
      entityId: id,
      ipAddress: ip,
    });
    return this.getAgreement(user, id);
  }

  async submit(user: AuthenticatedUser, id: string, ip?: string) {
    this.requireTeam(user);
    const agreement = await this.loadAgreement(id);
    if (agreement.status !== 'DRAFTING') {
      throw new ConflictException(
        `Only a draft can be sent for review (this agreement is ${agreement.status.toLowerCase()})`,
      );
    }
    const missing = missingTerms(this.termsOf(agreement));
    if (missing.length) throw new BadRequestException({ message: 'The terms are not complete yet', missing });
    await this.transition(id, 'SUBMIT', user, ip);
    return this.getAgreement(user, id);
  }

  // ------------------------------------------------------------------ approval and signing

  async approve(user: AuthenticatedUser, id: string, ip?: string) {
    const agreement = await this.loadAgreement(id);
    const role = roleFor(user, agreement.landlordId, agreement.renterId);
    if (role !== 'LANDLORD' && role !== 'RENTER') throw new NotFoundException('Agreement not found');
    if (agreement.status !== 'UNDER_REVIEW')
      throw new ConflictException('This version is not open for approval');

    await this.prisma.$transaction(async (tx) => {
      await tx.agreementApproval.upsert({
        where: { agreementId_version_role: { agreementId: id, version: agreement.currentVersion, role } },
        create: { agreementId: id, version: agreement.currentVersion, role, approvedById: user.id },
        update: {},
      });
      const approvals = await tx.agreementApproval.findMany({
        where: { agreementId: id, version: agreement.currentVersion },
        select: { role: true },
      });
      if (fullyApproved(approvals.map((a) => a.role))) {
        await this.transitionTx(tx, id, 'FULLY_APPROVED', user);
      }
    });
    await this.audit.record({
      actorId: user.id,
      action: 'AGREEMENT_APPROVED',
      entityType: 'RentalAgreement',
      entityId: id,
      metadata: { role, version: agreement.currentVersion },
      ipAddress: ip,
    });
    return this.getAgreement(user, id);
  }

  async sign(user: AuthenticatedUser, id: string, dto: TypedNameDto, ip?: string) {
    const agreement = await this.loadAgreement(id);
    const role = roleFor(user, agreement.landlordId, agreement.renterId);
    if (!role) throw new NotFoundException('Agreement not found');
    if (agreement.status !== 'SIGNING')
      throw new ConflictException('The agreement is not ready to be signed');

    const partyRole: PartyRole = role === 'TEAM' ? 'COMPANY' : role;
    if (role !== 'TEAM') {
      // Landlords and renters must type their own name exactly as on their account.
      const account = await this.prisma.user.findUniqueOrThrow({
        where: { id: user.id },
        select: { fullName: true },
      });
      if (dto.typedName.trim().toLowerCase() !== account.fullName.trim().toLowerCase()) {
        throw new BadRequestException('Type your full name exactly as it appears on your account to sign');
      }
    }

    await this.prisma.$transaction(async (tx) => {
      const approvals = await tx.agreementApproval.findMany({
        where: { agreementId: id, version: agreement.currentVersion },
        select: { role: true },
      });
      if (!fullyApproved(approvals.map((a) => a.role)))
        throw new ConflictException('Both parties must approve before signing');
      try {
        await tx.agreementSignature.create({
          data: {
            agreementId: id,
            role: partyRole,
            version: agreement.currentVersion,
            signedById: user.id,
            typedName: dto.typedName.trim(),
          },
        });
      } catch (err) {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
          throw new ConflictException('This party has already signed');
        }
        throw err;
      }
      const signed = await tx.agreementSignature.findMany({
        where: { agreementId: id },
        select: { role: true },
      });
      if (fullySigned(signed.map((s) => s.role as PartyRole))) {
        await this.transitionTx(tx, id, 'FULLY_SIGNED', user);
      }
    });
    await this.audit.record({
      actorId: user.id,
      action: 'AGREEMENT_SIGNED',
      entityType: 'RentalAgreement',
      entityId: id,
      metadata: { role: partyRole, version: agreement.currentVersion },
      ipAddress: ip,
    });
    return this.getAgreement(user, id);
  }

  // ------------------------------------------------------------------ handover, activation, cancel

  async recordHandover(user: AuthenticatedUser, id: string, dto: HandoverDto, ip?: string) {
    this.requireTeam(user);
    const agreement = await this.loadAgreement(id);
    if (agreement.status !== 'SIGNED')
      throw new ConflictException('Handover can be recorded once the agreement is signed');
    try {
      await this.prisma.propertyHandover.create({
        data: {
          agreementId: id,
          handoverDate: new Date(dto.handoverDate),
          keysHandedOver: dto.keysHandedOver,
          electricityReading: dto.electricityReading || null,
          waterReading: dto.waterReading || null,
          notes: dto.notes || null,
          recordedById: user.id,
        },
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new ConflictException('A handover is already recorded for this agreement');
      }
      throw err;
    }
    await this.audit.record({
      actorId: user.id,
      action: 'HANDOVER_RECORDED',
      entityType: 'RentalAgreement',
      entityId: id,
      ipAddress: ip,
    });
    return this.getAgreement(user, id);
  }

  async confirmHandover(user: AuthenticatedUser, id: string, ip?: string) {
    const agreement = await this.loadAgreement(id);
    const role = roleFor(user, agreement.landlordId, agreement.renterId);
    if (role !== 'LANDLORD' && role !== 'RENTER') throw new NotFoundException('Agreement not found');
    const handover = await this.prisma.propertyHandover.findUnique({ where: { agreementId: id } });
    if (!handover) throw new ConflictException('The handover has not been recorded yet');

    await this.prisma.$transaction(async (tx) => {
      const data =
        role === 'LANDLORD' ? { landlordConfirmedAt: new Date() } : { renterConfirmedAt: new Date() };
      await tx.propertyHandover.update({ where: { agreementId: id }, data });
      const h = await tx.propertyHandover.findUniqueOrThrow({ where: { agreementId: id } });
      if (h.landlordConfirmedAt && h.renterConfirmedAt) {
        await this.transitionTx(tx, id, 'ACTIVATE', user);
        await tx.rentalAgreement.update({ where: { id }, data: { activatedAt: new Date() } });
      }
    });
    await this.audit.record({
      actorId: user.id,
      action: 'HANDOVER_CONFIRMED',
      entityType: 'RentalAgreement',
      entityId: id,
      metadata: { role },
      ipAddress: ip,
    });
    return this.getAgreement(user, id);
  }

  async cancel(user: AuthenticatedUser, id: string, dto: CancelAgreementDto, ip?: string) {
    this.requireTeam(user);
    await this.loadAgreement(id);
    await this.prisma.$transaction(async (tx) => {
      await this.transitionTx(tx, id, 'CANCEL', user);
      await tx.rentalAgreement.update({ where: { id }, data: { cancelReason: dto.reason.trim() } });
    });
    await this.audit.record({
      actorId: user.id,
      action: 'AGREEMENT_CANCELLED',
      entityType: 'RentalAgreement',
      entityId: id,
      ipAddress: ip,
    });
    return this.getAgreement(user, id);
  }

  // ------------------------------------------------------------------ payments

  async recordPayment(user: AuthenticatedUser, id: string, dto: PaymentDto, ip?: string) {
    if (!user.permissions.includes(PERMISSIONS.PAYMENT_RECORD))
      throw new ForbiddenException('You do not have permission to perform this action');
    const agreement = await this.loadAgreement(id);
    if (agreement.status !== 'SIGNED' && agreement.status !== 'ACTIVE') {
      throw new ConflictException('Payments can be recorded once the agreement is signed');
    }
    const amountMinor = parseEtbToMinor(dto.amount);
    if (amountMinor <= 0) throw new BadRequestException('The amount must be more than zero');
    try {
      const payment = await this.prisma.rentalPaymentRecord.create({
        data: {
          agreementId: id,
          kind: dto.kind,
          amountMinor,
          paidOn: new Date(dto.paidOn),
          method: dto.method,
          reference: dto.reference || null,
          note: dto.note || null,
          recordedById: user.id,
        },
      });
      await this.audit.record({
        actorId: user.id,
        action: 'PAYMENT_RECORDED',
        entityType: 'RentalAgreement',
        entityId: id,
        metadata: { paymentId: payment.id, kind: dto.kind, amountMinor },
        ipAddress: ip,
      });
      return { id: payment.id };
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new ConflictException('A payment with this method and reference is already recorded');
      }
      throw err;
    }
  }

  // ------------------------------------------------------------------ reading

  async getAgreement(user: AuthenticatedUser, id: string) {
    const a = await this.prisma.rentalAgreement.findUnique({ where: { id }, include: AGREEMENT_INCLUDE });
    if (!a) throw new NotFoundException('Agreement not found');
    const role = roleFor(user, a.landlordId, a.renterId);
    if (!role) throw new NotFoundException('Agreement not found');

    const property = await this.prisma.property.findUniqueOrThrow({
      where: { id: a.propertyId },
      include: { location: true },
    });
    const names = await this.namesFor([a.landlordId, a.renterId]);
    const terms = a.terms!;
    const paid = a.payments.filter((p) => p.kind === 'ADVANCE').map((p) => p.amountMinor);
    const currentApprovals = a.approvals.filter((x) => x.version === a.currentVersion).map((x) => x.role);
    const currentSignatures = a.signatures.filter((x) => x.version === a.currentVersion).map((x) => x.role);
    return {
      id: a.id,
      reference: a.reference,
      status: a.status,
      version: a.currentVersion,
      yourRole: role,
      property: {
        reference: property.reference,
        title: property.title,
        neighborhood: property.location?.neighborhood ?? null,
        city: property.location?.city ?? null,
      },
      parties: {
        landlord:
          role === 'RENTER' ? this.firstName(names.get(a.landlordId)) : (names.get(a.landlordId) ?? ''),
        renter: role === 'LANDLORD' ? this.firstName(names.get(a.renterId)) : (names.get(a.renterId) ?? ''),
      },
      terms: {
        monthlyRent: formatMinorAsEtb(terms.monthlyRentMinor),
        advance: formatMinorAsEtb(terms.advanceMinor),
        leaseMonths: terms.leaseMonths,
        startDate: terms.startDate ? terms.startDate.toISOString().slice(0, 10) : null,
        paymentTerms: terms.paymentTerms,
        responsibilities: terms.responsibilities,
        terminationTerms: terms.terminationTerms,
      },
      missingTerms: missingTerms(this.termsOf(a)),
      approvalsForCurrentVersion: currentApprovals,
      signedForCurrentVersion: currentSignatures,
      advance: {
        expected: formatMinorAsEtb(terms.advanceMinor),
        outstanding: formatMinorAsEtb(advanceOutstanding(terms.advanceMinor, paid)),
      },
      payments: a.payments.map((p) => ({
        id: p.id,
        kind: p.kind,
        amount: formatMinorAsEtb(p.amountMinor),
        paidOn: p.paidOn,
        method: p.method,
        reference: role === 'TEAM' ? p.reference : null,
      })),
      handover: a.handover
        ? {
            handoverDate: a.handover.handoverDate,
            keysHandedOver: a.handover.keysHandedOver,
            electricityReading: a.handover.electricityReading,
            waterReading: a.handover.waterReading,
            notes: a.handover.notes,
            landlordConfirmed: !!a.handover.landlordConfirmedAt,
            renterConfirmed: !!a.handover.renterConfirmedAt,
          }
        : null,
      attachments: a.attachments.map((x) => ({
        id: x.id,
        kind: x.kind,
        mimeType: x.mimeType,
        sizeBytes: x.sizeBytes,
        createdAt: x.createdAt,
      })),
      versions: a.versions.map((v) => ({ version: v.version, reason: v.reason, createdAt: v.createdAt })),
      cancelReason: role === 'TEAM' ? a.cancelReason : null,
      activatedAt: a.activatedAt,
      createdAt: a.createdAt,
      updatedAt: a.updatedAt,
    };
  }

  /** Agreements where the caller is the landlord or the renter. */
  async mine(user: AuthenticatedUser) {
    if (!user.permissions.includes(PERMISSIONS.AGREEMENT_PARTICIPATE))
      throw new ForbiddenException('You do not have permission to perform this action');
    const rows = await this.prisma.rentalAgreement.findMany({
      where: { OR: [{ renterId: user.id }, { landlordId: user.id }] },
      orderBy: { updatedAt: 'desc' },
      include: { terms: true },
    });
    const props = await this.prisma.property.findMany({
      where: { id: { in: rows.map((r) => r.propertyId) } },
      select: { id: true, reference: true, title: true },
    });
    return rows.map((r) => {
      const p = props.find((x) => x.id === r.propertyId);
      return {
        id: r.id,
        reference: r.reference,
        status: r.status,
        yourRole: r.renterId === user.id ? 'RENTER' : 'LANDLORD',
        property: p ? { reference: p.reference, title: p.title } : null,
        monthlyRent: r.terms ? formatMinorAsEtb(r.terms.monthlyRentMinor) : null,
        updatedAt: r.updatedAt,
      };
    });
  }

  /** The rendered document for one version (default: the current one). Participants and team only. */
  async document(user: AuthenticatedUser, id: string, version?: number): Promise<string> {
    const a = await this.loadAgreement(id);
    const role = roleFor(user, a.landlordId, a.renterId);
    if (!role) throw new NotFoundException('Agreement not found');
    const v = await this.prisma.agreementVersion.findFirst({
      where: { agreementId: id, version: version ?? a.currentVersion },
    });
    if (!v) throw new NotFoundException('Version not found');
    return v.body;
  }

  // ------------------------------------------------------------------ attachments

  async uploadAttachment(
    user: AuthenticatedUser,
    id: string,
    kind: string,
    file: { path: string; size: number } | undefined,
    ip?: string,
  ) {
    if (!file) throw new BadRequestException('Attach a file in the "file" field');
    try {
      const a = await this.loadAgreement(id);
      const role = roleFor(user, a.landlordId, a.renterId);
      if (!role) throw new NotFoundException('Agreement not found');
      const head = await readHead(file.path, 16);
      const detected = detectDocument(head);
      if (!detected) throw new BadRequestException('Unsupported file. Upload a PDF, JPEG, PNG or WebP file.');
      if (file.size > DOCUMENT_MAX_BYTES)
        throw new PayloadTooLargeException('Files must be 10 MB or smaller');
      const key = await this.storage.commitPrivate(file.path, 'agreements', id, detected.ext);
      try {
        const row = await this.prisma.agreementAttachment.create({
          data: {
            agreementId: id,
            kind,
            storageKey: key,
            mimeType: detected.mime,
            sizeBytes: file.size,
            uploadedById: user.id,
          },
        });
        await this.audit.record({
          actorId: user.id,
          action: 'AGREEMENT_ATTACHMENT_ADDED',
          entityType: 'RentalAgreement',
          entityId: id,
          metadata: { attachmentId: row.id, kind },
          ipAddress: ip,
        });
        return { id: row.id, kind: row.kind, mimeType: row.mimeType, sizeBytes: row.sizeBytes };
      } catch (err) {
        await this.storage.remove(key).catch(() => undefined);
        throw err;
      }
    } finally {
      await this.storage.discard(file.path);
    }
  }

  async openAttachment(
    user: AuthenticatedUser,
    id: string,
    attachmentId: string,
  ): Promise<{ stream: Readable; mimeType: string; sizeBytes: number }> {
    const a = await this.loadAgreement(id);
    if (!roleFor(user, a.landlordId, a.renterId)) throw new NotFoundException('File not found');
    const att = await this.prisma.agreementAttachment.findFirst({
      where: { id: attachmentId, agreementId: id },
    });
    if (!att || !(await this.storage.exists(att.storageKey))) throw new NotFoundException('File not found');
    return {
      stream: createReadStream(this.storage.resolveKey(att.storageKey)),
      mimeType: att.mimeType,
      sizeBytes: att.sizeBytes,
    };
  }

  // ------------------------------------------------------------------ internals

  private requireTeam(user: AuthenticatedUser): void {
    if (!user.permissions.includes(PERMISSIONS.AGREEMENT_MANAGE))
      throw new ForbiddenException('You do not have permission to perform this action');
  }

  private async loadAgreement(id: string) {
    const a = await this.prisma.rentalAgreement.findUnique({
      where: { id },
      include: { terms: true, approvals: true, signatures: true },
    });
    if (!a || !a.terms) throw new NotFoundException('Agreement not found');
    return a;
  }

  private termsOf(a: {
    terms: {
      monthlyRentMinor: number;
      advanceMinor: number;
      leaseMonths: number | null;
      startDate: Date | null;
      paymentTerms: string | null;
      responsibilities: string | null;
      terminationTerms: string | null;
    } | null;
  }): TermsInput {
    const t = a.terms!;
    return {
      monthlyRentMinor: t.monthlyRentMinor,
      advanceMinor: t.advanceMinor,
      leaseMonths: t.leaseMonths,
      startDate: t.startDate,
      paymentTerms: t.paymentTerms,
      responsibilities: t.responsibilities,
      terminationTerms: t.terminationTerms,
    };
  }

  private async transition(id: string, action: AgreementAction, actor: AuthenticatedUser, ip?: string) {
    await this.prisma.$transaction((tx) => this.transitionTx(tx, id, action, actor));
    await this.audit.record({
      actorId: actor.id,
      action: `AGREEMENT_${action}`,
      entityType: 'RentalAgreement',
      entityId: id,
      ipAddress: ip,
    });
  }

  private async transitionTx(
    tx: Prisma.TransactionClient,
    id: string,
    action: AgreementAction,
    _actor: AuthenticatedUser,
  ) {
    const current = await tx.rentalAgreement.findUnique({ where: { id }, select: { status: true } });
    if (!current) throw new NotFoundException('Agreement not found');
    const to = nextAgreementStatus(action, current.status as AgreementStatus);
    if (!to) {
      throw new ConflictException(
        `This step is not possible while the agreement is ${current.status.toLowerCase()}`,
      );
    }
    const moved = await tx.rentalAgreement.updateMany({
      where: { id, status: current.status },
      data: { status: to },
    });
    if (moved.count === 0)
      throw new ConflictException('This agreement was changed by someone else. Reload and try again.');
  }

  /**
   * Records a new version of the agreement document from the current terms. Changing terms also
   * clears approvals and signatures (they belong to the previous version) and returns the
   * agreement to drafting, so the team reviews the new terms first.
   */
  private async newVersion(
    tx: Prisma.TransactionClient,
    agreementId: string,
    reason: string,
    actorId: string,
  ) {
    const agreement = await tx.rentalAgreement.findUniqueOrThrow({ where: { id: agreementId } });

    const terms = await tx.agreementTerms.findUniqueOrThrow({ where: { agreementId } });
    const app = await tx.rentalApplication.findUniqueOrThrow({
      where: { id: agreement.applicationId },
      include: { property: { include: { location: true } } },
    });
    const names = await tx.user.findMany({
      where: { id: { in: [agreement.landlordId, agreement.renterId] } },
      select: { id: true, fullName: true },
    });
    const landlordName = names.find((n) => n.id === agreement.landlordId)?.fullName ?? '';
    const renterName = names.find((n) => n.id === agreement.renterId)?.fullName ?? '';

    const nextVersion = agreement.currentVersion + 1;
    const address = [
      app.property.location?.streetAddress,
      app.property.location?.landmark,
      app.property.location?.neighborhood,
      app.property.location?.city,
    ]
      .filter(Boolean)
      .join(', ');
    const termsInput = this.termsOf({ terms });
    const body = renderAgreementHtml({
      reference: agreement.reference,
      version: nextVersion,
      generatedOn: new Date().toISOString().slice(0, 10),
      propertyReference: app.property.reference,
      propertyTitle: app.property.title,
      propertyAddress: address || '—',
      landlordName,
      renterName,
      terms: termsInput,
    });

    await tx.agreementApproval.deleteMany({ where: { agreementId } });
    await tx.agreementSignature.deleteMany({ where: { agreementId } });
    await tx.agreementVersion.create({
      data: {
        agreementId,
        version: nextVersion,
        reason,
        body,
        termsSnapshot: {
          ...termsInput,
          startDate: termsInput.startDate ? termsInput.startDate.toISOString().slice(0, 10) : null,
        } as unknown as Prisma.InputJsonValue,
        createdById: actorId,
      },
    });
    const statusBack =
      agreement.status === 'UNDER_REVIEW' || agreement.status === 'SIGNING' ? 'DRAFTING' : agreement.status;
    await tx.rentalAgreement.update({
      where: { id: agreementId },
      data: { currentVersion: nextVersion, status: statusBack as AgreementStatus },
    });
  }
}

async function readHead(filePath: string, bytes: number): Promise<Buffer> {
  const handle = await fs.open(filePath, 'r');
  try {
    const buf = Buffer.alloc(bytes);
    const { bytesRead } = await handle.read(buf, 0, bytes, 0);
    return buf.subarray(0, bytesRead);
  } finally {
    await handle.close();
  }
}
