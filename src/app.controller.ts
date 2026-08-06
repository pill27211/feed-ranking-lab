import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';

// 헬스체크 — 컨테이너/로드밸런서 probe 및 데모 편의용.
@ApiTags('health')
@Controller()
export class AppController {
  @ApiOperation({ summary: '헬스체크' })
  @Get('health')
  health() {
    return { ok: true };
  }
}
