import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';

export class PingRequestDto {
  @ApiPropertyOptional({ example: 'hello', maxLength: 200 })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  message?: string;
}

export class PingJobResponseDto {
  jobId!: string;
  state!: 'queued';
}

export class PingJobStatusDto {
  jobId!: string;
  state!: string;
  result!: unknown;
  failedReason!: string | null;
}
