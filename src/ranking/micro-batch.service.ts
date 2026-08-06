import { Inject, Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import Redis from 'ioredis';
import { REDIS } from '../redis/redis.module';
import { RankingService } from './ranking.service';

// 마이크로배치: 버퍼(dirty_posts:ranking)에 모인 게시글을 주기적으로 일괄 랭킹 갱신.
// @Interval 데코레이터가 Express 버전의 setInterval을 대체한다.
// 다중 인스턴스가 떠도 분산 락으로 한 곳만 실행한다.
@Injectable()
export class MicroBatchService {
  private readonly logger = new Logger(MicroBatchService.name);
  private static readonly LOCK_KEY = 'lock:dirty_posts_batch';

  constructor(
    private readonly ranking: RankingService,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  @Interval('ranking-micro-batch', 10000) // 10초 주기
  async run(): Promise<void> {
    try {
      const lock = await this.redis.set(MicroBatchService.LOCK_KEY, '1', 'EX', 15, 'NX');
      if (!lock) return; // 다른 인스턴스가 처리 중 → 스킵

      const ids = await this.redis.spop('dirty_posts:ranking', 100);
      if (ids && ids.length > 0) {
        for (const id of ids) {
          await this.ranking.updateTrendingRank(parseInt(id, 10));
        }
        this.logger.log(`⏱️  micro-batch: refreshed ${ids.length} posts`);
      }
    } catch (err) {
      this.logger.error(`micro-batch error: ${(err as Error).message}`);
    } finally {
      await this.redis.del(MicroBatchService.LOCK_KEY); // 좀비 락 방지: 무조건 해제
    }
  }
}
