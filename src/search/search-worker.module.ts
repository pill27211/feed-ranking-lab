import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { SearchProcessor } from './search.processor';

// [워커 프로세스 전용] 역색인 인덱싱 소비.
@Module({
  imports: [BullModule.registerQueue({ name: 'searchQueue' })],
  providers: [SearchProcessor],
})
export class SearchWorkerModule {}
