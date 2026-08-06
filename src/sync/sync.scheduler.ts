import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { SyncService } from './sync.service';

// 심야 동기화 크론. @Cron 데코레이터가 Express 버전의 node-cron을 대체한다.
// 데모에서는 POST /admin/sync 로 즉시 트리거할 수도 있다.
@Injectable()
export class SyncScheduler {
  private readonly logger = new Logger(SyncScheduler.name);

  constructor(private readonly sync: SyncService) {}

  @Cron('0 4 * * *') // 매일 04:00
  async nightly(): Promise<void> {
    this.logger.log('enqueue nightly sync');
    await this.sync.enqueueSync();
  }
}
