import { Module } from '@nestjs/common';
import { InfraModule } from './infra.module';
import { AppController } from './app.controller';
import { PostsModule } from './posts/posts.module';
import { SearchModule } from './search/search.module';
import { SyncModule } from './sync/sync.module';

// API 프로세스의 컴포지션 루트 — HTTP 컨트롤러 + 큐 프로듀서만.
// 무거운 처리는 큐에 넣고 워커 프로세스가 소비한다.
@Module({
  imports: [InfraModule, PostsModule, SearchModule, SyncModule],
  controllers: [AppController],
})
export class ApiModule {}
