import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import IORedis from 'ioredis';

// 애플리케이션 로직용 Redis 클라이언트 토큰 (HLL/ZSET/Set 조작에 주입).
export const REDIS = 'REDIS_CLIENT';

@Global()
@Module({
  providers: [
    {
      provide: REDIS,
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        new IORedis({
          host: config.get<string>('REDIS_HOST', '127.0.0.1'),
          port: parseInt(config.get<string>('REDIS_PORT', '6379'), 10),
          maxRetriesPerRequest: null, // BullMQ와 커넥션 옵션을 맞춘다.
        }),
    },
  ],
  exports: [REDIS],
})
export class RedisModule {}
