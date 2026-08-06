import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { Logger } from '@nestjs/common';
import { WorkerModule } from './worker.module';

// 워커 프로세스 엔트리 — HTTP 없이 애플리케이션 컨텍스트만 띄운다.
// BullMQ 워커의 Redis 연결과 @Interval 타이머가 프로세스를 살아있게 유지한다.
async function bootstrap() {
  const app = await NestFactory.createApplicationContext(WorkerModule);
  app.enableShutdownHooks();
  Logger.log('Worker process up (processors + scheduler)', 'Bootstrap');
}
bootstrap();
