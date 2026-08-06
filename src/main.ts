import 'reflect-metadata';
import { join } from 'path';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { ValidationPipe, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { ApiModule } from './api.module';

// API 프로세스 엔트리 — HTTP 서버 + 라이브 대시보드 정적 페이지.
async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(ApiModule);
  app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true }));

  // public/ 를 루트(/)에 서빙 — localhost:3000 이 라이브 랭킹 대시보드가 된다.
  app.useStaticAssets(join(process.cwd(), 'public'));

  // Swagger(OpenAPI) — 실행 중인 앱이 /docs 에 인터랙티브 API 문서를 제공.
  const swaggerConfig = new DocumentBuilder()
    .setTitle('feed-ranking-lab API')
    .setDescription('여행하게(Align) 실시간 랭킹 시스템 데모 — 조회·좋아요·댓글·신고·검색·심야동기화')
    .setVersion('1.0')
    .build();
  SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, swaggerConfig));

  const port = parseInt(app.get(ConfigService).get<string>('PORT', '3000'), 10);
  await app.listen(port);

  Logger.log(`API server up on :${port} (docs: /docs)`, 'Bootstrap');
}
bootstrap();
