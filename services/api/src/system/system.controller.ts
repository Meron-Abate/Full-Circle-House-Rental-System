import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  NotFoundException,
  Param,
  Post,
} from '@nestjs/common';
import { ApiCreatedResponse, ApiNotFoundResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { Queue } from 'bullmq';
import { Public } from '../common/decorators/access.decorators.js';
import { JOB_SYSTEM_PING } from '../shared/queue/queue.constants.js';
import { SYSTEM_QUEUE } from '../shared/queue/queue.module.js';
import { PingRequestDto, PingJobResponseDto, PingJobStatusDto } from './dto/ping.dto.js';

/**
 * Development-only round-trip check: the API enqueues a job in Redis, the worker
 * consumes it and writes a return value. Registered only outside production
 * (see app.module.ts), and public because it is never reachable there.
 */
@ApiTags('system')
@Public()
@Controller('system')
export class SystemController {
  constructor(@Inject(SYSTEM_QUEUE) private readonly systemQueue: Queue) {}

  @Post('ping')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiCreatedResponse({ type: PingJobResponseDto, description: 'Ping job enqueued' })
  async enqueuePing(@Body() body: PingRequestDto): Promise<PingJobResponseDto> {
    const job = await this.systemQueue.add(JOB_SYSTEM_PING, {
      message: body.message ?? 'ping',
      enqueuedAt: new Date().toISOString(),
    });
    return { jobId: String(job.id), state: 'queued' };
  }

  @Get('ping/:jobId')
  @ApiOkResponse({ type: PingJobStatusDto })
  @ApiNotFoundResponse({ description: 'No job with this id' })
  async getPing(@Param('jobId') jobId: string): Promise<PingJobStatusDto> {
    const job = await this.systemQueue.getJob(jobId);
    if (!job) throw new NotFoundException(`Job ${jobId} not found`);
    const state = await job.getState();
    return {
      jobId,
      state,
      result: job.returnvalue ?? null,
      failedReason: job.failedReason ?? null,
    };
  }
}
