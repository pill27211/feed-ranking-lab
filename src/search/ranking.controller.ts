import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { SearchService } from './search.service';

// 라이브 대시보드가 폴링하는 엔드포인트 — ZSET 실시간 점수 + 게시글 데이터.
@ApiTags('ranking')
@Controller('ranking')
export class RankingController {
  constructor(private readonly search: SearchService) {}

  @ApiOperation({ summary: '실시간 인기 랭킹 (ZSET 점수 포함)' })
  @ApiQuery({ name: 'label_index', required: false, description: '카테고리 0~4 (0: 전체)' })
  @ApiQuery({ name: 'limit', required: false, description: '가져올 개수 (기본 30, 최대 200) — 무한 스크롤용' })
  @Get()
  async get(@Query('label_index') labelIndex?: string, @Query('limit') limit?: string) {
    const lim = Math.min(Math.max(parseInt(limit ?? '30', 10) || 30, 1), 200);
    const posts = await this.search.liveRanking(parseInt(labelIndex ?? '0', 10) || 0, lim);
    return { success: true, posts };
  }
}
