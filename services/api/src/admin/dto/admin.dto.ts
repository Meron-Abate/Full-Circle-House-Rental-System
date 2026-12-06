import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsEmail,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { PaginationQueryDto } from '../../shared/pagination/pagination.js';
import { PASSWORD_RULES } from '../../auth/dto/auth.dto.js';
import { ROLES, STAFF_ROLE_KEYS } from '../../common/access-control.js';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const lower = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

export class ListUsersQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: ['PENDING_VERIFICATION', 'ACTIVE', 'SUSPENDED'] })
  @IsOptional()
  @IsIn(['PENDING_VERIFICATION', 'ACTIVE', 'SUSPENDED'])
  status?: 'PENDING_VERIFICATION' | 'ACTIVE' | 'SUSPENDED';

  @ApiPropertyOptional({ enum: Object.values(ROLES) })
  @IsOptional()
  @IsIn(Object.values(ROLES))
  role?: string;

  @ApiPropertyOptional({ description: 'Matches email or name (case-insensitive)' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(120)
  q?: string;
}

export class CreateStaffDto {
  @ApiProperty()
  @Transform(lower)
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @ApiProperty()
  @Transform(trim)
  @IsString()
  @Length(2, 120)
  fullName!: string;

  @ApiProperty({ description: 'Initial password, shared securely by the administrator' })
  @IsString()
  @MinLength(PASSWORD_RULES.minLength)
  @MaxLength(PASSWORD_RULES.maxLength)
  @Matches(PASSWORD_RULES.pattern, { message: PASSWORD_RULES.message })
  password!: string;

  @ApiProperty({ enum: STAFF_ROLE_KEYS, isArray: true })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(STAFF_ROLE_KEYS.length)
  @IsIn(STAFF_ROLE_KEYS, { each: true })
  roleKeys!: string[];
}

export class UpdateUserStatusDto {
  @ApiProperty({ enum: ['ACTIVE', 'SUSPENDED'] })
  @IsIn(['ACTIVE', 'SUSPENDED'])
  status!: 'ACTIVE' | 'SUSPENDED';
}

export class UpdateUserRolesDto {
  @ApiProperty({ enum: STAFF_ROLE_KEYS, isArray: true, description: 'Replaces the staff roles of the user' })
  @IsArray()
  @ArrayMaxSize(STAFF_ROLE_KEYS.length)
  @IsIn(STAFF_ROLE_KEYS, { each: true })
  roleKeys!: string[];
}

export class ListAuditQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(80)
  action?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => String)
  @IsString()
  actorId?: string;
}
