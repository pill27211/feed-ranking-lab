import { Inject, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import Redis from 'ioredis';
import { UserPost } from '../entities/user-post.entity';
import { PostComment } from '../entities/post-comment.entity';
import { REDIS } from '../redis/redis.module';

// ============================================================================
// 트렌딩 점수 — Single Source of Truth
// 실시간(PostProcessor)과 심야 배치(SyncProcessor)가 '반드시' 같은 산식을 써야 하므로
// 이 Provider 한 곳에만 두고 양쪽에 주입한다.
// (실서비스에선 이 수식이 두 워커에 복붙돼 신고 페널티가 미세하게 어긋난 적이 있어 모듈로 통일했다.)
// ============================================================================

const WEIGHT_LIKE = 3;
const WEIGHT_COMMENT = 5;
const WEIGHT_TOUCH = 1;

// 신고 페널티: 베이지안 라플라스 스무딩(분모에 가상 정상 조회수 α를 더해 '좌표찍기' 희석).
const SMOOTHING_ALPHA = 100;
// 악성 신고 비율 15% 도달 시 페널티 1.0(완전 차단) (0.15 * 6.666 ≈ 1.0).
const PENALTY_MULTIPLIER = 6.666;
// Cold-start: 참여 3점 미만이면 감점(순수 새 글의 무조건 최상단 진입 방지).
const COLD_START_THRESHOLD = 3;
// 시간 가중치: 12시간마다 감쇠 한 단계.
const TIME_DIVISOR = 43200;
const BASE_EPOCH = 1704067200; // 2024-01-01 00:00:00 UTC

@Injectable()
export class RankingService {
  constructor(
    @InjectRepository(UserPost) private readonly posts: Repository<UserPost>,
    @InjectRepository(PostComment) private readonly comments: Repository<PostComment>,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  // 순수 함수. 어디서 불려도 같은 입력 → 같은 점수.
  calculatePopularScore(
    likeCount: number,
    uniqueCommenters: number,
    touchCount: number,
    reportCount: number,
    createdAt: Date | string | number,
  ): number {
    const engagement =
      likeCount * WEIGHT_LIKE + uniqueCommenters * WEIGHT_COMMENT + touchCount * WEIGHT_TOUCH;

    const reportRatio = reportCount / (touchCount + SMOOTHING_ALPHA);
    const penaltyFactor = Math.min(1.0, reportRatio * PENALTY_MULTIPLIER);
    const netEngagement = Math.max(1, engagement * (1 - penaltyFactor));

    let order = Math.log10(netEngagement);
    if (netEngagement < COLD_START_THRESHOLD) order -= 1.0;

    const seconds = Math.floor(new Date(createdAt).getTime() / 1000);
    const score = order + (seconds - BASE_EPOCH) / TIME_DIVISOR;

    return Math.round(score * 1e7) / 1e7;
  }

  // 한 게시글의 최신 점수를 계산해 Redis ZSET(실시간 랭킹)을 갱신한다.
  async updateTrendingRank(postId: number): Promise<number | null> {
    const post = await this.posts.findOne({ where: { post_id: postId, is_deleted: 0 } });
    if (!post) return null;

    // 랭킹 점수는 comment_count가 아니라 '고유 댓글 작성자 수'로 계산한다(도배 방지).
    let uniqueCommenters = await this.redis.scard(`post_unique_commenters:${postId}`);
    if (uniqueCommenters === 0 && post.comment_count > 0) {
      // 캐시 유실 시 DB 실측으로 폴백(점수 튐 방지).
      const raw = await this.comments
        .createQueryBuilder('c')
        .select('COUNT(DISTINCT c.user_id)', 'cnt')
        .where('c.post_id = :postId AND c.is_deleted = 0', { postId })
        .getRawOne<{ cnt: string }>();
      uniqueCommenters = parseInt(raw?.cnt ?? '0', 10);
    }

    // 아직 DB에 반영 안 된 Redis 버퍼 조회수를 합산.
    const bufferedTouch = parseInt((await this.redis.get(`post_touch_count:${postId}`)) || '0', 10);
    const totalTouch = post.touch_count + bufferedTouch;

    const newScore = this.calculatePopularScore(
      post.like_count,
      uniqueCommenters,
      totalTouch,
      post.report_count,
      post.created_at,
    );

    // 전체 ZSET 갱신 후 Top-1000만 남기고 방출(메모리 상한).
    await this.redis.zadd('ranking:popular_posts:0', newScore, String(postId));
    await this.redis.zremrangebyrank('ranking:popular_posts:0', 0, -1001);

    // 카테고리별 ZSET도 동일하게 유지.
    if (post.label_index > 0) {
      await this.redis.zadd(`ranking:popular_posts:${post.label_index}`, newScore, String(postId));
      await this.redis.zremrangebyrank(`ranking:popular_posts:${post.label_index}`, 0, -1001);
    }

    return newScore;
  }
}
