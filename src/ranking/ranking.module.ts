import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UserPost } from '../entities/user-post.entity';
import { PostComment } from '../entities/post-comment.entity';
import { RankingService } from './ranking.service';

// 점수 SSOT 서비스만 제공하는 모듈. 워커 프로세스의 여러 프로세서가 이 서비스를 주입받는다.
@Module({
  imports: [TypeOrmModule.forFeature([UserPost, PostComment])],
  providers: [RankingService],
  exports: [RankingService],
})
export class RankingModule {}
