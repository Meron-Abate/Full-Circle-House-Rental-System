import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  PayloadTooLargeException,
} from '@nestjs/common';
import { Prisma, RenterDocument, RenterPreference } from '@prisma/client';
import { createReadStream, promises as fs } from 'node:fs';
import type { Readable } from 'node:stream';
import { PERMISSIONS } from '../common/access-control';
import type { AuthenticatedUser } from '../common/types/authenticated-user';
import { AuditService } from '../shared/audit/audit.service';
import { detectDocument, DOCUMENT_MAX_BYTES } from '../shared/media/file-signature';
import { MediaStorageService } from '../shared/media/media-storage.service';
import { PrismaService } from '../shared/prisma/prisma.service';
import { paginated, paginationArgs, Paginated } from '../shared/pagination/pagination';
import {
  PROPERTY_INCLUDE,
  PropertiesService,
  PropertyView,
  PropertyRecord,
} from '../properties/properties.service';
import { formatMinorAsEtb, parseEtbToMinor } from '../properties/money';
import { RenterPrefs, matchProperty } from './matching.rules';
import { passportCompleteness, PassportCompleteness } from './passport.rules';
import type {
  DocumentDecisionDto,
  DocumentQueueQueryDto,
  RenterPreferencesDto,
  UpdateRenterProfileDto,
} from './dto/renter.dto';

const MAX_DOCUMENTS_PER_RENTER = 10;
const IDENTITY_KINDS = ['IDENTITY_CARD', 'PASSPORT'];

export interface PreferencesView {
  preferredCities: string[];
  preferredNeighborhoods: string[];
  budgetMin: string | null;
  budgetMax: string | null;
  propertyTypes: string[];
  minBedrooms: number | null;
  minBathrooms: number | null;
  furnishingPreference: string | null;
  requiredAmenityKeys: string[];
  needsWater: boolean;
  needsElectricity: boolean;
  needsInternet: boolean;
  needsParking: boolean;
  expectedMoveInDate: string | null;
}

export interface DocumentView {
  id: string;
  kind: string;
  status: string;
  mimeType: string;
  sizeBytes: number;
  decisionNote: string | null;
  createdAt: Date;
  decidedAt: Date | null;
}

/** Converts a stored preference row to the rule input (budgets in santim). */
export function toPrefs(row: RenterPreference | null): RenterPrefs {
  return {
    preferredCities: row?.preferredCities ?? [],
    preferredNeighborhoods: row?.preferredNeighborhoods ?? [],
    budgetMinMinor: row?.budgetMinMinor ?? null,
    budgetMaxMinor: row?.budgetMaxMinor ?? null,
    propertyTypes: row?.propertyTypes ?? [],
    minBedrooms: row?.minBedrooms ?? null,
    minBathrooms: row?.minBathrooms ?? null,
    furnishingPreference: row?.furnishingPreference ?? null,
    requiredAmenityKeys: row?.requiredAmenityKeys ?? [],
    needsWater: row?.needsWater ?? false,
    needsElectricity: row?.needsElectricity ?? false,
    needsInternet: row?.needsInternet ?? false,
    needsParking: row?.needsParking ?? false,
  };
}

export function hasAnyPreference(p: RenterPrefs): boolean {
  return (
    p.preferredCities.length > 0 ||
    p.preferredNeighborhoods.length > 0 ||
    p.budgetMaxMinor !== null ||
    p.propertyTypes.length > 0 ||
    p.minBedrooms !== null ||
    p.requiredAmenityKeys.length > 0
  );
}

export function toPreferencesView(row: RenterPreference | null): PreferencesView {
  return {
    preferredCities: row?.preferredCities ?? [],
    preferredNeighborhoods: row?.preferredNeighborhoods ?? [],
    budgetMin: row?.budgetMinMinor != null ? formatMinorAsEtb(row.budgetMinMinor) : null,
    budgetMax: row?.budgetMaxMinor != null ? formatMinorAsEtb(row.budgetMaxMinor) : null,
    propertyTypes: row?.propertyTypes ?? [],
    minBedrooms: row?.minBedrooms ?? null,
    minBathrooms: row?.minBathrooms ?? null,
    furnishingPreference: row?.furnishingPreference ?? null,
    requiredAmenityKeys: row?.requiredAmenityKeys ?? [],
    needsWater: row?.needsWater ?? false,
    needsElectricity: row?.needsElectricity ?? false,
    needsInternet: row?.needsInternet ?? false,
    needsParking: row?.needsParking ?? false,
    expectedMoveInDate: row?.expectedMoveInDate ? row.expectedMoveInDate.toISOString().slice(0, 10) : null,
  };
}

export function toDocumentView(d: RenterDocument): DocumentView {
  return {
    id: d.id,
    kind: d.kind,
    status: d.status,
    mimeType: d.mimeType,
    sizeBytes: d.sizeBytes,
    decisionNote: d.decisionNote,
    createdAt: d.createdAt,
    decidedAt: d.decidedAt,
  };
}

@Injectable()
export class PassportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly storage: MediaStorageService,
    private readonly properties: PropertiesService,
  ) {}

  // ------------------------------------------------------------------ profile and preferences

  async getProfile(userId: string) {
    return this.prisma.renterProfile.upsert({
      where: { userId },
      create: { userId },
      update: {},
    });
  }

  async updateProfile(userId: string, dto: UpdateRenterProfileDto) {
    return this.prisma.renterProfile.upsert({
      where: { userId },
      create: { userId, householdSize: dto.householdSize ?? null },
      update: { householdSize: dto.householdSize ?? null },
    });
  }

  async getPreferences(userId: string): Promise<PreferencesView> {
    return toPreferencesView(await this.prisma.renterPreference.findUnique({ where: { userId } }));
  }

  /** Replaces the whole preference set. Fields left out are cleared, so the form always shows the truth. */
  async putPreferences(
    user: AuthenticatedUser,
    dto: RenterPreferencesDto,
    ip?: string,
  ): Promise<PreferencesView> {
    const amenityKeys = [...new Set(dto.requiredAmenityKeys ?? [])];
    if (amenityKeys.length > 0) {
      const found = await this.prisma.amenity.findMany({
        where: { key: { in: amenityKeys } },
        select: { key: true },
      });
      const unknown = amenityKeys.filter((k) => !found.some((f) => f.key === k));
      if (unknown.length > 0) throw new BadRequestException(`Unknown amenity: ${unknown.join(', ')}`);
    }

    const budgetMin = dto.budgetMin ? parseEtbToMinor(dto.budgetMin) : null;
    const budgetMax = dto.budgetMax ? parseEtbToMinor(dto.budgetMax) : null;
    if (budgetMin !== null && budgetMax !== null && budgetMin > budgetMax) {
      throw new BadRequestException('The minimum budget is higher than the maximum');
    }

    const data = {
      preferredCities: dto.preferredCities ?? [],
      preferredNeighborhoods: dto.preferredNeighborhoods ?? [],
      budgetMinMinor: budgetMin,
      budgetMaxMinor: budgetMax,
      propertyTypes: dto.propertyTypes ?? [],
      minBedrooms: dto.minBedrooms ?? null,
      minBathrooms: dto.minBathrooms ?? null,
      furnishingPreference: dto.furnishingPreference ?? null,
      requiredAmenityKeys: amenityKeys,
      needsWater: dto.needsWater ?? false,
      needsElectricity: dto.needsElectricity ?? false,
      needsInternet: dto.needsInternet ?? false,
      needsParking: dto.needsParking ?? false,
      expectedMoveInDate: dto.expectedMoveInDate ? new Date(dto.expectedMoveInDate) : null,
    };

    const saved = await this.prisma.renterPreference.upsert({
      where: { userId: user.id },
      create: { userId: user.id, ...data },
      update: data,
    });
    await this.audit.record({
      actorId: user.id,
      action: 'RENTER_PREFERENCES_UPDATED',
      entityType: 'RenterPreference',
      entityId: user.id,
      ipAddress: ip,
    });
    return toPreferencesView(saved);
  }

  // ------------------------------------------------------------------ passport

  async passport(userId: string) {
    const [profile, prefs, documents] = await Promise.all([
      this.getProfile(userId),
      this.prisma.renterPreference.findUnique({ where: { userId } }),
      this.prisma.renterDocument.findMany({ where: { renterId: userId }, orderBy: { createdAt: 'desc' } }),
    ]);

    const completeness: PassportCompleteness = passportCompleteness({
      householdSize: profile.householdSize,
      hasPreferences: hasAnyPreference(toPrefs(prefs)),
      expectedMoveInDate: prefs?.expectedMoveInDate ?? null,
      identityUploaded: documents.some((d) => IDENTITY_KINDS.includes(d.kind) && d.status !== 'REJECTED'),
    });

    return {
      profile: { householdSize: profile.householdSize },
      preferences: toPreferencesView(prefs),
      documents: documents.map(toDocumentView),
      completeness,
    };
  }

  /** Properties that fit the renter's preferences, best match first. Only approved, available homes. */
  async matches(user: AuthenticatedUser, limit: number) {
    const prefs = toPrefs(await this.prisma.renterPreference.findUnique({ where: { userId: user.id } }));
    const candidates = await this.prisma.property.findMany({
      where: { status: 'APPROVED' },
      include: PROPERTY_INCLUDE,
      orderBy: { publishedAt: 'desc' },
      take: 300,
    });

    const scored = candidates
      .map((p) => ({ p, m: matchProperty(prefs, toCandidate(p)) }))
      .filter((x) => x.m.eligible)
      .sort(
        (a, b) =>
          b.m.percent - a.m.percent || (b.p.publishedAt?.getTime() ?? 0) - (a.p.publishedAt?.getTime() ?? 0),
      )
      .slice(0, limit);

    return {
      hasPreferences: hasAnyPreference(prefs),
      items: scored.map(({ p, m }) => ({
        property: this.properties.toView(p as PropertyRecord, user) as PropertyView,
        match: { percent: m.percent, reasons: m.reasons },
      })),
    };
  }

  // ------------------------------------------------------------------ documents

  async uploadDocument(
    user: AuthenticatedUser,
    kind: string,
    file: { path: string; size: number } | undefined,
    ip?: string,
  ): Promise<DocumentView> {
    if (!file) throw new BadRequestException('Attach a file in the "file" field');
    try {
      if (user.status !== 'ACTIVE') {
        throw new ForbiddenException('Confirm your email before uploading documents');
      }
      const head = await readHead(file.path, 16);
      const detected = detectDocument(head);
      if (!detected) {
        throw new BadRequestException('Unsupported file. Upload a PDF, JPEG, PNG or WebP file.');
      }
      if (file.size > DOCUMENT_MAX_BYTES) {
        throw new PayloadTooLargeException('Documents must be 10 MB or smaller');
      }
      const count = await this.prisma.renterDocument.count({ where: { renterId: user.id } });
      if (count >= MAX_DOCUMENTS_PER_RENTER) {
        throw new ConflictException(`You can keep at most ${MAX_DOCUMENTS_PER_RENTER} documents`);
      }

      const key = await this.storage.commitPrivate(file.path, 'renter-documents', user.id, detected.ext);
      try {
        const doc = await this.prisma.renterDocument.create({
          data: {
            renterId: user.id,
            kind: kind as RenterDocument['kind'],
            storageKey: key,
            mimeType: detected.mime,
            sizeBytes: file.size,
          },
        });
        await this.audit.record({
          actorId: user.id,
          action: 'RENTER_DOCUMENT_UPLOADED',
          entityType: 'RenterDocument',
          entityId: doc.id,
          metadata: { kind, sizeBytes: file.size },
          ipAddress: ip,
        });
        return toDocumentView(doc);
      } catch (err) {
        await this.storage.remove(key).catch(() => undefined);
        throw err;
      }
    } finally {
      await this.storage.discard(file.path);
    }
  }

  async listDocuments(userId: string): Promise<DocumentView[]> {
    const rows = await this.prisma.renterDocument.findMany({
      where: { renterId: userId },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map(toDocumentView);
  }

  async deleteDocument(user: AuthenticatedUser, id: string, ip?: string): Promise<void> {
    const doc = await this.prisma.renterDocument.findFirst({ where: { id, renterId: user.id } });
    if (!doc) throw new NotFoundException('Document not found');
    if (doc.status === 'VERIFIED') {
      throw new ConflictException('A verified document cannot be deleted. Contact the team to replace it.');
    }
    await this.prisma.renterDocument.delete({ where: { id } });
    await this.storage.remove(doc.storageKey);
    await this.audit.record({
      actorId: user.id,
      action: 'RENTER_DOCUMENT_DELETED',
      entityType: 'RenterDocument',
      entityId: id,
      ipAddress: ip,
    });
  }

  /** Owner, or a staff member who verifies documents. Everyone else gets 404. */
  async openDocument(
    viewer: AuthenticatedUser,
    id: string,
  ): Promise<{ stream: Readable; mimeType: string; sizeBytes: number; name: string }> {
    const doc = await this.prisma.renterDocument.findUnique({ where: { id } });
    const allowed =
      doc && (doc.renterId === viewer.id || viewer.permissions.includes(PERMISSIONS.DOCUMENT_REVIEW));
    if (!doc || !allowed) throw new NotFoundException('Document not found');
    if (!(await this.storage.exists(doc.storageKey))) throw new NotFoundException('Document not found');
    const ext = doc.storageKey.split('.').pop() ?? 'bin';
    return {
      stream: createReadStream(this.storage.resolveKey(doc.storageKey)),
      mimeType: doc.mimeType,
      sizeBytes: doc.sizeBytes,
      name: `document-${doc.id}.${ext}`,
    };
  }

  // ------------------------------------------------------------------ staff

  async documentQueue(q: DocumentQueueQueryDto): Promise<Paginated<unknown>> {
    const where: Prisma.RenterDocumentWhereInput = q.status
      ? { status: q.status as RenterDocument['status'] }
      : {};
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.renterDocument.count({ where }),
      this.prisma.renterDocument.findMany({
        where,
        ...paginationArgs(q),
        orderBy: { createdAt: 'asc' },
        include: { renter: { select: { id: true, fullName: true, email: true } } },
      }),
    ]);
    return paginated(
      rows.map((d) => ({ ...toDocumentView(d), renter: d.renter })),
      total,
      q,
    );
  }

  async decideDocument(staff: AuthenticatedUser, id: string, dto: DocumentDecisionDto, ip?: string) {
    if (dto.decision === 'REJECT' && (dto.note ?? '').trim().length < 5) {
      throw new BadRequestException(
        'Give the renter a reason (at least 5 characters) when rejecting a document',
      );
    }
    const status = dto.decision === 'VERIFY' ? 'VERIFIED' : 'REJECTED';
    const updated = await this.prisma.renterDocument.updateMany({
      where: { id, status: 'UPLOADED' },
      data: {
        status,
        decisionNote: dto.note?.trim() || null,
        decidedAt: new Date(),
        decidedById: staff.id,
      },
    });
    if (updated.count === 0) {
      const exists = await this.prisma.renterDocument.findUnique({ where: { id }, select: { id: true } });
      if (!exists) throw new NotFoundException('Document not found');
      throw new ConflictException('This document has already been decided');
    }
    await this.audit.record({
      actorId: staff.id,
      action: `RENTER_DOCUMENT_${status}`,
      entityType: 'RenterDocument',
      entityId: id,
      ipAddress: ip,
    });
    return toDocumentView(await this.prisma.renterDocument.findUniqueOrThrow({ where: { id } }));
  }
}

function toCandidate(p: PropertyRecord) {
  return {
    city: p.location?.city ?? '',
    neighborhood: p.location?.neighborhood ?? '',
    type: p.type,
    bedrooms: p.bedrooms,
    bathrooms: p.bathrooms,
    furnishing: p.furnishing,
    monthlyRentMinor: p.monthlyRentMinor,
    amenityKeys: p.amenities.map((a) => a.amenity.key),
    utilities: {
      water: p.waterAvailable,
      electricity: p.electricityAvailable,
      internet: p.internetAvailable,
      parking: p.parkingAvailable,
    },
    isAvailable: p.isAvailable,
  };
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
