import { Controller, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { SyncService } from './sync.service';

// 심야 동기화 수동 트리거(데모용). 실제로는 04:00 크론이 넣는다.
@ApiTags('admin')
@Controller('admin')
export class SyncController {
  constructor(private readonly sync: SyncService) {}

  @ApiOperation({ summary: '심야 동기화 즉시 트리거 (데모용, 평소엔 04:00 크론)' })
  @Post('sync')
  async trigger() {
    await this.sync.enqueueSync();
    return { success: true, message: 'sync job queued' };
  }
}
