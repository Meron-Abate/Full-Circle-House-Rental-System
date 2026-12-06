import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { PaginationQueryDto } from '../../shared/pagination/pagination.js';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const boolQuery = ({ value }: { value: unknown }) =>
  value === 'true' ? true : value === 'false' ? false : value;

export const PROPERTY_TYPES = ['APARTMENT', 'HOUSE', 'VILLA', 'COMPOUND', 'ROOM', 'STUDIO'] as const;
export const FURNISHINGS = ['UNFURNISHED', 'PARTLY_FURNISHED', 'FULLY_FURNISHED'] as const;

/** Decimal ETB with up to two places, e.g. "15000" or "15000.50". Stored as santim. */
const ETB_PATTERN = /^\d{1,9}(\.\d{1,2})?$/;
const ETB_MESSAGE = 'must be an ETB amount with up to two decimals, e.g. 15000 or 15000.50';

export class LocationDto {
  @ApiProperty({ example: 'Addis Ababa' })
  @Transform(trim)
  @IsString()
  @Length(2, 80)
  city!: string;

  @ApiProperty({ example: 'Bole' })
  @Transform(trim)
  @IsString()
  @Length(2, 120)
  neighborhood!: string;

  @ApiPropertyOptional({ example: 'Kebele 13, house 221' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(200)
  streetAddress?: string;

  @ApiPropertyOptional({ example: 'Opposite the Edna Mall' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(200)
  landmark?: string;

  @ApiPropertyOptional({ example: 8.9995 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude?: number;

  @ApiPropertyOptional({ example: 38.7896 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude?: number;
}

export const NEARBY_KINDS = ['SCHOOL', 'HEALTH', 'MARKET', 'TRANSPORT', 'FACILITY'] as const;

export class NearbyPlaceDto {
  @ApiProperty({ enum: NEARBY_KINDS })
  @IsIn(NEARBY_KINDS)
  kind!: (typeof NEARBY_KINDS)[number];

  @ApiProperty({ example: 'Bole International Primary School' })
  @Transform(trim)
  @IsString()
  @Length(2, 120)
  name!: string;

  @ApiPropertyOptional({ example: 800, description: 'Approximate distance in metres' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(50000)
  distanceM?: number;
}

export class CreatePropertyDto {
  @ApiProperty({ example: 'Bright two-bedroom near Bole Road' })
  @Transform(trim)
  @IsString()
  @Length(5, 120)
  title!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(4000)
  description?: string;

  @ApiProperty({ enum: PROPERTY_TYPES })
  @IsIn(PROPERTY_TYPES)
  type!: (typeof PROPERTY_TYPES)[number];

  @ApiProperty({ minimum: 0, maximum: 20 })
  @IsInt()
  @Min(0)
  @Max(20)
  bedrooms!: number;

  @ApiProperty({ minimum: 0, maximum: 20 })
  @IsInt()
  @Min(0)
  @Max(20)
  bathrooms!: number;

  @ApiPropertyOptional({ minimum: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100000)
  sizeSqm?: number;

  @ApiPropertyOptional({ enum: FURNISHINGS, default: 'UNFURNISHED' })
  @IsOptional()
  @IsIn(FURNISHINGS)
  furnishing?: (typeof FURNISHINGS)[number];

  @ApiProperty({ example: '15000', description: 'Monthly rent in ETB' })
  @Matches(ETB_PATTERN, { message: `monthlyRent ${ETB_MESSAGE}` })
  monthlyRent!: string;

  @ApiPropertyOptional({ example: '30000', description: 'Advance payment in ETB (default 0)' })
  @IsOptional()
  @Matches(ETB_PATTERN, { message: `advance ${ETB_MESSAGE}` })
  advance?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(1000)
  additionalChargesNote?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(2000)
  rentalRequirements?: string;

  @ApiPropertyOptional({ description: 'About the area: character, safety, noise, transport' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(2000)
  neighbourhoodNotes?: string;

  @ApiPropertyOptional({ type: [NearbyPlaceDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => NearbyPlaceDto)
  nearbyPlaces?: NearbyPlaceDto[];

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  waterAvailable?: boolean;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  electricityAvailable?: boolean;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  internetAvailable?: boolean;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  parkingAvailable?: boolean;

  @ApiPropertyOptional({ example: '2026-01-15' })
  @IsOptional()
  @IsDateString()
  availableFrom?: string;

  @ApiProperty({ type: LocationDto })
  @ValidateNested()
  @Type(() => LocationDto)
  location!: LocationDto;

  @ApiPropertyOptional({ type: [String], example: ['parking', 'generator'] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  amenityKeys?: string[];
}

/** Partial update. `version` must match the current version (optimistic locking). */
export class UpdatePropertyDto {
  @ApiProperty({ description: 'Current version, from the last read' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  version!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(5, 120)
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(4000)
  description?: string;

  @ApiPropertyOptional({ enum: PROPERTY_TYPES })
  @IsOptional()
  @IsIn(PROPERTY_TYPES)
  type?: (typeof PROPERTY_TYPES)[number];

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(20)
  bedrooms?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(20)
  bathrooms?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100000)
  sizeSqm?: number;

  @ApiPropertyOptional({ enum: FURNISHINGS })
  @IsOptional()
  @IsIn(FURNISHINGS)
  furnishing?: (typeof FURNISHINGS)[number];

  @ApiPropertyOptional()
  @IsOptional()
  @Matches(ETB_PATTERN, { message: `monthlyRent ${ETB_MESSAGE}` })
  monthlyRent?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Matches(ETB_PATTERN, { message: `advance ${ETB_MESSAGE}` })
  advance?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(1000)
  additionalChargesNote?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(2000)
  rentalRequirements?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(2000)
  neighbourhoodNotes?: string;

  @ApiPropertyOptional({ type: [NearbyPlaceDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => NearbyPlaceDto)
  nearbyPlaces?: NearbyPlaceDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  waterAvailable?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  electricityAvailable?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  internetAvailable?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  parkingAvailable?: boolean;

  @ApiPropertyOptional({ type: LocationDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => LocationDto)
  location?: LocationDto;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  amenityKeys?: string[];
}

export class AvailabilityDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  version!: number;

  @ApiProperty()
  @IsBoolean()
  isAvailable!: boolean;

  @ApiPropertyOptional({ nullable: true, example: '2026-02-01' })
  @IsOptional()
  @IsDateString()
  availableFrom?: string | null;
}

export class VersionDto {
  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  version!: number;
}

export class ReviewNotesDto extends VersionDto {
  @ApiProperty({ minLength: 10, maxLength: 2000 })
  @Transform(trim)
  @IsString()
  @MinLength(10)
  @MaxLength(2000)
  notes!: string;
}

export class ApproveDto extends VersionDto {
  @ApiProperty({
    description: 'Every checklist item must be true to approve',
    example: {
      ownershipDocumentsChecked: true,
      siteVisitCompleted: true,
      photosMatchProperty: true,
      priceChecked: true,
      utilitiesConfirmed: true,
    },
  })
  @IsOptional()
  checklist?: Record<string, boolean>;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(2000)
  notes?: string;
}

export class SuspendDto extends VersionDto {
  @ApiProperty({ minLength: 5, maxLength: 500 })
  @Transform(trim)
  @IsString()
  @Length(5, 500)
  reason!: string;
}

export class PublicListQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(80) city?: string;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(120) neighborhood?: string;
  @ApiPropertyOptional({ enum: PROPERTY_TYPES }) @IsOptional() @IsIn(PROPERTY_TYPES) type?: string;
  @ApiPropertyOptional({ description: 'ETB' })
  @IsOptional()
  @Matches(ETB_PATTERN, { message: `minRent ${ETB_MESSAGE}` })
  minRent?: string;
  @ApiPropertyOptional({ description: 'ETB' })
  @IsOptional()
  @Matches(ETB_PATTERN, { message: `maxRent ${ETB_MESSAGE}` })
  maxRent?: string;
  @ApiPropertyOptional({ description: 'Minimum bedrooms' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(20)
  bedrooms?: number;
  @ApiPropertyOptional({ description: 'Minimum bathrooms' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(20)
  bathrooms?: number;
  @ApiPropertyOptional({ enum: FURNISHINGS }) @IsOptional() @IsIn(FURNISHINGS) furnishing?: string;
  @ApiPropertyOptional() @IsOptional() @Transform(boolQuery) @IsBoolean() waterAvailable?: boolean;
  @ApiPropertyOptional() @IsOptional() @Transform(boolQuery) @IsBoolean() electricityAvailable?: boolean;
  @ApiPropertyOptional() @IsOptional() @Transform(boolQuery) @IsBoolean() internetAvailable?: boolean;
  @ApiPropertyOptional() @IsOptional() @Transform(boolQuery) @IsBoolean() parkingAvailable?: boolean;
  @ApiPropertyOptional({ description: 'Comma-separated amenity keys; all must be present' })
  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string'
      ? value
          .split(',')
          .map((v) => v.trim())
          .filter(Boolean)
      : value,
  )
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  amenities?: string[];
  @ApiPropertyOptional({ description: 'Only listings currently available' })
  @IsOptional()
  @Transform(boolQuery)
  @IsBoolean()
  availableOnly?: boolean;
  @ApiPropertyOptional({ enum: ['price_asc', 'price_desc', 'newest', 'relevance'], default: 'relevance' })
  @IsOptional()
  @IsIn(['price_asc', 'price_desc', 'newest', 'relevance'])
  sort?: 'price_asc' | 'price_desc' | 'newest' | 'relevance';
}

export class OwnListQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsIn(['DRAFT', 'SUBMITTED', 'IN_VERIFICATION', 'CHANGES_REQUESTED', 'APPROVED', 'REJECTED', 'SUSPENDED'])
  status?: string;
}

export class QueueQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    enum: ['SUBMITTED', 'IN_VERIFICATION', 'CHANGES_REQUESTED', 'APPROVED', 'REJECTED', 'SUSPENDED'],
  })
  @IsOptional()
  @IsIn(['SUBMITTED', 'IN_VERIFICATION', 'CHANGES_REQUESTED', 'APPROVED', 'REJECTED', 'SUSPENDED'])
  status?: string;
}
