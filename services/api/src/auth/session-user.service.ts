import { ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { PermissionKey, RoleKey } from '../common/access-control.js';
import type { AuthenticatedUser } from '../common/types/authenticated-user.js';
import { verifyJwt } from '../shared/crypto/jwt.js';
import { PrismaService } from '../shared/prisma/prisma.service.js';

/**
 * Resolves a bearer token to the current user. Used by the global guard (which requires a user)
 * and by routes that are public but personalise the answer when a token is present.
 */
@Injectable()
export class SessionUserService {
  private readonly secret: string;

  constructor(
    private readonly prisma: PrismaService,
    config: ConfigService,
  ) {
    this.secret = config.getOrThrow<string>('JWT_SECRET');
  }

  /** Throws 401/403 for an invalid or suspended session. */
  async resolveRequired(authorization: string | undefined): Promise<AuthenticatedUser> {
    if (!authorization?.startsWith('Bearer ')) {
      throw new UnauthorizedException('Authentication required');
    }
    const claims = verifyJwt(authorization.slice('Bearer '.length).trim(), this.secret);
    if (!claims) {
      throw new UnauthorizedException('Invalid or expired access token');
    }

    const session = await this.prisma.userSession.findUnique({ where: { id: claims.sid } });
    if (
      !session ||
      session.userId !== claims.sub ||
      session.revokedAt !== null ||
      session.expiresAt.getTime() <= Date.now()
    ) {
      throw new UnauthorizedException('Session has ended. Please sign in again.');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: claims.sub },
      include: {
        roles: {
          include: {
            role: { include: { permissions: { include: { permission: { select: { key: true } } } } } },
          },
        },
      },
    });
    if (!user) {
      throw new UnauthorizedException('Account not found');
    }
    if (user.status === 'SUSPENDED') {
      throw new ForbiddenException('This account has been suspended. Contact support.');
    }

    const roles = new Set<RoleKey>();
    const permissions = new Set<PermissionKey>();
    for (const ur of user.roles) {
      roles.add(ur.role.key as RoleKey);
      for (const rp of ur.role.permissions) {
        permissions.add(rp.permission.key as PermissionKey);
      }
    }

    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      status: user.status,
      roles: [...roles],
      permissions: [...permissions],
      sessionId: session.id,
    };
  }

  /** Returns the user when a valid token is present; null for anonymous or invalid tokens. */
  async resolveOptional(authorization: string | undefined): Promise<AuthenticatedUser | null> {
    if (!authorization?.startsWith('Bearer ')) return null;
    try {
      return await this.resolveRequired(authorization);
    } catch {
      return null;
    }
  }
}
