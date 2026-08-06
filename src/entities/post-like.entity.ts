import { CreateDateColumn, Entity, PrimaryColumn } from 'typeorm';

// 좋아요. (post_id, user_id) 복합 PK로 중복 좋아요를 DB 레벨에서 차단.
@Entity('post_likes')
export class PostLike {
  @PrimaryColumn({ type: 'int' })
  post_id: number;

  @PrimaryColumn({ type: 'int' })
  user_id: number;

  @CreateDateColumn()
  created_at: Date;
}
