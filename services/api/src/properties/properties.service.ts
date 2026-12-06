import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, PropertyStatus as PrismaPropertyStatus, VerificationAction } from '@prisma/client';
import type { AuthenticatedUser } from '../common/types/authenticated-user.js';
import { PERMISSIONS } from '../common/access-control.js';
import { AuditService } from '../shared/audit/audit.service.js';
import { PrismaService } from '../shared/prisma/prisma.service.js';
import { paginated, paginationArgs, Paginated } from '../shared/pagination/pagination.js';
import { formatMinorAsEtb, parseEtbToMinor } from './money.js';
import {
  isPubliclyVisible,
  landlordCanEditDirectly,
  missingChecklistItems,
  missingForSubmit,
  nextStatus,
  priceChanged,
  TransitionAction,
  VERIFICATION_CHECKLIST,
} from './property.rules.js';
import type {
  ApproveDto,
  AvailabilityDto,
  CreatePropertyDto,
  OwnListQueryDto,
  PublicListQueryDto,
  QueueQueryDto,
  ReviewNotesDto,
  SuspendDto,
  UpdatePropertyDto,
  VersionDto,
} from './dto/property.dto.js';

const PUBLIC_REFERENCE = /^PR-\d{6,}$/;
const ACTION_LABEL: Record<TransitionAction, string> = {
  SUBMIT: 'submit',
  START_REVIEW: 'start review of',
  APPROVE: 'approve',
  REQUEST_CHANGES: 'request changes on',
  REJECT: 'reject',
  SUSPEND: 'suspend',
  RESTORE: 'restore',
  LANDLORD_EDIT_LIVE: 'edit',
};
const ACTION_TO_VERIFICATION: Record<TransitionAction, VerificationAction> = {
  SUBMIT: 'SUBMITTED',
  START_REVIEW: 'REVIEW_STARTED',
  APPROVE: 'APPROVED',
  REQUEST_CHANGES: 'CHANGES_REQUESTED',
  REJECT: 'REJECTED',
  SUSPEND: 'SUSPENDED',
  RESTORE: 'RESTORED',
  LANDLORD_EDIT_LIVE: 'SUBMITTED',
};

/** Includes needed to build any property view. */
export const PROPERTY_INCLUDE = {
  location: true,
  amenities: { include: { amenity: { select: { key: true, name: true, category: true } } } },
  media: { orderBy: [{ sortOrder: 'asc' as const }, { createdAt: 'asc' as const }] },
} satisfies Prisma.PropertyInclude;

export type PropertyRecord = Prisma.PropertyGetPayload<{ include: typeof PROPERTY_INCLUDE }>;

export type Viewer = AuthenticatedUser | null;

export interface NearbyPlaceView {
  kind: string;
  name: string;
  distanceM?: number | null;
}

/** Stores nearby places as plain JSON, dropping any undefined distance. */
function nearbyJson(
  list: { kind: string; name: string; distanceM?: number }[] | undefined,
): Prisma.InputJsonValue | undefined {
  if (!list) return undefined;
  return list.map((p) => ({ kind: p.kind, name: p.name, distanceM: p.distanceM ?? null }));
}

export interface PropertyView {
  id: string;
  reference: string;
  title: string;
  description: string | null;
  type: string;
  status: string;
  bedrooms: number;
  bathrooms: number;
  sizeSqm: number | null;
  furnishing: string;
  monthlyRent: string;
  advance: string;
  additionalChargesNote: string | null;
  rentalRequirements: string | null;
  neighbourhoodNotes: string | null;
  nearbyPlaces: NearbyPlaceView[];
  utilities: { water: boolean; electricity: boolean; internet: boolean; parking: boolean };
  isAvailable: boolean;
  availableFrom: string | null;
  lastVerifiedAt: Date | null;
  publishedAt: Date | null;
  version: number;
  location: {
    city: string;
    neighborhood: string;
    streetAddress: string | null;
    landmark: string | null;
    latitude: number | null;
    longitude: number | null;
  } | null;
  amenities: { key: string; name: string; category: string }[];
  media: { id: string; kind: string; mimeType: string; sizeBytes: number; isCover: boolean; url: string }[];
  // Owner and staff only:
  landlordId?: string;
  statusReason?: string | null;
  createdAt?: Date;
  updatedAt?: Date;
}

@Injectable()
export class PropertiesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  // ------------------------------------------------------------------ authorisation

  private isOwner(user: AuthenticatedUser, p: { landlordId: string }): boolean {
    return p.landlordId === user.id && user.permissions.includes(PERMISSIONS.PROPERTY_OWN);
  }

  private canModerate(user: AuthenticatedUser): boolean {
    return user.permissions.includes(PERMISSIONS.PROPERTY_MODERATE);
  }

  private canReview(user: AuthenticatedUser): boolean {
    return user.permissions.includes(PERMISSIONS.PROPERTY_REVIEW);
  }

  /** Owners and moderators may change a listing. Everyone else gets 404, so existence is not revealed. */
  assertCanManage(user: AuthenticatedUser, p: { landlordId: string }): void {
    if (!this.isOwner(user, p) && !this.canModerate(user)) {
      throw new NotFoundException('Property not found');
    }
  }

  /** Owners and reviewers may see unapproved listings. */
  private canSeeNonPublic(viewer: Viewer, p: { landlordId: string }): boolean {
    if (!viewer) return false;
    return this.isOwner(viewer, p) || this.canReview(viewer) || this.canModerate(viewer);
  }

  // ------------------------------------------------------------------ views

  toView(p: PropertyRecord, viewer: Viewer): PropertyView {
    const privileged =
      viewer !== null && (p.landlordId === viewer.id || this.canReview(viewer) || this.canModerate(viewer));
    const view: PropertyView = {
      id: p.id,
      reference: p.reference,
      title: p.title,
      description: p.description,
      type: p.type,
      status: p.status,
      bedrooms: p.bedrooms,
      bathrooms: p.bathrooms,
      sizeSqm: p.sizeSqm,
      furnishing: p.furnishing,
      monthlyRent: formatMinorAsEtb(p.monthlyRentMinor),
      advance: formatMinorAsEtb(p.advanceMinor),
      additionalChargesNote: p.additionalChargesNote,
      rentalRequirements: p.rentalRequirements,
      neighbourhoodNotes: p.neighbourhoodNotes,
      nearbyPlaces: (p.nearbyPlaces as NearbyPlaceView[] | null) ?? [],
      utilities: {
        water: p.waterAvailable,
        electricity: p.electricityAvailable,
        internet: p.internetAvailable,
        parking: p.parkingAvailable,
      },
      isAvailable: p.isAvailable,
      availableFrom: p.availableFrom ? p.availableFrom.toISOString().slice(0, 10) : null,
      lastVerifiedAt: p.lastVerifiedAt,
      publishedAt: p.publishedAt,
      version: p.version,
      location: p.location
        ? {
            city: p.location.city,
            neighborhood: p.location.neighborhood,
            streetAddress: privileged ? p.location.streetAddress : null,
            landmark: p.location.landmark,
            latitude: p.location.latitude,
            longitude: p.location.longitude,
          }
        : null,
      amenities: p.amenities.map((a) => ({
        key: a.amenity.key,
        name: a.amenity.name,
        category: a.amenity.category,
      })),
      media: p.media.map((m) => ({
        id: m.id,
        kind: m.kind,
        mimeType: m.mimeType,
        sizeBytes: m.sizeBytes,
        isCover: m.isCover,
        url: `/api/v1/properties/${p.id}/media/${m.id}`,
      })),
    };
    if (privileged) {
      view.landlordId = p.landlordId;
      view.statusReason = p.statusReason;
      view.createdAt = p.createdAt;
      view.updatedAt = p.updatedAt;
    }
    return view;
  }

  // ------------------------------------------------------------------ reads

  async getForViewer(viewer: Viewer, idOrRef: string): Promise<PropertyView> {
    const where: Prisma.PropertyWhereInput = PUBLIC_REFERENCE.test(idOrRef)
      ? { reference: idOrRef }
      : { id: idOrRef };
    if (!PUBLIC_REFERENCE.test(idOrRef) && !/^[0-9a-f-]{36}$/i.test(idOrRef)) {
      throw new NotFoundException('Property not found');
    }
    const p = await this.prisma.property.findFirst({ where, include: PROPERTY_INCLUDE });
    if (!p) throw new NotFoundException('Property not found');
    if (!isPubliclyVisible(p.status) && !this.canSeeNonPublic(viewer, p)) {
      throw new NotFoundException('Property not found');
    }
    return this.toView(p, viewer);
  }

  async listPublic(q: PublicListQueryDto): Promise<Paginated<PropertyView>> {
    const and: Prisma.PropertyWhereInput[] = [{ status: 'APPROVED' }];
    if (q.city) and.push({ location: { is: { city: { equals: q.city, mode: 'insensitive' } } } });
    if (q.neighborhood)
      and.push({ location: { is: { neighborhood: { equals: q.neighborhood, mode: 'insensitive' } } } });
    if (q.type) and.push({ type: q.type as Prisma.EnumPropertyTypeFilter['equals'] });
    if (q.minRent) and.push({ monthlyRentMinor: { gte: parseEtbToMinor(q.minRent) } });
    if (q.maxRent) and.push({ monthlyRentMinor: { lte: parseEtbToMinor(q.maxRent) } });
    if (q.bedrooms !== undefined) and.push({ bedrooms: { gte: q.bedrooms } });
    if (q.bathrooms !== undefined) and.push({ bathrooms: { gte: q.bathrooms } });
    if (q.furnishing) and.push({ furnishing: q.furnishing as Prisma.EnumFurnishingFilter['equals'] });
    if (q.waterAvailable !== undefined) and.push({ waterAvailable: q.waterAvailable });
    if (q.electricityAvailable !== undefined) and.push({ electricityAvailable: q.electricityAvailable });
    if (q.internetAvailable !== undefined) and.push({ internetAvailable: q.internetAvailable });
    if (q.parkingAvailable !== undefined) and.push({ parkingAvailable: q.parkingAvailable });
    if (q.availableOnly) and.push({ isAvailable: true });
    for (const key of q.amenities ?? []) {
      and.push({ amenities: { some: { amenity: { key } } } });
    }

    const orderBy: Prisma.PropertyOrderByWithRelationInput[] =
      q.sort === 'price_asc'
        ? [{ monthlyRentMinor: 'asc' }, { id: 'asc' }]
        : q.sort === 'price_desc'
          ? [{ monthlyRentMinor: 'desc' }, { id: 'asc' }]
          : q.sort === 'newest'
            ? [{ publishedAt: 'desc' }, { id: 'asc' }]
            : // "relevance" without free-text search: recently verified listings first.
              [{ lastVerifiedAt: 'desc' }, { publishedAt: 'desc' }, { id: 'asc' }];

    const where: Prisma.PropertyWhereInput = { AND: and };
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.property.count({ where }),
      this.prisma.property.findMany({ where, orderBy, ...paginationArgs(q), include: PROPERTY_INCLUDE }),
    ]);
    return paginated(
      rows.map((r) => this.toView(r, null)),
      total,
      q,
    );
  }

  async listOwn(user: AuthenticatedUser, q: OwnListQueryDto): Promise<Paginated<PropertyView>> {
    const where: Prisma.PropertyWhereInput = {
      landlordId: user.id,
      ...(q.status ? { status: q.status as PrismaPropertyStatus } : {}),
    };
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.property.count({ where }),
      this.prisma.property.findMany({
        where,
        ...paginationArgs(q),
        orderBy: { updatedAt: 'desc' },
        include: PROPERTY_INCLUDE,
      }),
    ]);
    return paginated(
      rows.map((r) => this.toView(r, user)),
      total,
      q,
    );
  }

  async staffQueue(user: AuthenticatedUser, q: QueueQueryDto): Promise<Paginated<PropertyView>> {
    if (!this.canReview(user))
      throw new ForbiddenException('You do not have permission to perform this action');
    const where: Prisma.PropertyWhereInput = q.status
      ? { status: q.status as PrismaPropertyStatus }
      : { status: { not: 'DRAFT' } };
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.property.count({ where }),
      this.prisma.property.findMany({
        where,
        ...paginationArgs(q),
        orderBy: { updatedAt: 'asc' },
        include: PROPERTY_INCLUDE,
      }),
    ]);
    return paginated(
      rows.map((r) => this.toView(r, user)),
      total,
      q,
    );
  }

  async history(user: AuthenticatedUser, id: string) {
    const p = await this.loadOrFail(id);
    if (!this.isOwner(user, p) && !this.canReview(user) && !this.canModerate(user)) {
      throw new NotFoundException('Property not found');
    }
    return this.prisma.propertyVerification.findMany({
      where: { propertyId: id },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        action: true,
        fromStatus: true,
        toStatus: true,
        notes: true,
        checklist: true,
        createdAt: true,
        actorId: true,
      },
    });
  }

  // ------------------------------------------------------------------ create / edit

  async create(user: AuthenticatedUser, dto: CreatePropertyDto, ip?: string): Promise<PropertyView> {
    const rent = parseEtbToMinor(dto.monthlyRent);
    const advance = parseEtbToMinor(dto.advance ?? '0');

    const created = await this.prisma.$transaction(async (tx) => {
      const [{ nextval }] = await tx.$queryRaw<
        { nextval: bigint }[]
      >`SELECT nextval('property_reference_seq') AS nextval`;
      const reference = `PR-${String(nextval).padStart(6, '0')}`;

      const property = await tx.property.create({
        data: {
          reference,
          landlordId: user.id,
          title: dto.title,
          description: dto.description ?? null,
          type: dto.type,
          status: 'DRAFT',
          bedrooms: dto.bedrooms,
          bathrooms: dto.bathrooms,
          sizeSqm: dto.sizeSqm ?? null,
          furnishing: dto.furnishing ?? 'UNFURNISHED',
          monthlyRentMinor: rent,
          advanceMinor: advance,
          additionalChargesNote: dto.additionalChargesNote ?? null,
          rentalRequirements: dto.rentalRequirements ?? null,
          neighbourhoodNotes: dto.neighbourhoodNotes ?? null,
          nearbyPlaces: nearbyJson(dto.nearbyPlaces) ?? [],
          waterAvailable: dto.waterAvailable ?? false,
          electricityAvailable: dto.electricityAvailable ?? false,
          internetAvailable: dto.internetAvailable ?? false,
          parkingAvailable: dto.parkingAvailable ?? false,
          availableFrom: dto.availableFrom ? new Date(dto.availableFrom) : null,
          location: {
            create: {
              city: dto.location.city,
              neighborhood: dto.location.neighborhood,
              streetAddress: dto.location.streetAddress ?? null,
              landmark: dto.location.landmark ?? null,
              latitude: dto.location.latitude ?? null,
              longitude: dto.location.longitude ?? null,
            },
          },
          priceHistory: {
            create: { monthlyRentMinor: rent, advanceMinor: advance, changedById: user.id },
          },
        },
      });

      await this.setAmenities(tx, property.id, dto.amenityKeys ?? []);
      return property;
    });

    await this.audit.record({
      actorId: user.id,
      action: 'PROPERTY_CREATED',
      entityType: 'Property',
      entityId: created.id,
      metadata: { reference: created.reference },
      ipAddress: ip,
    });
    return this.getForViewer(user, created.id);
  }

  async update(
    user: AuthenticatedUser,
    id: string,
    dto: UpdatePropertyDto,
    ip?: string,
  ): Promise<PropertyView> {
    const current = await this.loadOrFail(id);
    this.assertCanManage(user, current);

    const owner = this.isOwner(user, current);
    if (owner && !landlordCanEditDirectly(current.status) && current.status !== 'APPROVED') {
      throw new ConflictException(
        `This listing is ${current.status.toLowerCase().replace('_', ' ')}. Edits are not possible right now.`,
      );
    }
    // A live listing edited by its owner goes back to review and is hidden until approved again.
    const backToReview = owner && current.status === 'APPROVED';

    const rentMinor =
      dto.monthlyRent !== undefined ? parseEtbToMinor(dto.monthlyRent) : current.monthlyRentMinor;
    const advanceMinor = dto.advance !== undefined ? parseEtbToMinor(dto.advance) : current.advanceMinor;
    const priceMoved = priceChanged(
      { monthlyRentMinor: current.monthlyRentMinor, advanceMinor: current.advanceMinor },
      { monthlyRentMinor: rentMinor, advanceMinor },
    );

    await this.prisma.$transaction(async (tx) => {
      const data: Prisma.PropertyUpdateManyMutationInput = {
        ...(dto.title !== undefined ? { title: dto.title } : {}),
        ...(dto.description !== undefined ? { description: dto.description } : {}),
        ...(dto.type !== undefined ? { type: dto.type } : {}),
        ...(dto.bedrooms !== undefined ? { bedrooms: dto.bedrooms } : {}),
        ...(dto.bathrooms !== undefined ? { bathrooms: dto.bathrooms } : {}),
        ...(dto.sizeSqm !== undefined ? { sizeSqm: dto.sizeSqm } : {}),
        ...(dto.furnishing !== undefined ? { furnishing: dto.furnishing } : {}),
        monthlyRentMinor: rentMinor,
        advanceMinor,
        ...(dto.additionalChargesNote !== undefined
          ? { additionalChargesNote: dto.additionalChargesNote }
          : {}),
        ...(dto.rentalRequirements !== undefined ? { rentalRequirements: dto.rentalRequirements } : {}),
        ...(dto.neighbourhoodNotes !== undefined ? { neighbourhoodNotes: dto.neighbourhoodNotes } : {}),
        ...(dto.nearbyPlaces !== undefined ? { nearbyPlaces: nearbyJson(dto.nearbyPlaces) ?? [] } : {}),
        ...(dto.waterAvailable !== undefined ? { waterAvailable: dto.waterAvailable } : {}),
        ...(dto.electricityAvailable !== undefined ? { electricityAvailable: dto.electricityAvailable } : {}),
        ...(dto.internetAvailable !== undefined ? { internetAvailable: dto.internetAvailable } : {}),
        ...(dto.parkingAvailable !== undefined ? { parkingAvailable: dto.parkingAvailable } : {}),
        ...(backToReview ? { status: 'SUBMITTED', statusReason: null } : {}),
        version: { increment: 1 },
      };

      const updated = await tx.property.updateMany({
        where: { id, version: dto.version, status: current.status },
        data,
      });
      if (updated.count === 0) {
        throw new ConflictException('This listing was changed by someone else. Reload it and try again.');
      }

      if (dto.location) {
        await tx.propertyLocation.upsert({
          where: { propertyId: id },
          create: { propertyId: id, ...this.locationData(dto.location) },
          update: this.locationData(dto.location),
        });
      }
      if (dto.amenityKeys) {
        await this.setAmenities(tx, id, dto.amenityKeys);
      }
      if (priceMoved) {
        await tx.propertyPriceHistory.create({
          data: { propertyId: id, monthlyRentMinor: rentMinor, advanceMinor, changedById: user.id },
        });
      }
      if (backToReview) {
        await tx.propertyVerification.create({
          data: {
            propertyId: id,
            action: 'SUBMITTED',
            fromStatus: 'APPROVED',
            toStatus: 'SUBMITTED',
            actorId: user.id,
            notes: 'Edited while live. Hidden until approved again.',
          },
        });
      }
    });

    await this.audit.record({
      actorId: user.id,
      action: 'PROPERTY_UPDATED',
      entityType: 'Property',
      entityId: id,
      metadata: {
        fields: Object.keys(dto).filter((k) => k !== 'version'),
        priceChanged: priceMoved,
        backToReview,
      },
      ipAddress: ip,
    });
    return this.getForViewer(user, id);
  }

  async setAvailability(
    user: AuthenticatedUser,
    id: string,
    dto: AvailabilityDto,
    ip?: string,
  ): Promise<PropertyView> {
    const current = await this.loadOrFail(id);
    this.assertCanManage(user, current);

    const updated = await this.prisma.property.updateMany({
      where: { id, version: dto.version },
      data: {
        isAvailable: dto.isAvailable,
        availableFrom: dto.availableFrom ? new Date(dto.availableFrom) : null,
        version: { increment: 1 },
      },
    });
    if (updated.count === 0) {
      throw new ConflictException('This listing was changed by someone else. Reload it and try again.');
    }
    await this.audit.record({
      actorId: user.id,
      action: 'PROPERTY_AVAILABILITY_CHANGED',
      entityType: 'Property',
      entityId: id,
      metadata: { isAvailable: dto.isAvailable },
      ipAddress: ip,
    });
    return this.getForViewer(user, id);
  }

  // ------------------------------------------------------------------ workflow

  async submit(user: AuthenticatedUser, id: string, dto: VersionDto, ip?: string): Promise<PropertyView> {
    const p = await this.prisma.property.findUnique({
      where: { id },
      include: { location: true, media: { select: { id: true, kind: true } } },
    });
    if (!p) throw new NotFoundException('Property not found');
    if (!this.isOwner(user, p)) throw new NotFoundException('Property not found');

    const missing = missingForSubmit({
      hasTitle: p.title.trim().length > 0,
      hasDescription: (p.description ?? '').trim().length > 0,
      hasRent: p.monthlyRentMinor > 0,
      hasLocation: p.location !== null,
      hasCoordinates: p.location?.latitude != null && p.location?.longitude != null,
      imageCount: p.media.filter((m) => m.kind === 'IMAGE').length,
    });
    if (missing.length > 0) {
      throw new BadRequestException({ message: 'The listing is not ready for review', missing });
    }

    await this.transition(id, 'SUBMIT', user, dto.version, () => ({}), { notes: null });
    await this.auditAction(user, 'SUBMIT', id, ip);
    return this.getForViewer(user, id);
  }

  async startReview(
    user: AuthenticatedUser,
    id: string,
    dto: VersionDto,
    ip?: string,
  ): Promise<PropertyView> {
    this.requireReview(user);
    await this.transition(id, 'START_REVIEW', user, dto.version, () => ({}), {});
    await this.auditAction(user, 'START_REVIEW', id, ip);
    return this.getForViewer(user, id);
  }

  async approve(user: AuthenticatedUser, id: string, dto: ApproveDto, ip?: string): Promise<PropertyView> {
    this.requireReview(user);
    const checklist = Object.fromEntries(VERIFICATION_CHECKLIST.map((k) => [k, dto.checklist?.[k] === true]));
    const missing = missingChecklistItems(checklist);
    if (missing.length > 0) {
      throw new BadRequestException({
        message: 'Every verification check must be completed before approval',
        missing,
      });
    }

    const now = new Date();
    await this.transition(
      id,
      'APPROVE',
      user,
      dto.version,
      (current) => ({
        lastVerifiedAt: now,
        publishedAt: current.publishedAt ?? now,
        statusReason: null,
      }),
      { notes: dto.notes ?? null, checklist },
    );
    await this.auditAction(user, 'APPROVE', id, ip);
    return this.getForViewer(user, id);
  }

  async requestChanges(
    user: AuthenticatedUser,
    id: string,
    dto: ReviewNotesDto,
    ip?: string,
  ): Promise<PropertyView> {
    this.requireReview(user);
    await this.transition(id, 'REQUEST_CHANGES', user, dto.version, () => ({}), { notes: dto.notes });
    await this.auditAction(user, 'REQUEST_CHANGES', id, ip);
    return this.getForViewer(user, id);
  }

  async reject(user: AuthenticatedUser, id: string, dto: ReviewNotesDto, ip?: string): Promise<PropertyView> {
    this.requireReview(user);
    await this.transition(id, 'REJECT', user, dto.version, () => ({ statusReason: dto.notes }), {
      notes: dto.notes,
    });
    await this.auditAction(user, 'REJECT', id, ip);
    return this.getForViewer(user, id);
  }

  async suspend(user: AuthenticatedUser, id: string, dto: SuspendDto, ip?: string): Promise<PropertyView> {
    if (!this.canModerate(user))
      throw new ForbiddenException('You do not have permission to perform this action');
    await this.transition(id, 'SUSPEND', user, dto.version, () => ({ statusReason: dto.reason }), {
      notes: dto.reason,
    });
    await this.auditAction(user, 'SUSPEND', id, ip);
    return this.getForViewer(user, id);
  }

  async restore(user: AuthenticatedUser, id: string, dto: SuspendDto, ip?: string): Promise<PropertyView> {
    if (!this.canModerate(user))
      throw new ForbiddenException('You do not have permission to perform this action');
    await this.transition(id, 'RESTORE', user, dto.version, () => ({ statusReason: null }), {
      notes: dto.reason,
    });
    await this.auditAction(user, 'RESTORE', id, ip);
    return this.getForViewer(user, id);
  }

  // ------------------------------------------------------------------ internals

  private requireReview(user: AuthenticatedUser): void {
    if (!this.canReview(user))
      throw new ForbiddenException('You do not have permission to perform this action');
  }

  private async auditAction(
    user: AuthenticatedUser,
    action: TransitionAction,
    id: string,
    ip?: string,
  ): Promise<void> {
    await this.audit.record({
      actorId: user.id,
      action: `PROPERTY_${action}`,
      entityType: 'Property',
      entityId: id,
      ipAddress: ip,
    });
  }

  /**
   * Applies one lifecycle transition atomically: status change, version bump and
   * verification-log entry commit together, or not at all.
   */
  private async transition(
    id: string,
    action: TransitionAction,
    actor: AuthenticatedUser,
    expectedVersion: number,
    changes: (current: { publishedAt: Date | null }) => Prisma.PropertyUpdateManyMutationInput,
    log: { notes?: string | null; checklist?: Record<string, boolean> },
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const current = await tx.property.findUnique({
        where: { id },
        select: { status: true, version: true, publishedAt: true },
      });
      if (!current) throw new NotFoundException('Property not found');
      if (current.version !== expectedVersion) {
        throw new ConflictException('This listing was changed by someone else. Reload it and try again.');
      }

      const to = nextStatus(action, current.status);
      if (!to) {
        throw new ConflictException(
          `Cannot ${ACTION_LABEL[action]} a listing that is ${current.status.toLowerCase().replace('_', ' ')}`,
        );
      }

      const updated = await tx.property.updateMany({
        where: { id, version: expectedVersion, status: current.status },
        data: { ...changes({ publishedAt: current.publishedAt }), status: to, version: { increment: 1 } },
      });
      if (updated.count === 0) {
        throw new ConflictException('This listing was changed by someone else. Reload it and try again.');
      }

      await tx.propertyVerification.create({
        data: {
          propertyId: id,
          action: ACTION_TO_VERIFICATION[action],
          fromStatus: current.status,
          toStatus: to,
          actorId: actor.id,
          notes: log.notes ?? null,
          checklist: log.checklist ?? undefined,
        },
      });
    });
  }

  private async setAmenities(
    tx: Prisma.TransactionClient,
    propertyId: string,
    keys: string[],
  ): Promise<void> {
    const unique = [...new Set(keys)];
    const found = await tx.amenity.findMany({
      where: { key: { in: unique } },
      select: { id: true, key: true },
    });
    if (found.length !== unique.length) {
      const unknown = unique.filter((k) => !found.some((f) => f.key === k));
      throw new BadRequestException(`Unknown amenity: ${unknown.join(', ')}`);
    }
    await tx.propertyAmenity.deleteMany({ where: { propertyId } });
    await tx.propertyAmenity.createMany({
      data: found.map((f) => ({ propertyId, amenityId: f.id })),
    });
  }

  private locationData(l: {
    city: string;
    neighborhood: string;
    streetAddress?: string;
    landmark?: string;
    latitude?: number;
    longitude?: number;
  }) {
    return {
      city: l.city,
      neighborhood: l.neighborhood,
      streetAddress: l.streetAddress ?? null,
      landmark: l.landmark ?? null,
      latitude: l.latitude ?? null,
      longitude: l.longitude ?? null,
    };
  }

  async loadOrFail(id: string) {
    if (!/^[0-9a-f-]{36}$/i.test(id)) throw new NotFoundException('Property not found');
    const p = await this.prisma.property.findUnique({ where: { id } });
    if (!p) throw new NotFoundException('Property not found');
    return p;
  }
}
