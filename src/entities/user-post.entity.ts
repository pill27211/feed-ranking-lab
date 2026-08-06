import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

// 게시글 본체. 랭킹 집계 컬럼(like/comment/touch/report_count)과
// 심야 배치가 영구화하는 trending_score(Top-1000 밖 폴백 정렬 기준)를 가진다.
@Entity('user_posts')
@Index('idx_trending', ['is_deleted', 'trending_score'])
@Index('idx_label', ['label_index'])
export class UserPost {
  @PrimaryGeneratedColumn({ type: 'int' })
  post_id: number;

  @Column({ type: 'int' })
  user_id: number;

  @Column({ type: 'text' })
  content: string;

  @Column({ type: 'tinyint', default: 0 }) // 0: 없음, 1~4: 카테고리
  label_index: number;

  @Column({ type: 'int', default: 0 })
  like_count: number;

  @Column({ type: 'int', default: 0 })
  comment_count: number;

  @Column({ type: 'int', default: 0 }) // 심야 배치가 Redis 버퍼를 합산해 반영
  touch_count: number;

  @Column({ type: 'int', default: 0 })
  report_count: number;

  @Column({ type: 'double', default: 0 }) // Top-1000 밖 폴백 정렬 기준
  trending_score: number;

  @Column({ type: 'tinyint', default: 0 })
  is_deleted: number;

  @CreateDateColumn()
  created_at: Date;
}
