import { Injectable } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';

@Injectable()
export class SyncService {
  constructor(@InjectQueue('dailyQueue') private readonly dailyQueue: Queue) {}

  // 심야 동기화 작업을 큐에 넣는다. 크론과 수동 트리거(POST /admin/sync)가 공유.
  async enqueueSync(): Promise<void> {
    await this.dailyQueue.add(
      'sync_post_touch_counts',
      { type: 'sync_post_touch_counts' },
      { removeOnComplete: true, removeOnFail: true },
    );
  }
}
