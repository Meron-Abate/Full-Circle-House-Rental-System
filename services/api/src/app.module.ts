import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { LoggerModule } from 'nestjs-pino';
import { AdminModule } from './admin/admin.module.js';
import { PropertiesModule } from './properties/properties.module.js';
import { AuthModule } from './auth/auth.module.js';
import { validateEnv } from './config/env.validation.js';
import { HealthModule } from './health/health.module.js';
import { LandlordsModule } from './landlords/landlords.module.js';
import { ViewingsModule } from './viewings/viewings.module.js';
import { AgreementsModule } from './agreements/agreements.module.js';
import { RentersModule } from './renters/renters.module.js';
import { AuditModule } from './shared/audit/audit.service.js';
import { PrismaModule } from './shared/prisma/prisma.module.js';
import { QueueModule } from './shared/queue/queue.module.js';
import { RedisModule } from './shared/redis/redis.module.js';
import { SharedModule } from './shared/shared.module.js';
import { SystemModule } from './system/system.module.js';
import { UsersModule } from './users/users.module.js';

/** Development-only diagnostics (queue round trip). Not registered in production. */
const devOnlyModules = process.env.NODE_ENV === 'production' ? [] : [SystemModule];

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      // Repository-root .env first (single source of truth), then a local override.
      envFilePath: ['../../.env', '.env'],
      validate: validateEnv,
    }),
    LoggerModule.forRootAsync({
      useFactory: () => ({
        pinoHttp: {
          level: process.env.LOG_LEVEL ?? 'info',
          genReqId: (req, res) => {
            const existing = req.headers['x-request-id'];
            const id = typeof existing === 'string' && existing ? existing : crypto.randomUUID();
            res.setHeader('x-request-id', id);
            return id;
          },
          transport:
            process.env.NODE_ENV === 'production'
              ? undefined
              : { target: 'pino-pretty', options: { singleLine: true, colorize: true } },
          // Never log credentials or tokens.
          redact: [
            'req.headers.authorization',
            'req.headers.cookie',
            'req.body.password',
            'req.body.refreshToken',
          ],
        },
      }),
    }),
    PrismaModule,
    RedisModule,
    QueueModule,
    AuditModule,
    SharedModule,
    HealthModule,
    AuthModule,
    UsersModule,
    LandlordsModule,
    ViewingsModule,
    AgreementsModule,
    RentersModule,
    AdminModule,
    PropertiesModule,
    ...devOnlyModules,
  ],
})
export class AppModule {}
