import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsInt, IsNotEmpty, IsOptional, IsString, Min } from 'class-validator';

export class CreatePostDto {
  @ApiProperty({ example: 1, description: '작성자 user_id' })
  @IsInt()
  @Min(1)
  user_id: number;

  @ApiProperty({ example: '제주 게스트하우스 동행 구해요', description: '게시글 본문' })
  @IsString()
  @IsNotEmpty()
  content: string;

  @ApiPropertyOptional({ example: 1, description: '카테고리(0: 없음, 1~4)' })
  @IsOptional()
  @IsInt()
  label_index?: number;
}

export class LikeDto {
  @ApiProperty({ example: 42, description: '좋아요 누른 user_id' })
  @IsInt()
  @Min(1)
  user_id: number;

  @ApiProperty({ example: 1, enum: [0, 1], description: '1: 좋아요, 0: 취소' })
  @IsIn([0, 1])
  like_flag: number;
}

export class CommentDto {
  @ApiProperty({ example: 42, description: '작성자 user_id' })
  @IsInt()
  @Min(1)
  user_id: number;

  @ApiProperty({ example: '저요 저요!', description: '댓글 본문' })
  @IsString()
  @IsNotEmpty()
  content: string;
}

export class ReportDto {
  @ApiProperty({ example: 99, description: '신고자 user_id' })
  @IsInt()
  @Min(1)
  user_id: number;

  @ApiProperty({ example: 'spam', description: '신고 사유' })
  @IsString()
  @IsNotEmpty()
  reason: string;
}
