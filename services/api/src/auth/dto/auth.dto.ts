import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsIn, IsOptional, IsString, Length, Matches, MaxLength, MinLength } from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const lower = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

/**
 * Password policy: at least 10 characters with at least one letter and one digit.
 * Length cap prevents hashing very large inputs.
 */
export const PASSWORD_RULES = {
  minLength: 10,
  maxLength: 128,
  pattern: /^(?=.*[A-Za-z])(?=.*\d).+$/,
  message: 'Password must be 10–128 characters and contain at least one letter and one number',
};

/** Ethiopian mobile numbers in international form: +2519XXXXXXXX or +2517XXXXXXXX. */
export const ETHIOPIAN_MOBILE_PATTERN = /^\+251[79]\d{8}$/;

export class RegisterDto {
  @ApiProperty({ example: 'abebe@example.com' })
  @Transform(lower)
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @ApiProperty({ example: 'correct-horse-42' })
  @IsString()
  @MinLength(PASSWORD_RULES.minLength)
  @MaxLength(PASSWORD_RULES.maxLength)
  @Matches(PASSWORD_RULES.pattern, { message: PASSWORD_RULES.message })
  password!: string;

  @ApiProperty({ example: 'Abebe Kebede' })
  @Transform(trim)
  @IsString()
  @Length(2, 120)
  fullName!: string;

  @ApiPropertyOptional({ example: '+251911234567' })
  @IsOptional()
  @Transform(trim)
  @Matches(ETHIOPIAN_MOBILE_PATTERN, {
    message: 'phone must be an Ethiopian mobile number, e.g. +251911234567',
  })
  phone?: string;

  @ApiProperty({ enum: ['RENTER', 'LANDLORD'] })
  @IsIn(['RENTER', 'LANDLORD'])
  accountType!: 'RENTER' | 'LANDLORD';
}

export class LoginDto {
  @ApiProperty()
  @Transform(lower)
  @IsEmail()
  email!: string;

  @ApiProperty()
  @IsString()
  @MaxLength(PASSWORD_RULES.maxLength)
  password!: string;
}

export class RefreshDto {
  @ApiProperty()
  @IsString()
  @Length(20, 200)
  refreshToken!: string;
}

export class VerifyEmailDto {
  @ApiProperty({ example: '482913' })
  @IsString()
  @Matches(/^\d{6}$/, { message: 'code must be 6 digits' })
  code!: string;
}

export class ForgotPasswordDto {
  @ApiProperty()
  @Transform(lower)
  @IsEmail()
  email!: string;
}

export class ResetPasswordDto {
  @ApiProperty()
  @Transform(lower)
  @IsEmail()
  email!: string;

  @ApiProperty({ example: '482913' })
  @IsString()
  @Matches(/^\d{6}$/, { message: 'code must be 6 digits' })
  code!: string;

  @ApiProperty()
  @IsString()
  @MinLength(PASSWORD_RULES.minLength)
  @MaxLength(PASSWORD_RULES.maxLength)
  @Matches(PASSWORD_RULES.pattern, { message: PASSWORD_RULES.message })
  newPassword!: string;
}
