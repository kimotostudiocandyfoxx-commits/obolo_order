import { Body, Controller, Headers, HttpCode, HttpStatus, Ip, Post } from '@nestjs/common';
import { apiError } from '../common/errors';
import { LOCALES, Locale, RequestCodeBody, ReviewLoginBody, VerifyCodeBody } from '@obolo/shared';
import { Inject } from '@nestjs/common';
import { rateLimit } from '../common/rate-limit';
import { parseBody } from '../common/validate';
import type { KvStore } from '../infra/kv';
import { KV } from '../infra/tokens';
import { AuthService } from './auth.service';

const pickLocale = (h?: string): Locale => {
  const l = (h ?? '').slice(0, 2).toLowerCase();
  return (LOCALES as readonly string[]).includes(l) ? (l as Locale) : 'ja';
};

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    @Inject(KV) private readonly kv: KvStore,
  ) {}

  @Post('request-code')
  @HttpCode(200)
  async requestCode(@Body() body: unknown, @Ip() ip: string, @Headers('accept-language') lang?: string) {
    const { email } = parseBody(RequestCodeBody, body);
    await rateLimit(this.kv, `code-ip:${ip}`, 20, 3600);
    await rateLimit(this.kv, `code-email:${email}`, 5, 900);
    return this.auth.requestCode(email, pickLocale(lang));
  }

  @Post('verify')
  @HttpCode(200)
  async verify(@Body() body: unknown, @Ip() ip: string, @Headers('accept-language') lang?: string) {
    const { email, code } = parseBody(VerifyCodeBody, body);
    await rateLimit(this.kv, `verify-ip:${ip}`, 60, 3600);
    void lang;
    return this.auth.verify(email, code);
  }

  /** the payment providers' review login (auth/reviewer.ts): 5 tries per 10 minutes per address, 30 an hour in all */
  @Post('review-login')
  @HttpCode(200)
  async reviewLogin(@Body() body: unknown, @Ip() ip: string) {
    if (!this.auth.reviewLoginOn) throw apiError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Not found');
    await rateLimit(this.kv, `review-ip:${ip}`, 5, 600);
    await rateLimit(this.kv, 'review-all', 30, 3600);
    const { username, password } = parseBody(ReviewLoginBody, body);
    return this.auth.reviewLogin(username, password);
  }

  @Post('logout')
  @HttpCode(204)
  async logout(@Headers('authorization') authz?: string) {
    const token = authz?.startsWith('Bearer ') ? authz.slice(7).trim() : '';
    if (token) await this.auth.logout(token);
  }
}
