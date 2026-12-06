import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import { AuditService } from '../shared/audit/audit.service.js';
import {
  generateNumericCode,
  generateOpaqueToken,
  hmacHex,
  safeEqualHex,
  sha256Hex,
} from '../shared/crypto/tokens.js';
import { hashPassword, verifyPassword } from '../shared/crypto/password.js';
import { signJwt } from '../shared/crypto/jwt.js';
import { PrismaService } from '../shared/prisma/prisma.service.js';
import { RateLimitService } from '../shared/rate-limit/rate-limit.service.js';
import { NotificationService } from '../shared/notifications/notification.service.js';
import { toPublicUser, USER_WITH_ROLES_INCLUDE, PublicUser } from '../users/user.mapper.js';
import type { RegisterDto, ResetPasswordDto, LoginDto } from './dto/auth.dto.js';

export interface RequestMeta {
  ip?: string;
  userAgent?: string;
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
  refreshExpiresAt: Date;
}

export interface AuthResult extends TokenPair {
  user: PublicUser;
}

type VerificationType = 'EMAIL_VERIFICATION' | 'PASSWORD_RESET';

export const CODE_DIGITS = 6;
export const MAX_CODE_ATTEMPTS = 5;
export const EMAIL_CODE_TTL_MINUTES = 30;
export const RESET_CODE_TTL_MINUTES = 15;
const RESEND_MAX_PER_HOUR = 5;
const FORGOT_MAX_PER_HOUR = 5;

/** Used to keep login timing similar when the email does not exist. */
const dummyHashPromise = hashPassword(generateOpaqueToken());

@Injectable()
export class AuthService {
  private readonly secret: string;
  private readonly accessTtl: number;
  private readonly refreshTtlDays: number;
  private readonly loginMax: number;
  private readonly loginWindow: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly rateLimit: RateLimitService,
    private readonly notifications: NotificationService,
    private readonly audit: AuditService,
    config: ConfigService,
  ) {
    this.secret = config.getOrThrow<string>('JWT_SECRET');
    this.accessTtl = config.get<number>('ACCESS_TOKEN_TTL_SECONDS', 900);
    this.refreshTtlDays = config.get<number>('REFRESH_TOKEN_TTL_DAYS', 30);
    this.loginMax = config.get<number>('AUTH_RATE_LIMIT_MAX', 10);
    this.loginWindow = config.get<number>('AUTH_RATE_LIMIT_WINDOW_SECONDS', 900);
  }

  // ---------------------------------------------------------------- registration

  async register(dto: RegisterDto, meta: RequestMeta): Promise<AuthResult> {
    const conflict = await this.prisma.user.findFirst({
      where: { OR: [{ email: dto.email }, ...(dto.phone ? [{ phone: dto.phone }] : [])] },
      select: { email: true },
    });
    if (conflict) {
      throw new ConflictException(
        conflict.email === dto.email
          ? 'An account with this email already exists'
          : 'An account with this phone number already exists',
      );
    }

    const role = await this.prisma.role.findUnique({ where: { key: dto.accountType } });
    if (!role) {
      throw new InternalServerErrorException('Roles have not been seeded. Run `npm run db:seed`.');
    }

    const passwordHash = await hashPassword(dto.password);

    let user;
    try {
      user = await this.prisma.$transaction(async (tx) => {
        const created = await tx.user.create({
          data: {
            email: dto.email,
            phone: dto.phone ?? null,
            fullName: dto.fullName,
            passwordHash,
            status: 'PENDING_VERIFICATION',
            roles: { create: { roleId: role.id } },
          },
        });
        if (dto.accountType === 'LANDLORD') {
          await tx.landlordProfile.create({ data: { userId: created.id, displayName: dto.fullName } });
        } else {
          await tx.renterProfile.create({ data: { userId: created.id } });
        }
        return created;
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new ConflictException('An account with these details already exists');
      }
      throw err;
    }

    const code = await this.createCode(user.id, 'EMAIL_VERIFICATION', EMAIL_CODE_TTL_MINUTES);
    await this.notifications.sendCode({
      to: user.email,
      purpose: 'EMAIL_VERIFICATION',
      code,
      expiresInMinutes: EMAIL_CODE_TTL_MINUTES,
    });

    const tokens = await this.issueSession(user.id, meta);
    await this.audit.record({
      actorId: user.id,
      action: 'USER_REGISTERED',
      entityType: 'User',
      entityId: user.id,
      metadata: { accountType: dto.accountType },
      ipAddress: meta.ip,
    });

    return { ...tokens, user: await this.loadPublicUser(user.id) };
  }

  // ---------------------------------------------------------------- login / sessions

  async login(dto: LoginDto, meta: RequestMeta): Promise<AuthResult> {
    const subject = `${dto.email}|${meta.ip ?? 'unknown'}`;
    await this.rateLimit.assertNotLimited('login', subject, this.loginMax);

    const user = await this.prisma.user.findUnique({
      where: { email: dto.email },
      include: USER_WITH_ROLES_INCLUDE,
    });

    // Always run one scrypt comparison so response time does not reveal whether the email exists.
    const passwordOk = user
      ? await verifyPassword(dto.password, user.passwordHash)
      : await verifyPassword(dto.password, await dummyHashPromise).then(() => false);

    if (!user || !passwordOk) {
      await this.rateLimit.hit('login', subject, this.loginWindow);
      await this.audit.record({
        actorId: null,
        action: 'LOGIN_FAILED',
        entityType: 'User',
        entityId: user?.id ?? null,
        ipAddress: meta.ip,
      });
      throw new UnauthorizedException('Invalid email or password');
    }

    if (user.status === 'SUSPENDED') {
      throw new ForbiddenException('This account has been suspended. Contact support.');
    }

    await this.rateLimit.reset('login', subject);
    await this.prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    const tokens = await this.issueSession(user.id, meta);
    await this.audit.record({
      actorId: user.id,
      action: 'LOGIN_SUCCESS',
      entityType: 'User',
      entityId: user.id,
      ipAddress: meta.ip,
    });

    return { ...tokens, user: toPublicUser(user) };
  }

  /**
   * Rotates the refresh token. Presenting an already-used token is treated as
   * theft: every session for that user is revoked.
   */
  async refresh(refreshToken: string, meta: RequestMeta): Promise<AuthResult> {
    const session = await this.prisma.userSession.findUnique({
      where: { refreshTokenHash: sha256Hex(refreshToken) },
    });
    if (!session) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    if (session.revokedAt) {
      await this.revokeAllSessions(session.userId);
      await this.audit.record({
        actorId: session.userId,
        action: 'SESSION_REUSE_DETECTED',
        entityType: 'User',
        entityId: session.userId,
        ipAddress: meta.ip,
      });
      throw new UnauthorizedException('Refresh token was already used. All sessions have been signed out.');
    }

    if (session.expiresAt.getTime() <= Date.now()) {
      throw new UnauthorizedException('Refresh token has expired');
    }

    const rotated = await this.prisma.userSession.updateMany({
      where: { id: session.id, revokedAt: null },
      data: { revokedAt: new Date(), lastUsedAt: new Date() },
    });
    if (rotated.count === 0) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: session.userId },
      include: USER_WITH_ROLES_INCLUDE,
    });
    if (!user || user.status === 'SUSPENDED') {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const tokens = await this.issueSession(user.id, meta);
    return { ...tokens, user: toPublicUser(user) };
  }

  async logout(refreshToken: string): Promise<void> {
    await this.prisma.userSession.updateMany({
      where: { refreshTokenHash: sha256Hex(refreshToken), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async me(userId: string): Promise<PublicUser> {
    return this.loadPublicUser(userId);
  }

  // ---------------------------------------------------------------- email verification

  async verifyEmail(userId: string, code: string): Promise<{ message: string }> {
    const user = await this.requireUser(userId);
    if (user.emailVerifiedAt) {
      return { message: 'Email is already verified' };
    }

    await this.consumeCode(userId, 'EMAIL_VERIFICATION', code);
    await this.prisma.user.update({
      where: { id: userId },
      data: {
        emailVerifiedAt: new Date(),
        status: user.status === 'PENDING_VERIFICATION' ? 'ACTIVE' : user.status,
      },
    });
    await this.audit.record({
      actorId: userId,
      action: 'EMAIL_VERIFIED',
      entityType: 'User',
      entityId: userId,
    });
    return { message: 'Email verified' };
  }

  async resendVerification(userId: string): Promise<{ message: string }> {
    const user = await this.requireUser(userId);
    if (user.emailVerifiedAt) {
      throw new BadRequestException('Email is already verified');
    }

    await this.rateLimit.assertNotLimited('resend-verification', userId, RESEND_MAX_PER_HOUR);
    await this.rateLimit.hit('resend-verification', userId, 3600);

    const code = await this.createCode(userId, 'EMAIL_VERIFICATION', EMAIL_CODE_TTL_MINUTES);
    await this.notifications.sendCode({
      to: user.email,
      purpose: 'EMAIL_VERIFICATION',
      code,
      expiresInMinutes: EMAIL_CODE_TTL_MINUTES,
    });
    return { message: 'A new verification code has been sent' };
  }

  // ---------------------------------------------------------------- password reset

  /** Always returns the same message, so the endpoint cannot be used to find registered emails. */
  async forgotPassword(email: string, meta: RequestMeta): Promise<{ message: string }> {
    await this.rateLimit.assertNotLimited('forgot-password', email, FORGOT_MAX_PER_HOUR);
    await this.rateLimit.hit('forgot-password', email, 3600);

    const user = await this.prisma.user.findUnique({ where: { email } });
    if (user && user.status !== 'SUSPENDED') {
      const code = await this.createCode(user.id, 'PASSWORD_RESET', RESET_CODE_TTL_MINUTES);
      await this.notifications.sendCode({
        to: user.email,
        purpose: 'PASSWORD_RESET',
        code,
        expiresInMinutes: RESET_CODE_TTL_MINUTES,
      });
      await this.audit.record({
        actorId: null,
        action: 'PASSWORD_RESET_REQUESTED',
        entityType: 'User',
        entityId: user.id,
        ipAddress: meta.ip,
      });
    }

    return { message: 'If an account exists for this email, a reset code has been sent.' };
  }

  async resetPassword(dto: ResetPasswordDto, meta: RequestMeta): Promise<{ message: string }> {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email } });
    if (!user || user.status === 'SUSPENDED') {
      throw new BadRequestException('Invalid or expired code');
    }

    await this.consumeCode(user.id, 'PASSWORD_RESET', dto.code);
    const passwordHash = await hashPassword(dto.newPassword);

    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: user.id }, data: { passwordHash } }),
      this.prisma.userSession.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);

    await this.audit.record({
      actorId: user.id,
      action: 'PASSWORD_RESET',
      entityType: 'User',
      entityId: user.id,
      ipAddress: meta.ip,
    });
    return { message: 'Password updated. Please sign in with your new password.' };
  }

  // ---------------------------------------------------------------- internals

  async revokeAllSessions(userId: string): Promise<void> {
    await this.prisma.userSession.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  private async issueSession(userId: string, meta: RequestMeta): Promise<TokenPair> {
    const refreshToken = generateOpaqueToken();
    const expiresAt = new Date(Date.now() + this.refreshTtlDays * 24 * 60 * 60 * 1000);

    const session = await this.prisma.userSession.create({
      data: {
        userId,
        refreshTokenHash: sha256Hex(refreshToken),
        userAgent: meta.userAgent?.slice(0, 300) ?? null,
        ipAddress: meta.ip?.slice(0, 64) ?? null,
        expiresAt,
      },
    });

    return {
      accessToken: signJwt({ sub: userId, sid: session.id }, this.secret, this.accessTtl),
      refreshToken,
      tokenType: 'Bearer',
      expiresIn: this.accessTtl,
      refreshExpiresAt: expiresAt,
    };
  }

  /** Creates a code, invalidates earlier unused codes of the same type, and returns the plain code once. */
  private async createCode(userId: string, type: VerificationType, ttlMinutes: number): Promise<string> {
    const code = generateNumericCode(CODE_DIGITS);
    const now = new Date();
    await this.prisma.userVerification.updateMany({
      where: { userId, type, usedAt: null },
      data: { usedAt: now },
    });
    await this.prisma.userVerification.create({
      data: {
        userId,
        type,
        codeHash: this.codeHash(userId, type, code),
        expiresAt: new Date(now.getTime() + ttlMinutes * 60 * 1000),
      },
    });
    return code;
  }

  private async consumeCode(userId: string, type: VerificationType, code: string): Promise<void> {
    const invalid = () => new BadRequestException('Invalid or expired code');

    const record = await this.prisma.userVerification.findFirst({
      where: { userId, type, usedAt: null },
      orderBy: { createdAt: 'desc' },
    });
    if (!record || record.expiresAt.getTime() <= Date.now()) {
      throw invalid();
    }
    if (record.attempts >= MAX_CODE_ATTEMPTS) {
      throw new BadRequestException('Too many incorrect attempts. Request a new code.');
    }

    // Count the attempt before comparing, so a crash cannot be used to get unlimited guesses.
    await this.prisma.userVerification.update({
      where: { id: record.id },
      data: { attempts: { increment: 1 } },
    });

    if (!safeEqualHex(this.codeHash(userId, type, code), record.codeHash)) {
      throw invalid();
    }

    await this.prisma.userVerification.update({ where: { id: record.id }, data: { usedAt: new Date() } });
  }

  private codeHash(userId: string, type: VerificationType, code: string): string {
    return hmacHex(this.secret, `${type}:${userId}:${code}`);
  }

  private async requireUser(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  private async loadPublicUser(userId: string): Promise<PublicUser> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: USER_WITH_ROLES_INCLUDE,
    });
    if (!user) throw new NotFoundException('User not found');
    return toPublicUser(user);
  }
}
