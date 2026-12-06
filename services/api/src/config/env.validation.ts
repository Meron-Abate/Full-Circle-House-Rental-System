import { plainToInstance, Transform } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, Min, MinLength, validateSync } from 'class-validator';

export class EnvironmentVariables {
  @IsIn(['development', 'test', 'production'])
  NODE_ENV: 'development' | 'test' | 'production' = 'development';

  @IsIn(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
  LOG_LEVEL: string = 'info';

  @IsString()
  DATABASE_URL!: string;

  @Transform(({ value }) => Number(value))
  @IsInt()
  @Min(1)
  @Max(65535)
  API_PORT: number = 3000;

  @IsString()
  API_GLOBAL_PREFIX: string = 'api';

  @IsOptional()
  @IsString()
  CORS_ORIGINS: string = 'http://localhost:3001';

  /** Hosted Redis address (redis:// or rediss://). When set, it replaces REDIS_HOST/PORT/PASSWORD. */
  @IsOptional()
  @IsString()
  REDIS_URL?: string;

  @IsString()
  REDIS_HOST: string = 'localhost';

  @Transform(({ value }) => Number(value))
  @IsInt()
  @Min(1)
  @Max(65535)
  REDIS_PORT: number = 6379;

  @IsOptional()
  @IsString()
  REDIS_PASSWORD?: string;

  /** Signs access tokens and HMACs verification codes. Must be a long random value. */
  @IsString()
  @MinLength(32)
  JWT_SECRET!: string;

  @Transform(({ value }) => Number(value))
  @IsInt()
  @Min(60)
  @Max(3600)
  ACCESS_TOKEN_TTL_SECONDS: number = 900;

  @Transform(({ value }) => Number(value))
  @IsInt()
  @Min(1)
  @Max(90)
  REFRESH_TOKEN_TTL_DAYS: number = 30;

  @Transform(({ value }) => Number(value))
  @IsInt()
  @Min(1)
  @Max(100)
  AUTH_RATE_LIMIT_MAX: number = 10;

  @Transform(({ value }) => Number(value))
  @IsInt()
  @Min(60)
  AUTH_RATE_LIMIT_WINDOW_SECONDS: number = 900;

  /**
   * Where verification and reset codes go.
   * - log:      prints codes to the console (development only)
   * - memory:   keeps codes in memory (automated tests only)
   * - disabled: no delivery; codes are stored but not sent (until Stage 13 providers exist)
   */
  @IsIn(['log', 'memory', 'disabled'])
  NOTIFICATION_TRANSPORT: 'log' | 'memory' | 'disabled' = 'log';

  /** Root folder for uploaded property photos and videos. Keep it outside any public web folder. */
  @IsString()
  MEDIA_STORAGE_DIR: string = './storage';

  /** Vercel Blob read-write token. When set, uploads are stored in Vercel Blob (private) instead of on disk. */
  @IsOptional()
  @IsString()
  BLOB_READ_WRITE_TOKEN?: string;

  @IsOptional()
  @IsString()
  BOOTSTRAP_ADMIN_EMAIL?: string;

  @IsOptional()
  @IsString()
  BOOTSTRAP_ADMIN_PASSWORD?: string;
}

/**
 * Validates process.env at startup. The app refuses to boot with missing or
 * malformed configuration instead of failing later at the first request.
 */
export function validateEnv(config: Record<string, unknown>): EnvironmentVariables {
  const validated = plainToInstance(EnvironmentVariables, config, {
    enableImplicitConversion: false,
  });
  const problems = validateSync(validated, { skipMissingProperties: false }).map(
    (e) => `${e.property}: ${Object.values(e.constraints ?? {}).join(', ')}`,
  );

  if (validated.NODE_ENV === 'production' && validated.NOTIFICATION_TRANSPORT !== 'disabled') {
    problems.push(
      'NOTIFICATION_TRANSPORT: must be "disabled" in production until a delivery provider is configured',
    );
  }

  if (problems.length > 0) {
    throw new Error(`Invalid environment configuration — ${problems.join('; ')}`);
  }
  return validated;
}
