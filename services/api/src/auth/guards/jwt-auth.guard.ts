import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { IS_PUBLIC_KEY } from '../../common/decorators/access.decorators.js';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.js';
import { SessionUserService } from '../session-user.service.js';

/**
 * Global guard. Every route requires a valid access token unless marked @Public().
 * The user is re-read on every request, so suspensions, logouts and role changes apply immediately.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly sessions: SessionUserService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const req = context.switchToHttp().getRequest<Request & { user?: AuthenticatedUser }>();
    req.user = await this.sessions.resolveRequired(req.headers.authorization);
    return true;
  }
}
