import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public } from '../common/decorators/access.decorators.js';
import { PrismaService } from '../shared/prisma/prisma.service.js';

@ApiTags('amenities')
@Controller('amenities')
export class AmenitiesController {
  constructor(private readonly prisma: PrismaService) {}

  @Public()
  @Get()
  list() {
    return this.prisma.amenity.findMany({
      orderBy: [{ category: 'asc' }, { name: 'asc' }],
      select: { key: true, name: true, category: true },
    });
  }
}
