import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { CurrentUser, RequirePermissions } from '../common/decorators/access.decorators.js';
import { PERMISSIONS } from '../common/access-control.js';
import type { AuthenticatedUser } from '../common/types/authenticated-user.js';
import { AdminService } from './admin.service.js';
import {
  CreateStaffDto,
  ListAuditQueryDto,
  ListUsersQueryDto,
  UpdateUserRolesDto,
  UpdateUserStatusDto,
} from './dto/admin.dto.js';

@ApiTags('admin')
@ApiBearerAuth()
@Controller('admin')
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get('users')
  @RequirePermissions(PERMISSIONS.USER_READ)
  listUsers(@Query() query: ListUsersQueryDto) {
    return this.admin.listUsers(query);
  }

  @Post('staff')
  @RequirePermissions(PERMISSIONS.STAFF_MANAGE)
  createStaff(@Body() dto: CreateStaffDto, @CurrentUser() actor: AuthenticatedUser, @Req() req: Request) {
    return this.admin.createStaff(dto, { actor, ip: req.ip });
  }

  @Patch('users/:id/status')
  @RequirePermissions(PERMISSIONS.USER_MANAGE)
  setStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateUserStatusDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.admin.setStatus(id, dto.status, { actor, ip: req.ip });
  }

  @Patch('users/:id/roles')
  @RequirePermissions(PERMISSIONS.STAFF_MANAGE)
  setRoles(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateUserRolesDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.admin.setStaffRoles(id, dto.roleKeys, { actor, ip: req.ip });
  }

  @Get('roles')
  @RequirePermissions(PERMISSIONS.ROLE_READ)
  listRoles() {
    return this.admin.listRoles();
  }

  @Get('audit-logs')
  @RequirePermissions(PERMISSIONS.AUDIT_READ)
  listAudit(@Query() query: ListAuditQueryDto) {
    return this.admin.listAudit(query);
  }
}
