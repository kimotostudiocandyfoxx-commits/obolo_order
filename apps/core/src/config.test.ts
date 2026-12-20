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
});
