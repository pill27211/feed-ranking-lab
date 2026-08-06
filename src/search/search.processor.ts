import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Inject } from '@nestjs/common';
import { Job } from 'bullmq';
import Redis from 'ioredis';
import { REDIS } from '../redis/redis.module';

// searchQueue 소비자: 토큰별 역색인 ZSET(score = 작성시각)을 관리.
@Processor('searchQueue', { concurrency: 5 })
export class SearchProcessor extends WorkerHost {
  constructor(@Inject(REDIS) private readonly redis: Redis) {
    super();
  }

  private tokenize(text: string): string[] {
    if (!text) return [];
    return text
      .split(/\s+/)
      .map((w) => w.replace(/[^\w가-힣]/g, ''))
      .filter((w) => w.length >= 2);
  }

  async process(job: Job): Promise<void> {
    const { type, post_id, content, old_content, created_at } = job.data;
    if (!post_id) return;

    const ts = new Date(created_at).getTime();
    const score = Number.isNaN(ts) ? Date.now() : ts;
    const value = String(post_id);

    if (type === 'index') {
      const tokens = this.tokenize(content);
      await Promise.all(tokens.map((t) => this.redis.zadd(`search:index:${t}`, score, value)));
    } else if (type === 'delete') {
      const tokens = this.tokenize(content);
      await Promise.all(tokens.map((t) => this.redis.zrem(`search:index:${t}`, value)));
    } else if (type === 'update') {
      // 기존 토큰 - 새 토큰의 차집합만 제거하고, 새 토큰은 갱신/추가.
      const oldSet = new Set(this.tokenize(old_content || ''));
      const newSet = new Set(this.tokenize(content || ''));
      const toRemove = [...oldSet].filter((t) => !newSet.has(t));
      await Promise.all(toRemove.map((t) => this.redis.zrem(`search:index:${t}`, value)));
      await Promise.all([...newSet].map((t) => this.redis.zadd(`search:index:${t}`, score, value)));
    }
  }
}
