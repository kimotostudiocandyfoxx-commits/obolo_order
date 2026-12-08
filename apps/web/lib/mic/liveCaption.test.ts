import { describe, expect, it } from 'vitest';
import { liveCaptionAllowed } from './liveCaption';

const env = (os: string, inApp = false) => ({ os, browser: 'other', inApp, standalone: false }) as never;

describe('live words beside the ダチ recorder (client 2026-12-08)', () => {
  it('runs on Android and the desktop with a recogniser', () => {
    expect(liveCaptionAllowed(env('android'), true)).toBe(true);
    expect(liveCaptionAllowed(env('other'), true)).toBe(true);
  });
  it('never on iPhone / iPad (two captures silence each other), in an in-app browser, or with no recogniser', () => {
    expect(liveCaptionAllowed(env('ios'), true)).toBe(false);
    expect(liveCaptionAllowed(env('android', true), true)).toBe(false);
    expect(liveCaptionAllowed(env('android'), false)).toBe(false);
  });
});
