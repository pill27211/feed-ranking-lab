import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule } from '@nestjs/bullmq';
import { RedisModule } from './redis/redis.module';
import { UserPost } from './entities/user-post.entity';
import { PostLike } from './entities/post-like.entity';
import { PostComment } from './entities/post-comment.entity';
import { PostReport } from './entities/post-report.entity';

// API 프로세스와 워커 프로세스가 공통으로 필요한 인프라(설정·DB·큐 커넥션·Redis).
// 각 프로세스의 컴포지션 루트(ApiModule / WorkerModule)가 이 모듈을 가져간다.
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),

    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'mysql',
        host: config.get<string>('MYSQL_HOST', '127.0.0.1'),
        port: parseInt(config.get<string>('MYSQL_PORT', '3306'), 10),
        username: config.get<string>('MYSQL_USER', 'root'),
        password: config.get<string>('MYSQL_PASSWORD', 'ranking'),
        database: config.get<string>('MYSQL_DATABASE', 'ranking_lab'),
        entities: [UserPost, PostLike, PostComment, PostReport],
        synchronize: true, // 데모: 엔티티로 스키마 자동 생성(운영은 마이그레이션 권장)
        charset: 'utf8mb4',
      }),
    }),

    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        connection: {
          host: config.get<string>('REDIS_HOST', '127.0.0.1'),
          port: parseInt(config.get<string>('REDIS_PORT', '6379'), 10),
        },
      }),
    }),

    RedisModule,
  ],
})
export class InfraModule {}
