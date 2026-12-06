import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { PaginationQueryDto } from '../../shared/pagination/pagination.js';
import { FURNISHINGS, PROPERTY_TYPES } from '../../properties/dto/property.dto.js';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const ETB_PATTERN = /^\d{1,9}(\.\d{1,2})?$/;

export class UpdateRenterProfileDto {
  @ApiPropertyOptional({ minimum: 1, maximum: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(20)
  householdSize?: number;
}

export class RenterPreferencesDto {
  @ApiPropertyOptional({ type: [String], example: ['Addis Ababa'] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @Transform(({ value }) =>
    Array.isArray(value) ? value.map((v) => (typeof v === 'string' ? v.trim() : v)) : value,
  )
  @IsString({ each: true })
  @MaxLength(80, { each: true })
  preferredCities?: string[];

  @ApiPropertyOptional({ type: [String], example: ['Bole', 'Kazanchis'] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @Transform(({ value }) =>
    Array.isArray(value) ? value.map((v) => (typeof v === 'string' ? v.trim() : v)) : value,
  )
  @IsString({ each: true })
  @MaxLength(120, { each: true })
  preferredNeighborhoods?: string[];

  @ApiPropertyOptional({ description: 'Minimum monthly rent in ETB' })
  @IsOptional()
  @Matches(ETB_PATTERN, { message: 'budgetMin must be an ETB amount, e.g. 8000 or 8000.50' })
  budgetMin?: string;

  @ApiPropertyOptional({ description: 'Maximum monthly rent in ETB' })
  @IsOptional()
  @Matches(ETB_PATTERN, { message: 'budgetMax must be an ETB amount, e.g. 15000' })
  budgetMax?: string;

  @ApiPropertyOptional({ enum: PROPERTY_TYPES, isArray: true })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(PROPERTY_TYPES.length)
  @IsIn(PROPERTY_TYPES, { each: true })
  propertyTypes?: (typeof PROPERTY_TYPES)[number][];

  @ApiPropertyOptional({ minimum: 0, maximum: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(20)
  minBedrooms?: number;

  @ApiPropertyOptional({ minimum: 0, maximum: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(20)
  minBathrooms?: number;

  @ApiPropertyOptional({ enum: FURNISHINGS })
  @IsOptional()
  @IsIn(FURNISHINGS)
  furnishingPreference?: (typeof FURNISHINGS)[number];

  @ApiPropertyOptional({ type: [String], description: 'Amenity keys the home must have' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  requiredAmenityKeys?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  needsWater?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  needsElectricity?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  needsInternet?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  needsParking?: boolean;

  @ApiPropertyOptional({ example: '2027-01-15' })
  @IsOptional()
  @IsDateString()
  expectedMoveInDate?: string | null;
}

export class MessageDto {
  @ApiPropertyOptional({ maxLength: 1000 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(1000)
  message?: string;
}

export class InquiryDto {
  @ApiProperty({
    minLength: 10,
    maxLength: 1000,
    example: 'Is the flat still available for a viewing this weekend?',
  })
  @Transform(trim)
  @IsString()
  @MinLength(10)
  @MaxLength(1000)
  message!: string;
}

export class NoteDto {
  @ApiPropertyOptional({ maxLength: 1000 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(1000)
  note?: string;
}

export class DocumentUploadDto {
  @ApiProperty({ enum: ['IDENTITY_CARD', 'PASSPORT', 'EMPLOYMENT_LETTER', 'BANK_STATEMENT', 'OTHER'] })
  @IsIn(['IDENTITY_CARD', 'PASSPORT', 'EMPLOYMENT_LETTER', 'BANK_STATEMENT', 'OTHER'])
  kind!: 'IDENTITY_CARD' | 'PASSPORT' | 'EMPLOYMENT_LETTER' | 'BANK_STATEMENT' | 'OTHER';
}

export class DocumentDecisionDto {
  @ApiProperty({ enum: ['VERIFY', 'REJECT'] })
  @IsIn(['VERIFY', 'REJECT'])
  decision!: 'VERIFY' | 'REJECT';

  @ApiPropertyOptional({ description: 'Required when rejecting' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class StaffInquiryDto {
  @ApiProperty({ enum: ['NEW', 'CONTACTED', 'CLOSED'] })
  @IsIn(['NEW', 'CONTACTED', 'CLOSED'])
  status!: 'NEW' | 'CONTACTED' | 'CLOSED';

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(1000)
  staffNote?: string;
}

export class StaffApplicationDto {
  @ApiProperty({ enum: ['START_REVIEW', 'REQUEST_INFO', 'ACCEPT', 'REJECT'] })
  @IsIn(['START_REVIEW', 'REQUEST_INFO', 'ACCEPT', 'REJECT'])
  action!: 'START_REVIEW' | 'REQUEST_INFO' | 'ACCEPT' | 'REJECT';

  @ApiPropertyOptional({ description: 'Required for REQUEST_INFO and REJECT' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(1000)
  note?: string;
}

export class ApplicationQueueQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    enum: ['SUBMITTED', 'UNDER_REVIEW', 'INFO_REQUESTED', 'ACCEPTED', 'REJECTED', 'WITHDRAWN'],
  })
  @IsOptional()
  @IsIn(['SUBMITTED', 'UNDER_REVIEW', 'INFO_REQUESTED', 'ACCEPTED', 'REJECTED', 'WITHDRAWN'])
  status?: string;
}

export class InquiryQueueQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: ['NEW', 'CONTACTED', 'CLOSED'] })
  @IsOptional()
  @IsIn(['NEW', 'CONTACTED', 'CLOSED'])
  status?: string;
}

export class DocumentQueueQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: ['UPLOADED', 'VERIFIED', 'REJECTED'] })
  @IsOptional()
  @IsIn(['UPLOADED', 'VERIFIED', 'REJECTED'])
  status?: string;
}
