import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Inject, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Job } from 'bullmq';
import Redis from 'ioredis';
import { UserPost } from '../entities/user-post.entity';
import { REDIS } from '../redis/redis.module';
import { RankingService } from '../ranking/ranking.service';

// dailyQueue 소비자: 심야 동기화.
// Redis 버퍼 조회수를 DB touch_count에 영구화하고,
// '실시간과 동일한 산식'(RankingService.calculatePopularScore)으로 trending_score를 갱신한다.
@Processor('dailyQueue', { concurrency: 5 })
export class SyncProcessor extends WorkerHost {
  private readonly logger = new Logger(SyncProcessor.name);

  constructor(
    private readonly ranking: RankingService,
    @InjectRepository(UserPost) private readonly posts: Repository<UserPost>,
    @Inject(REDIS) private readonly redis: Redis,
  ) {
    super();
  }

  async process(job: Job): Promise<void> {
    if (job.data.type !== 'sync_post_touch_counts') return;
    this.logger.log('nightly sync start');

    // 1) SCAN으로 논블로킹 순회하며 버퍼 키 수집(KEYS 금지).
    let cursor = '0';
    const targets: { key: string; postId: number; count: number }[] = [];
    do {
      const [next, keys] = await this.redis.scan(cursor, 'MATCH', 'post_touch_count:*', 'COUNT', 100);
      cursor = next;
      for (const key of keys) {
        const count = parseInt((await this.redis.get(key)) || '0', 10);
        if (count > 0) targets.push({ key, postId: parseInt(key.split(':')[1], 10), count });
        else await this.redis.del(key);
      }
    } while (cursor !== '0');

    // 2) 100개 청크로 끊어 락 경합 최소화.
    let success = 0;
    const CHUNK = 100;
    for (let i = 0; i < targets.length; i += CHUNK) {
      const chunk = targets.slice(i, i + CHUNK);
      const ids = chunk.map((t) => t.postId);
      if (ids.length === 0) continue;

      const rows: UserPost[] = await this.posts
        .createQueryBuilder('p')
        .where('p.post_id IN (:...ids)', { ids })
        .getMany();
      const byId = new Map(rows.map((p) => [p.post_id, p]));

      await Promise.all(
        chunk.map(async (t) => {
          const post = byId.get(t.postId);
          if (!post) return; // 이미 삭제된 글

          let uniqueCommenters = await this.redis.scard(`post_unique_commenters:${t.postId}`);
          if (!uniqueCommenters) uniqueCommenters = post.comment_count;

          const totalTouch = post.touch_count + t.count;

          // 실시간(PostProcessor)과 완전히 동일한 산식 — SSOT 메서드를 그대로 재실행.
          const finalScore = this.ranking.calculatePopularScore(
            post.like_count,
            uniqueCommenters,
            totalTouch,
            post.report_count,
            post.created_at,
          );

          await this.posts.update({ post_id: t.postId }, { touch_count: totalTouch, trending_score: finalScore });
          await this.redis.del(t.key); // 동기화 완료 버퍼 키 삭제
          success++;
        }),
      );
    }

    this.logger.log(`nightly sync done: ${success}/${targets.length} posts synced`);
  }
}
