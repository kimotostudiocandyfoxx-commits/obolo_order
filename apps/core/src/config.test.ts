import { describe, expect, it } from 'vitest';
import { loadConfig } from './config';

const base = { DATABASE_URL: 'postgres://x' };
describe('config', () => {
  it('CORE_ENV is required (no default to real, no default to test)', () => {
    expect(() => loadConfig({ ...base })).toThrow(/CORE_ENV/);
  });
  it('dev auth only in the test environment', () => {
    expect(loadConfig({ ...base, CORE_ENV: 'test', CORE_DEV_AUTH: 'on' }).devAuth).toBe(true);
    expect(loadConfig({ ...base, CORE_ENV: 'test' }).devAuth).toBe(false);
    expect(() => loadConfig({ ...base, CORE_ENV: 'real', CORE_DEV_AUTH: 'on', OLD_API_URL: 'https://old.example' })).toThrow(/CORE_DEV_AUTH/);
  });
  it('the real environment needs the old API address', () => {
    expect(() => loadConfig({ ...base, CORE_ENV: 'real' })).toThrow(/OLD_API_URL/);
    expect(loadConfig({ ...base, CORE_ENV: 'real', OLD_API_URL: 'https://old.example' }).devAuth).toBe(false);
  });
  it('errors never print values', () => {
    try {
      loadConfig({ CORE_ENV: 'nope', DATABASE_URL: 'postgres://user:SECRETPW@h/db' });
    } catch (e) {
      expect(String(e)).not.toContain('SECRETPW');
    }
  });
  const r2 = { R2_ACCOUNT_ID: 'acct', R2_BUCKET: 'obolo-core-media', R2_ACCESS_KEY_ID: 'key-id', R2_SECRET_ACCESS_KEY: 'key-secret' };
  it('R2 settings: all four or none; the public base is required with them', () => {
    expect(loadConfig({ ...base, CORE_ENV: 'test' }).R2_BUCKET).toBeUndefined();
    expect(() => loadConfig({ ...base, CORE_ENV: 'test', R2_BUCKET: 'obolo-core-media' })).toThrow(/must all be set/);
    expect(() => loadConfig({ ...base, CORE_ENV: 'test', ...r2 })).toThrow(/MEDIA_PUBLIC_BASE/);
    expect(loadConfig({ ...base, CORE_ENV: 'test', ...r2, MEDIA_PUBLIC_BASE: 'https://media.example' }).R2_BUCKET).toBe('obolo-core-media');
  });
  it('the real figure generator needs the storage settings', () => {
    const fig = { ...base, CORE_ENV: 'test', FACE_FIGURE_ENABLED: 'true', FIGURE_GENERATOR: 'runware', RUNWARE_API_KEY: 'k'.repeat(12), FIGURE_ROBE_REF_PATH: '/app/x.webp' };
    expect(() => loadConfig(fig)).toThrow(/R2_/);
    expect(loadConfig({ ...fig, ...r2, MEDIA_PUBLIC_BASE: 'https://media.example' }).FIGURE_GENERATOR).toBe('runware');
  });
  it('the staging combination loads: invite-only sign-up, real mail, no dev auth, face flags off', () => {
    const c = loadConfig({ ...base, CORE_ENV: 'test', CORE_DEV_AUTH: 'off', AUTH_NATIVE_ENABLED: 'true', AUTH_SIGNUP_ENABLED: 'true', AUTH_PEPPER: 'p'.repeat(40), MAIL_REAL_ENABLED: 'true', MAIL_API_KEY: 're_key_123', MAIL_FROM: 'OBOLO ORDER <no-reply@mail.example>', TRUST_PROXY_HOPS: '1', ...r2, MEDIA_PUBLIC_BASE: 'https://media.example' });
    expect(c.devAuth).toBe(false);
    expect(c.FACE_PHOTO_ENABLED || c.FACE_FIGURE_ENABLED || c.LEGAL_GATE_L1_L12_PASSED).toBe(false);
    expect(c.TRUST_PROXY_HOPS).toBe(1);
  });
});
