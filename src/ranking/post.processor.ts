import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Job } from 'bullmq';
import { UserPost } from '../entities/user-post.entity';
import { PostLike } from '../entities/post-like.entity';
import { PostReport } from '../entities/post-report.entity';
import { RankingService } from './ranking.service';

// postQueue 소비자: 좋아요·댓글·신고의 실제 DB 반영과 랭킹 갱신.
// @Processor 데코레이터 하나로 BullMQ 워커가 된다 (Express 버전의 new Worker(...) 대체).
@Processor('postQueue', { concurrency: 10 })
export class PostProcessor extends WorkerHost {
  private readonly logger = new Logger(PostProcessor.name);

  constructor(
    private readonly ranking: RankingService,
    @InjectRepository(UserPost) private readonly posts: Repository<UserPost>,
    @InjectRepository(PostLike) private readonly likes: Repository<PostLike>,
    @InjectRepository(PostReport) private readonly reports: Repository<PostReport>,
  ) {
    super();
  }

  async process(job: Job): Promise<void> {
    const { action, data } = job.data;

    if (action === 'set_post_like') {
      await this.handleLike(data);
    } else if (action === 'process_new_comment') {
      await this.handleComment(data);
    } else if (action === 'report_post') {
      await this.handleReport(data);
    }
  }

  private async handleLike(data: { user_id: number; post_id: number; like_flag: number }) {
    const { user_id, post_id, like_flag } = data;

    const existing = await this.likes.findOne({ where: { post_id, user_id } });

    if (Number(like_flag) && !existing) {
      await this.likes.insert({ post_id, user_id });
      await this.posts.increment({ post_id }, 'like_count', 1);
    } else if (!Number(like_flag) && existing) {
      await this.likes.delete({ post_id, user_id });
      // GREATEST로 음수 방지 (TypeORM decrement는 clamp를 안 하므로 raw 사용).
      await this.posts.query('UPDATE user_posts SET like_count = GREATEST(like_count - 1, 0) WHERE post_id = ?', [post_id]);
    }

    const score = await this.ranking.updateTrendingRank(post_id);
    if (score !== null) this.logger.log(`❤️  like post=${post_id} → score=${score}`);
  }

  private async handleComment(data: { post_id: number }) {
    const { post_id } = data;
    await this.posts.increment({ post_id }, 'comment_count', 1);
    // (실서비스에선 여기서 댓글 알림도 발송한다 — 데모에선 생략)
    const score = await this.ranking.updateTrendingRank(post_id);
    if (score !== null) this.logger.log(`💬 comment post=${post_id} → score=${score}`);
  }

  private async handleReport(data: { post_id: number; user_id: number; reason: string }) {
    const { post_id, user_id, reason } = data;

    // 동일 유저 중복 신고는 UNIQUE 제약으로 무시(INSERT IGNORE).
    const result = await this.reports
      .createQueryBuilder()
      .insert()
      .values({ post_id, user_id, reason })
      .orIgnore()
      .execute();

    const inserted = (result.raw as { affectedRows?: number })?.affectedRows ?? 0;
    if (inserted > 0) {
      // 멱등 동기화: 누적값을 믿지 않고 매번 COUNT(*)로 report_count를 덮어쓴다.
      await this.posts.query(
        'UPDATE user_posts SET report_count = (SELECT COUNT(*) FROM post_reports WHERE post_id = ?) WHERE post_id = ?',
        [post_id, post_id],
      );
      const score = await this.ranking.updateTrendingRank(post_id);
      if (score !== null) this.logger.log(`🚨 report post=${post_id} → score=${score} (penalty applied)`);
    }
  }
}
