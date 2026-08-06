import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule } from '@nestjs/bullmq';
import { UserPost } from '../entities/user-post.entity';
import { PostComment } from '../entities/post-comment.entity';
import { PostsController } from './posts.controller';
import { PostsService } from './posts.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([UserPost, PostComment]),
    BullModule.registerQueue({ name: 'postQueue' }, { name: 'searchQueue' }),
  ],
  controllers: [PostsController],
  providers: [PostsService],
})
export class PostsModule {}
