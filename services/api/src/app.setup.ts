import { INestApplication, ValidationPipe, VersioningType } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter.js';

/**
 * Applies the global HTTP configuration. Used by the server entry point and by
 * integration tests, so both run the same pipeline.
 */
export function configureApp(app: INestApplication, options: { swagger?: boolean } = {}): void {
  const globalPrefix = process.env.API_GLOBAL_PREFIX ?? 'api';
  app.setGlobalPrefix(globalPrefix);
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: false },
    }),
  );
  app.useGlobalFilters(new AllExceptionsFilter());

  const origins = (process.env.CORS_ORIGINS ?? '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  app.enableCors({ origin: origins, credentials: true });

  if (options.swagger !== false) {
    const swagger = new DocumentBuilder()
      .setTitle('Home Rental & Relocation Platform API')
      .setDescription('REST API for properties, rentals, moving, fleet and administration.')
      .setVersion('0.2.0')
      .addBearerAuth()
      .build();
    SwaggerModule.setup(`${globalPrefix}/docs`, app, () => SwaggerModule.createDocument(app, swagger));
  }
}
