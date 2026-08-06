import { Inject, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import Redis from 'ioredis';
import { UserPost } from '../entities/user-post.entity';
import { REDIS } from '../redis/redis.module';

const LIMIT = 20;

export interface SearchQuery {
  q?: string;
  sort?: string;
  label_index?: number;
  page?: number;
}

@Injectable()
export class SearchService {
  constructor(
    @InjectRepository(UserPost) private readonly posts: Repository<UserPost>,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  private tokenize(q: string): string[] {
    return q
      .split(/\s+/)
      .map((w) => w.replace(/[^\w가-힣]/g, ''))
      .filter((w) => w.length >= 2)
      .slice(0, 5);
  }

  async search(params: SearchQuery) {
    const q = params.q;
    const sort = params.sort ?? 'popular';
    const labelIndex = params.label_index ?? 0;
    const page = params.page ?? 0;
    const startIdx = page * LIMIT;

    // CASE A: 검색어 있음 → 역색인 ZSET들을 ZINTERSTORE로 교집합.
    if (q && q.trim().length > 0) {
      const tokens = this.tokenize(q);
      if (tokens.length === 0) return { posts: [], page };

      let resultKey = `search:index:${tokens[0]}`;
      let isTemp = false;
      for (let i = 1; i < tokens.length; i++) {
        const tempKey = `search:temp:${Date.now()}:${Math.random().toString(36).slice(2)}`;
        await this.redis.zinterstore(tempKey, 2, resultKey, `search:index:${tokens[i]}`);
        if (isTemp) await this.redis.del(resultKey);
        resultKey = tempKey;
        isTemp = true;
      }

      const ids = await this.redis.zrevrange(resultKey, 0, 499);
      if (isTemp) await this.redis.del(resultKey);
      if (ids.length === 0) return { posts: [], page };

      const rows = await this.posts.find({
        where: { post_id: In(ids.map((n) => parseInt(n, 10))), is_deleted: 0 },
      });
      const sorted =
        sort === 'popular'
          ? rows.sort((a, b) => b.trending_score - a.trending_score || b.post_id - a.post_id)
          : rows.sort((a, b) => b.post_id - a.post_id);
      return { posts: sorted, page };
    }

    // CASE B: 검색어 없음 + 인기순 → ZSET Top-1000에서 슬라이스.
    if (sort === 'popular') {
      const cacheKey = `ranking:popular_posts:${labelIndex}`;
      const endIdx = startIdx + LIMIT - 1;

      if (endIdx < 1000) {
        const cachedIds = await this.redis.zrevrange(cacheKey, startIdx, endIdx);
        if (cachedIds.length > 0) {
          const rows = await this.posts.find({
            where: { post_id: In(cachedIds.map((n) => parseInt(n, 10))), is_deleted: 0 },
          });
          // ZSET 순서 유지를 위해 애플리케이션 레벨 재정렬(ORDER BY FIELD 회피).
          const map = new Map(rows.map((p) => [String(p.post_id), p]));
          const posts = cachedIds.map((id) => map.get(id)).filter(Boolean);
          return { posts, page, source: 'zset' };
        }
      }

      // 폴백: Top-1000 밖·캐시 미스 → DB trending_score 인덱스.
      const qb = this.posts
        .createQueryBuilder('p')
        .where('p.is_deleted = 0');
      if (labelIndex > 0) qb.andWhere('p.label_index = :labelIndex', { labelIndex });
      const posts = await qb
        .orderBy('p.trending_score', 'DESC')
        .addOrderBy('p.post_id', 'DESC')
        .skip(startIdx)
        .take(LIMIT)
        .getMany();
      return { posts, page, source: 'db_fallback' };
    }

    // CASE C: 최신순.
    const qb = this.posts.createQueryBuilder('p').where('p.is_deleted = 0');
    if (labelIndex > 0) qb.andWhere('p.label_index = :labelIndex', { labelIndex });
    const posts = await qb.orderBy('p.post_id', 'DESC').skip(startIdx).take(LIMIT).getMany();
    return { posts, page };
  }

  // 라이브 랭킹: ZSET에서 '실시간 점수'까지 함께 반환한다(데모 대시보드용).
  // /search 와 달리 trending_score 컬럼(0일 수 있음)이 아니라 ZSET의 현재 점수를 실어준다.
  async liveRanking(labelIndex = 0, limit = 30) {
    const raw = await this.redis.zrevrange(`ranking:popular_posts:${labelIndex}`, 0, limit - 1, 'WITHSCORES');

    // ZSET 미스(재시작 등) → DB trending_score 폴백.
    if (raw.length === 0) {
      const qb = this.posts.createQueryBuilder('p').where('p.is_deleted = 0');
      if (labelIndex > 0) qb.andWhere('p.label_index = :labelIndex', { labelIndex });
      const rows = await qb.orderBy('p.trending_score', 'DESC').addOrderBy('p.post_id', 'DESC').take(limit).getMany();
      return rows.map((p, i) => ({ ...p, score: p.trending_score, rank: i + 1 }));
    }

    const idScores: { id: number; score: number }[] = [];
    for (let i = 0; i < raw.length; i += 2) {
      idScores.push({ id: parseInt(raw[i], 10), score: parseFloat(raw[i + 1]) });
    }
    const rows = await this.posts.find({
      where: { post_id: In(idScores.map((x) => x.id)), is_deleted: 0 },
    });
    const map = new Map(rows.map((p) => [p.post_id, p]));
    return idScores
      .map((x, i) => {
        const p = map.get(x.id);
        return p ? { ...p, score: Math.round(x.score * 100) / 100, rank: i + 1 } : null;
      })
      .filter(Boolean);
  }
}
