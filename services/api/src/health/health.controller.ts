import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ApiOkResponse, ApiServiceUnavailableResponse, ApiTags } from '@nestjs/swagger';
import { Queue } from 'bullmq';
import { Public } from '../common/decorators/access.decorators.js';
import { PrismaService } from '../shared/prisma/prisma.service.js';
import { SYSTEM_QUEUE } from '../shared/queue/queue.module.js';

export type DependencyStatus = 'up' | 'down';

export interface HealthReport {
  status: 'ok' | 'degraded';
  timestamp: string;
  uptimeSeconds: number;
  dependencies: {
    database: DependencyStatus;
    redis: DependencyStatus;
  };
  postgisVersion?: string;
}

@ApiTags('health')
@Public()
@Controller('health')
export class HealthController {
  private readonly logger = new Logger(HealthController.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(SYSTEM_QUEUE) private readonly systemQueue: Queue,
  ) {}

  /**
   * Returns 200 when PostgreSQL and Redis both respond, otherwise 503 with the
   * same report body so operators can see which dependency failed.
   */
  @Get()
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ description: 'All dependencies reachable' })
  @ApiServiceUnavailableResponse({ description: 'One or more dependencies are down' })
  async check(): Promise<HealthReport> {
    const [database, redis, postgisVersion] = await Promise.all([
      this.isUp('database', () => this.prisma.ping()),
      this.isUp('redis', async () => {
        // Real round trip to Redis through the queue's public API.
        await this.systemQueue.waitUntilReady();
        await this.systemQueue.getJobCounts('waiting');
      }),
      this.readPostgisVersion(),
    ]);

    const report: HealthReport = {
      status: database === 'up' && redis === 'up' ? 'ok' : 'degraded',
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.round(process.uptime()),
      dependencies: { database, redis },
      postgisVersion,
    };

    if (report.status === 'degraded') {
      throw new ServiceUnavailableException(report);
    }
    return report;
  }

  private async isUp(name: string, check: () => Promise<void>): Promise<DependencyStatus> {
    try {
      await check();
      return 'up';
    } catch (err) {
      this.logger.error(`${name} health check failed: ${(err as Error).message}`);
      return 'down';
    }
  }

  private async readPostgisVersion(): Promise<string | undefined> {
    try {
      return await this.prisma.postgisVersion();
    } catch {
      return undefined;
    }
  }
}
