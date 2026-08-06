import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

// 댓글. 랭킹 점수는 comment_count가 아니라 '고유 작성자 수'(Redis Set)로 계산하므로
// 여기서는 통계·본문만 유지한다.
@Entity('post_comments')
export class PostComment {
  @PrimaryGeneratedColumn({ type: 'int' })
  comment_id: number;

  @Index('idx_post')
  @Column({ type: 'int' })
  post_id: number;

  @Column({ type: 'int' })
  user_id: number;

  @Column({ type: 'text' })
  content: string;

  @Column({ type: 'tinyint', default: 0 })
  is_deleted: number;

  @CreateDateColumn()
  created_at: Date;
}
