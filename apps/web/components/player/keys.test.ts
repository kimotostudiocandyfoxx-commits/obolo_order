import { describe, expect, it, vi } from 'vitest';
import { keyAction } from './useGestures';

describe('client 2026-12-06 (マウスとキーボードでも): the keys do what the fingers do', () => {
  it('← → previous / next, Esc closes, Space plays / pauses; nothing else', () => {
    const h = { onNext: vi.fn(), onPrev: vi.fn(), onClose: vi.fn(), onToggle: vi.fn() };
    keyAction('ArrowRight', h)?.();
    keyAction('ArrowLeft', h)?.();
    keyAction('Escape', h)?.();
    keyAction(' ', h)?.();
    expect(h.onNext).toHaveBeenCalledOnce();
    expect(h.onPrev).toHaveBeenCalledOnce();
    expect(h.onClose).toHaveBeenCalledOnce();
    expect(h.onToggle).toHaveBeenCalledOnce();
    expect(keyAction('a', h)).toBeNull();
    expect(keyAction('Enter', h)).toBeNull();
  });
  it('a screen without "next" lets the key go (the page keeps it)', () => {
    expect(keyAction('ArrowRight', { onClose: () => undefined })).toBeNull();
    expect(keyAction(' ', { onTap: () => undefined })).toBeNull();
  });
});
