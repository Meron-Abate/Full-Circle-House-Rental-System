import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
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

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const ETB_PATTERN = /^\d{1,9}(\.\d{1,2})?$/;

export class NegotiationMessageDto {
  @ApiProperty({ minLength: 1, maxLength: 2000 })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  body!: string;
}

export class OfferDto {
  @ApiPropertyOptional({ description: 'Monthly rent in ETB' })
  @IsOptional()
  @Matches(ETB_PATTERN, { message: 'rent must be an ETB amount, e.g. 15000' })
  rent?: string;

  @ApiPropertyOptional({ description: 'Advance payment in ETB' })
  @IsOptional()
  @Matches(ETB_PATTERN, { message: 'advance must be an ETB amount, e.g. 30000' })
  advance?: string;

  @ApiPropertyOptional({ minimum: 1, maximum: 60 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(60)
  months?: number;

  @ApiPropertyOptional({ maxLength: 1000 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(1000)
  note?: string;
}

export class OfferResponseDto {
  @ApiProperty({ description: 'true to accept, false to reject' })
  @IsBoolean()
  accept!: boolean;
}

export class TermsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Matches(ETB_PATTERN, { message: 'monthlyRent must be an ETB amount' })
  monthlyRent?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Matches(ETB_PATTERN, { message: 'advance must be an ETB amount' })
  advance?: string;

  @ApiPropertyOptional({ minimum: 1, maximum: 60 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(60)
  leaseMonths?: number;

  @ApiPropertyOptional({ example: '2027-02-01' })
  @IsOptional()
  @IsDateString()
  startDate?: string;

  @ApiPropertyOptional({ maxLength: 2000 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(2000)
  paymentTerms?: string;

  @ApiPropertyOptional({ maxLength: 4000 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(4000)
  responsibilities?: string;

  @ApiPropertyOptional({ maxLength: 4000 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(4000)
  terminationTerms?: string;

  @ApiProperty({ description: 'Why the terms changed (shown in the version history)', maxLength: 300 })
  @Transform(trim)
  @IsString()
  @MinLength(3)
  @MaxLength(300)
  reason!: string;
}

export class TypedNameDto {
  @ApiProperty({ description: 'Type your full name exactly as on your account' })
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  typedName!: string;
}

export class HandoverDto {
  @ApiProperty({ example: '2027-02-01' })
  @IsDateString()
  handoverDate!: string;

  @ApiProperty({ minimum: 0, maximum: 50 })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(50)
  keysHandedOver!: number;

  @ApiPropertyOptional({ maxLength: 40 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(40)
  electricityReading?: string;

  @ApiPropertyOptional({ maxLength: 40 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(40)
  waterReading?: string;

  @ApiPropertyOptional({ maxLength: 2000 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(2000)
  notes?: string;
}

export class CancelAgreementDto {
  @ApiProperty({ minLength: 5, maxLength: 500 })
  @Transform(trim)
  @IsString()
  @MinLength(5)
  @MaxLength(500)
  reason!: string;
}

export class PaymentDto {
  @ApiProperty({ enum: ['ADVANCE', 'MONTHLY_RENT', 'OTHER'] })
  @IsIn(['ADVANCE', 'MONTHLY_RENT', 'OTHER'])
  kind!: 'ADVANCE' | 'MONTHLY_RENT' | 'OTHER';

  @ApiProperty({ example: '15000', description: 'Amount in ETB' })
  @Matches(ETB_PATTERN, { message: 'amount must be an ETB amount' })
  amount!: string;

  @ApiProperty({ example: '2027-02-01' })
  @IsDateString()
  paidOn!: string;

  @ApiProperty({ enum: ['BANK_TRANSFER', 'CASH', 'MOBILE_MONEY', 'OTHER'] })
  @IsIn(['BANK_TRANSFER', 'CASH', 'MOBILE_MONEY', 'OTHER'])
  method!: 'BANK_TRANSFER' | 'CASH' | 'MOBILE_MONEY' | 'OTHER';

  @ApiPropertyOptional({
    description: 'Transaction reference from the bank or mobile money receipt',
    maxLength: 80,
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(80)
  reference?: string;

  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class AttachmentKindDto {
  @ApiProperty({ enum: ['SIGNED_COPY', 'ID_COPY', 'OTHER'] })
  @IsIn(['SIGNED_COPY', 'ID_COPY', 'OTHER'])
  kind!: 'SIGNED_COPY' | 'ID_COPY' | 'OTHER';
}
