import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule } from '@nestjs/bullmq';
import { UserPost } from '../entities/user-post.entity';
import { RankingModule } from '../ranking/ranking.module';
import { SyncProcessor } from './sync.processor';
import { SyncScheduler } from './sync.scheduler';
import { SyncService } from './sync.service';

// [워커 프로세스 전용] 심야 동기화 소비 + @Cron 스케줄러.
@Module({
  imports: [
    RankingModule,
    TypeOrmModule.forFeature([UserPost]),
    BullModule.registerQueue({ name: 'dailyQueue' }),
  ],
  providers: [SyncProcessor, SyncScheduler, SyncService],
})
export class SyncWorkerModule {}
