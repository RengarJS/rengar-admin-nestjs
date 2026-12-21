import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import type { EnvConfig } from '../config/env.schema.js';

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService<EnvConfig, true>) => ({
        type: 'mysql',
        host: configService.get('DB_HOST', { infer: true }),
        port: configService.get('DB_PORT', { infer: true }),
        username: configService.get('DB_USERNAME', { infer: true }),
        password: configService.get('DB_PASSWORD', { infer: true }),
        database: configService.get('DB_DATABASE', { infer: true }),
        autoLoadEntities: true,
        synchronize: false,
        logging: configService.get('DB_ECHO', { infer: true }),
        timezone: 'Z',
        extra: {
          connectionLimit: configService.get('DB_POOL_SIZE', { infer: true }),
          allowPublicKeyRetrieval: configService.get('DB_ALLOW_PUBLIC_KEY_RETRIEVAL', {
            infer: true,
          }),
        },
      }),
    }),
  ],
})
export class DatabaseModule {}
