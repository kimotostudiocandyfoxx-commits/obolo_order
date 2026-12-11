import { Body, Controller, Get, HttpCode, Inject, Post, Req, UseGuards } from '@nestjs/common';
import { HalfCompassBody, HalfSeedBody, HalfSongBody, HalfSpeakBody } from '@obolo/shared';
import type { Request } from 'express';
import { AuthGuard, UserId } from '../auth/auth.guard';
import { rateLimit } from '../common/rate-limit';
import { parseBody } from '../common/validate';
import type { KvStore } from '../infra/kv';
import { KV } from '../infra/tokens';
import { HalfSoundService } from './half-sound.service';

const origin = (req: Request) => `${req.protocol}://${req.get('host')}`;

/**
 * 半月編 H3 / H4 (story P06): the 中級 voice (the three seeds, the kororin read with a feeling) and song (the compass, a
 * 20-second song at BPM 135) — each making once while its step is open, charged as usual (HalfSoundService).
 */
@Controller('me/half')
@UseGuards(AuthGuard)
export class HalfSoundController {
  constructor(
    private readonly sound: HalfSoundService,
    @Inject(KV) private readonly kv: KvStore,
  ) {}

  /** the seeds kept so far (cards read per colour; none → the colour is grey) */
  @Get('seeds')
  seeds(@UserId() userId: string) {
    return this.sound.seeds(userId);
  }

  /** HALF-S002: one read card of a seed */
  @Post('seed')
  @HttpCode(200)
  async seed(@UserId() userId: string, @Body() body: unknown, @Req() req: Request) {
    await rateLimit(this.kv, `half-seed:${userId}`, 60, 3600);
    return this.sound.seed(userId, parseBody(HalfSeedBody, body), origin(req));
  }

  /** HALF-S002: the kororin read in a seed's voice with a feeling */
  @Post('voice')
  @HttpCode(200)
  async voice(@UserId() userId: string, @Body() body: unknown, @Req() req: Request) {
    await rateLimit(this.kv, `half-make:${userId}`, 12, 3600);
    return this.sound.speak(userId, parseBody(HalfSpeakBody, body), origin(req));
  }

  /** HALF-S004: the compass — a loved song's four words */
  @Post('compass')
  @HttpCode(200)
  async compass(@UserId() userId: string, @Body() body: unknown) {
    await rateLimit(this.kv, `half-compass:${userId}`, 20, 3600);
    return this.sound.compass(userId, parseBody(HalfCompassBody, body));
  }

  /** HALF-S004: the 中級 song (20 s, BPM 135) */
  @Post('song')
  @HttpCode(200)
  async song(@UserId() userId: string, @Body() body: unknown, @Req() req: Request) {
    await rateLimit(this.kv, `half-make:${userId}`, 12, 3600);
    return this.sound.song(userId, parseBody(HalfSongBody, body), origin(req));
  }
}
