import { Body, Controller, Get, Patch } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { Length, IsString } from 'class-validator';
import { CurrentUser, RequirePermissions } from '../common/decorators/access.decorators.js';
import { PERMISSIONS } from '../common/access-control.js';
import type { AuthenticatedUser } from '../common/types/authenticated-user.js';
import { PrismaService } from '../shared/prisma/prisma.service.js';

export class LandlordProfileDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(2, 120)
  displayName!: string;
}

@ApiTags('landlords')
@ApiBearerAuth()
@Controller('landlords')
export class LandlordsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('me')
  @RequirePermissions(PERMISSIONS.LANDLORD_PROFILE)
  async me(@CurrentUser() user: AuthenticatedUser) {
    return this.prisma.landlordProfile.upsert({
      where: { userId: user.id },
      create: { userId: user.id, displayName: user.fullName },
      update: {},
    });
  }

  @Patch('me')
  @RequirePermissions(PERMISSIONS.LANDLORD_PROFILE)
  async update(@CurrentUser() user: AuthenticatedUser, @Body() dto: LandlordProfileDto) {
    return this.prisma.landlordProfile.upsert({
      where: { userId: user.id },
      create: { userId: user.id, displayName: dto.displayName },
      update: { displayName: dto.displayName },
    });
  }
}
