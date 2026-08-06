import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Queue } from 'bullmq';
import Redis from 'ioredis';
import { UserPost } from '../entities/user-post.entity';
import { PostComment } from '../entities/post-comment.entity';
import { REDIS } from '../redis/redis.module';
import { CreatePostDto, CommentDto, LikeDto, ReportDto } from './dto/post.dto';

const JOB_OPTS = { removeOnComplete: true, removeOnFail: true };

@Injectable()
export class PostsService {
  constructor(
    @InjectRepository(UserPost) private readonly posts: Repository<UserPost>,
    @InjectRepository(PostComment) private readonly comments: Repository<PostComment>,
    @Inject(REDIS) private readonly redis: Redis,
    @InjectQueue('postQueue') private readonly postQueue: Queue,
    @InjectQueue('searchQueue') private readonly searchQueue: Queue,
  ) {}

  // KST(UTC+9) 기준 오늘 날짜 문자열. HLL 키의 일 단위 버킷.
  private kstDateString(): string {
    return new Date(Date.now() + 9 * 3600 * 1000).toISOString().split('T')[0];
  }

  private secondsUntilKstMidnight(): number {
    const kst = new Date(Date.now() + 9 * 3600 * 1000);
    const next = new Date(kst);
    next.setUTCHours(24, 0, 0, 0);
    return Math.floor((next.getTime() - kst.getTime()) / 1000);
  }

  // 게시글 생성(데모용). INSERT만 하고 인덱싱은 워커에, 첫 랭킹 반영은 마이크로배치에 위임.
  async create(dto: CreatePostDto): Promise<number> {
    const saved = await this.posts.save(
      this.posts.create({
        user_id: dto.user_id,
        content: dto.content,
        label_index: dto.label_index ?? 0,
      }),
    );

    await this.searchQueue.add(
      'index',
      { type: 'index', post_id: saved.post_id, content: dto.content, created_at: new Date().toISOString() },
      JOB_OPTS,
    );
    await this.redis.sadd('dirty_posts:ranking', saved.post_id);

    return saved.post_id;
  }

  // 조회 + 터치 집계. 오늘 이미 본 유저면 아무것도 안 하고, 첫 조회일 때만 Redis 버퍼에 누적.
  async view(postId: number, userId: number): Promise<UserPost> {
    const post = await this.posts.findOne({ where: { post_id: postId, is_deleted: 0 } });
    if (!post) throw new NotFoundException('게시글을 찾을 수 없습니다.');

    if (userId > 0) {
      const hllKey = `post_touch_hll:${postId}:${this.kstDateString()}`;
      const isNewTouch = await this.redis.pfadd(hllKey, String(userId));
      if (isNewTouch === 1) {
        await this.redis.expire(hllKey, this.secondsUntilKstMidnight());
        await this.redis.incr(`post_touch_count:${postId}`); // DB 대신 Redis 버퍼
        await this.redis.sadd('dirty_posts:ranking', postId); // 마이크로배치 대상 표시
      }
    }
    return post;
  }

  // 좋아요: 큐에 넣고 즉시 반환.
  async like(postId: number, dto: LikeDto): Promise<void> {
    await this.postQueue.add(
      'set_post_like',
      { action: 'set_post_like', data: { post_id: postId, user_id: dto.user_id, like_flag: dto.like_flag } },
      JOB_OPTS,
    );
  }

  // 댓글: 본문 INSERT만 동기 보장, 고유 작성자 Set 갱신, 나머지는 워커로.
  async comment(postId: number, dto: CommentDto): Promise<number> {
    const exists = await this.posts.findOne({ where: { post_id: postId, is_deleted: 0 } });
    if (!exists) throw new NotFoundException('게시글을 찾을 수 없습니다.');

    const saved = await this.comments.save(
      this.comments.create({ post_id: postId, user_id: dto.user_id, content: dto.content }),
    );

    // 랭킹 점수는 이 Set의 크기(고유 작성자 수)로 계산된다(도배 방지).
    await this.redis.sadd(`post_unique_commenters:${postId}`, String(dto.user_id));
    await this.redis.expire(`post_unique_commenters:${postId}`, 2592000); // 30일

    await this.postQueue.add(
      'process_new_comment',
      { action: 'process_new_comment', data: { post_id: postId, user_id: dto.user_id, content: dto.content } },
      JOB_OPTS,
    );

    return saved.comment_id;
  }

  // 신고: 큐에 넣고 즉시 반환.
  async report(postId: number, dto: ReportDto): Promise<void> {
    await this.postQueue.add(
      'report_post',
      { action: 'report_post', data: { post_id: postId, user_id: dto.user_id, reason: dto.reason } },
      JOB_OPTS,
    );
  }

  // 댓글 목록 (상세 화면용). 오래된 순으로.
  async listComments(postId: number) {
    return this.comments.find({
      where: { post_id: postId, is_deleted: 0 },
      order: { comment_id: 'ASC' },
      take: 100,
    });
  }
}
