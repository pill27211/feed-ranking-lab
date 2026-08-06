import { Body, Controller, Get, Param, ParseIntPipe, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PostsService } from './posts.service';
import { CommentDto, CreatePostDto, LikeDto, ReportDto } from './dto/post.dto';

// 처리가 시작되는 지점. 라우터는 즉시 응답하고 무거운 일은 큐/마이크로배치로 위임한다.
@ApiTags('posts')
@Controller('posts')
export class PostsController {
  constructor(private readonly posts: PostsService) {}

  @ApiOperation({ summary: '게시글 생성 (작성 시 검색 인덱싱)' })
  @Post()
  async create(@Body() dto: CreatePostDto) {
    const post_id = await this.posts.create(dto);
    return { success: true, post_id };
  }

  @ApiOperation({ summary: '게시글 조회 + 터치 집계(HLL, user_id별 하루 1회)' })
  @Get(':id')
  async view(
    @Param('id', ParseIntPipe) id: number,
    @Query('user_id') userId?: string,
  ) {
    const post = await this.posts.view(id, parseInt(userId ?? '0', 10) || 0);
    return { success: true, post };
  }

  @ApiOperation({ summary: '좋아요 설정/취소 (큐 위임)' })
  @Post(':id/like')
  async like(@Param('id', ParseIntPipe) id: number, @Body() dto: LikeDto) {
    await this.posts.like(id, dto);
    return { success: true, message: 'queued' };
  }

  @ApiOperation({ summary: '댓글 작성 (본문 동기 저장 + 큐 위임)' })
  @Post(':id/comments')
  async comment(@Param('id', ParseIntPipe) id: number, @Body() dto: CommentDto) {
    const comment_id = await this.posts.comment(id, dto);
    return { success: true, comment_id };
  }

  @ApiOperation({ summary: '댓글 목록 조회 (상세 화면용)' })
  @Get(':id/comments')
  async listComments(@Param('id', ParseIntPipe) id: number) {
    const comments = await this.posts.listComments(id);
    return { success: true, comments };
  }

  @ApiOperation({ summary: '게시글 신고 (큐 위임 → 페널티 강등)' })
  @Post(':id/report')
  async report(@Param('id', ParseIntPipe) id: number, @Body() dto: ReportDto) {
    await this.posts.report(id, dto);
    return { success: true, message: 'queued' };
  }
}
