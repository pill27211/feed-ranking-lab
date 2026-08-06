import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { SyncController } from './sync.controller';
import { SyncService } from './sync.service';

// [API 프로세스] 심야 동기화 수동 트리거(POST /admin/sync). 실제 소비·크론은 SyncWorkerModule(워커).
@Module({
  imports: [BullModule.registerQueue({ name: 'dailyQueue' })],
  controllers: [SyncController],
  providers: [SyncService],
})
export class SyncModule {}
