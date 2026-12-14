'use client';

import { useEffect, useRef, type CSSProperties } from 'react';
import { CAP, capWidth, spriteAspect, spriteUrl, type SpriteName } from '@/lib/brushui/sprites';

/**
 * One brush stroke laid along a box as its background (client 2026-12-14: UI を筆のタッチで). The stroke's two ends keep
 * their painted shape (scaled by the height only), the middle stretches along its length only — never squashed, never a
 * straight cut (client 2026-12-13: 引き伸ばさない). Drawn once into a small canvas, tinted by `colour` (no filter).
 * The box must have a known height (`h`, px) — the stroke follows it.
 */
const mask = (url: string, size: string, pos: string): CSSProperties => ({
  WebkitMaskImage: `url(${url})`,
  maskImage: `url(${url})`,
  WebkitMaskSize: size,
  maskSize: size,
  WebkitMaskPosition: pos,
  maskPosition: pos,
  WebkitMaskRepeat: 'no-repeat',
  maskRepeat: 'no-repeat',
});

export function strokeLayers(sprite: SpriteName, h: number): { left: CSSProperties; mid: CSSProperties; right: CSSProperties } {
  const url = spriteUrl(sprite);
  const cw = capWidth(sprite, h);
  const full = h * spriteAspect(sprite);
  return {
    left: { position: 'absolute', top: 0, bottom: 0, left: 0, width: cw + 0.5, ...mask(url, `${full}px ${h}px`, 'left center') },
    // the middle shows the stroke's 18 %–82 % stretched along: size 1/(1−2·CAP) of the box, centred
    mid: { position: 'absolute', top: 0, bottom: 0, left: cw, right: cw, ...mask(url, `${100 / (1 - 2 * CAP)}% ${h}px`, 'center center') },
    right: { position: 'absolute', top: 0, bottom: 0, right: 0, width: cw + 0.5, ...mask(url, `${full}px ${h}px`, 'right center') },
  };
}

const images = new Map<string, Promise<HTMLImageElement>>();
function sprite(url: string): Promise<HTMLImageElement> {
  let p = images.get(url);
  if (!p) {
    p = new Promise((ok, no) => {
      const im = new Image();
      im.decoding = 'async';
      im.onload = () => ok(im);
      im.onerror = () => no(new Error(url));
      im.src = url;
    });
    images.set(url, p);
  }
  return p;
}

/**
 * Drawn into one small canvas (the three parts meet exactly: no seam where the ends join the middle), redrawn only when
 * the box's width changes. The canvas buffer is at most 2× CSS px.
 */
export function InkStroke({ sprite: name, h, colour, opacity = 1, flip = false, className, style }: { sprite: SpriteName; h: number; colour: string; opacity?: number; flip?: boolean; className?: string; style?: CSSProperties }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    let alive = true;
    let w = 0;
    const draw = (img: HTMLImageElement) => {
      const box = c.getBoundingClientRect();
      const cssW = c.offsetWidth || box.width;
      if (!alive || cssW < 1 || Math.abs(cssW - w) < 0.5) return;
      w = cssW;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      c.width = Math.max(1, Math.round(cssW * dpr));
      c.height = Math.max(1, Math.round(h * dpr));
      const g = c.getContext('2d');
      if (!g) return;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, cssW, h);
      const sw = img.naturalWidth;
      const sh = img.naturalHeight;
      const capSrc = sw * CAP;
      const cap = Math.min(cssW / 2, (h * sw * CAP) / sh);
      g.drawImage(img, 0, 0, capSrc, sh, 0, 0, cap, h);
      if (cssW - 2 * cap > 0) g.drawImage(img, capSrc, 0, sw - 2 * capSrc, sh, cap - 0.25, 0, cssW - 2 * cap + 0.5, h);
      g.drawImage(img, sw - capSrc, 0, capSrc, sh, cssW - cap, 0, cap, h);
      g.globalCompositeOperation = 'source-in';
      g.fillStyle = colour;
      g.fillRect(0, 0, cssW, h);
      g.globalCompositeOperation = 'source-over';
    };
    let ro: ResizeObserver | null = null;
    void sprite(spriteUrl(name))
      .then((img) => {
        if (!alive) return;
        draw(img);
        ro = new ResizeObserver(() => draw(img));
        ro.observe(c);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
      ro?.disconnect();
    };
  }, [name, h, colour]);
  return (
    <canvas
      ref={ref}
      aria-hidden
      className={className}
      style={{ position: 'absolute', left: 0, top: '50%', width: '100%', height: h, marginTop: -h / 2, opacity, pointerEvents: 'none', transform: flip ? 'scaleX(-1)' : undefined, ...style }}
    />
  );
}

/** a single stroke at its own shape (an ink blot behind an icon, a star of the splash): uniform scale only */
export function InkSprite({ sprite, w, colour, opacity = 1, style, className }: { sprite: SpriteName; w: number; colour: string; opacity?: number; style?: CSSProperties; className?: string }) {
  const h = w / spriteAspect(sprite);
  return <span aria-hidden className={className} style={{ display: 'block', width: w, height: h, background: colour, opacity, pointerEvents: 'none', ...mask(spriteUrl(sprite), '100% 100%', 'center'), ...style }} />;
}
