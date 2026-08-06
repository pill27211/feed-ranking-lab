import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, Unique } from 'typeorm';

// 신고. (post_id, user_id) 유니크로 동일 유저의 중복 신고를 차단.
@Entity('post_reports')
@Unique('uq_report', ['post_id', 'user_id'])
export class PostReport {
  @PrimaryGeneratedColumn({ type: 'int' })
  report_id: number;

  @Column({ type: 'int' })
  post_id: number;

  @Column({ type: 'int' })
  user_id: number;

  @Column({ type: 'varchar', length: 100 })
  reason: string;

  @CreateDateColumn()
  created_at: Date;
}
