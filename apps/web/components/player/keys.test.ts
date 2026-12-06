import { describe, expect, it, vi } from 'vitest';
import { hintForPointer, keyAction } from './useGestures';

describe('audit M5: a computer reads the hints in its own words', () => {
  it('the keys and the mouse, not the fingers', () => {
    expect(hintForPointer('下にスワイプで閉じる・ダブルタップで応援')).toBe('Esc で閉じる・ダブルクリックで応援');
    expect(hintForPointer('タップで操作・左右で次の番組・下にスワイプでもどる')).toBe('クリックで操作・← → で次の番組・Esc でもどる');
    expect(hintForPointer('上のバーを下にスワイプでもどる')).toBe('Esc でもどる');
    expect(hintForPointer('左右でページをめくる・タップで操作・2本指で文字の大きさ')).toBe('← → でページをめくる・クリックで操作・ホイールで文字の大きさ');
    expect(hintForPointer('← で海にもどれるよ')).toBe('← で海にもどれるよ');
  });
});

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
