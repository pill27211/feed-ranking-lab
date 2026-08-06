import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule } from '@nestjs/bullmq';
import { UserPost } from '../entities/user-post.entity';
import { PostLike } from '../entities/post-like.entity';
import { PostReport } from '../entities/post-report.entity';
import { RankingModule } from './ranking.module';
import { PostProcessor } from './post.processor';
import { MicroBatchService } from './micro-batch.service';

// [워커 프로세스 전용] 좋아요·댓글·신고 소비 + 10초 마이크로배치.
@Module({
  imports: [
    RankingModule,
    TypeOrmModule.forFeature([UserPost, PostLike, PostReport]),
    BullModule.registerQueue({ name: 'postQueue' }),
  ],
  providers: [PostProcessor, MicroBatchService],
})
export class PostWorkerModule {}
