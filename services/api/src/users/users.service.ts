import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../shared/prisma/prisma.service.js';
import { PublicUser, toPublicUser, USER_WITH_ROLES_INCLUDE } from './user.mapper.js';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async getMe(userId: string): Promise<PublicUser> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: USER_WITH_ROLES_INCLUDE,
    });
    if (!user) throw new NotFoundException('User not found');
    return toPublicUser(user);
  }

  async updateMe(userId: string, input: { fullName?: string; phone?: string }): Promise<PublicUser> {
    try {
      await this.prisma.user.update({
        where: { id: userId },
        data: { fullName: input.fullName, phone: input.phone },
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new ConflictException('That phone number is already registered');
      }
      throw err;
    }
    return this.getMe(userId);
  }
}
