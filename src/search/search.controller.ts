import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { SearchService } from './search.service';

@ApiTags('search')
@Controller('search')
export class SearchController {
  constructor(private readonly search: SearchService) {}

  // q 있으면 역색인 교집합 검색, 없으면 ZSET Top-1000 인기 피드(미스 시 DB 폴백).
  @ApiOperation({ summary: '검색 / 인기 피드 (q 있으면 역색인 검색, 없으면 ZSET Top-1000)' })
  @ApiQuery({ name: 'q', required: false, description: '검색어(없으면 인기/최신 피드)' })
  @ApiQuery({ name: 'sort', required: false, enum: ['popular', 'latest'], description: '기본 popular' })
  @ApiQuery({ name: 'label_index', required: false, description: '카테고리 0~4' })
  @ApiQuery({ name: 'page', required: false, description: '페이지(0부터)' })
  @Get()
  async run(
    @Query('q') q?: string,
    @Query('sort') sort?: string,
    @Query('label_index') labelIndex?: string,
    @Query('page') page?: string,
  ) {
    const result = await this.search.search({
      q,
      sort,
      label_index: parseInt(labelIndex ?? '0', 10) || 0,
      page: parseInt(page ?? '0', 10) || 0,
    });
    return { success: true, ...result };
  }
}
