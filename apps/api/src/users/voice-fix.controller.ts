import { Body, Controller, Get, HttpCode, Post, Put, UseGuards } from '@nestjs/common';
import { VoiceFixAiBody, VoiceFixPairsBody } from '@obolo/shared';
import { AuthGuard, UserId } from '../auth/auth.guard';
import { parseBody } from '../common/validate';
import { VoiceFixService } from './voice-fix.service';

/** client 2026-12-10: the mic's mendings (shared/voiceFix.ts) — the learned pairs, and the AI only when asked */
@Controller('me')
@UseGuards(AuthGuard)
export class VoiceFixController {
  constructor(private readonly fixes: VoiceFixService) {}

  @Get('voice-fixes')
  pairs(@UserId() userId: string) {
    return this.fixes.pairs(userId);
  }

  @Put('voice-fixes')
  save(@UserId() userId: string, @Body() body: unknown) {
    return this.fixes.save(userId, parseBody(VoiceFixPairsBody, body).pairs);
  }

  @Post('voice-fix/ai')
  @HttpCode(200)
  ai(@UserId() userId: string, @Body() body: unknown) {
    return this.fixes.ai(userId, parseBody(VoiceFixAiBody, body));
  }
}
