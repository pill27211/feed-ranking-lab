import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UserPost } from '../entities/user-post.entity';
import { SearchController } from './search.controller';
import { RankingController } from './ranking.controller';
import { SearchService } from './search.service';

// [API 프로세스] 검색/인기 피드/라이브 랭킹 조회. 인덱싱 소비는 SearchWorkerModule(워커)가 담당.
@Module({
  imports: [TypeOrmModule.forFeature([UserPost])],
  controllers: [SearchController, RankingController],
  providers: [SearchService],
})
export class SearchModule {}
