import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { InfraModule } from './infra.module';
import { PostWorkerModule } from './ranking/post-worker.module';
import { SearchWorkerModule } from './search/search-worker.module';
import { SyncWorkerModule } from './sync/sync-worker.module';

// 워커 프로세스의 컴포지션 루트 — 큐 컨슈머(@Processor)와 스케줄러(@Cron/@Interval)만.
// HTTP 서버 없이 백그라운드 처리 전담.
@Module({
  imports: [
    InfraModule,
    ScheduleModule.forRoot(),
    PostWorkerModule,
    SearchWorkerModule,
    SyncWorkerModule,
  ],
})
export class WorkerModule {}
