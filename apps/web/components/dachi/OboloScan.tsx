'use client';

import { oboloCardTokenOf } from '@obolo/shared';
import { useEffect, useRef, useState } from 'react';

type Detector = { detect(src: CanvasImageSource): Promise<{ rawValue: string }[]> };
type DetectorCtor = { new (o: { formats: string[] }): Detector; getSupportedFormats?: () => Promise<string[]> };

/** the browser's own BarcodeDetector when it reads QR codes (Chrome on Android, Safari 17+ behind its flag…), else null */
async function nativeDetector(): Promise<Detector | null> {
  const D = (globalThis as { BarcodeDetector?: DetectorCtor }).BarcodeDetector;
  if (!D) return null;
  try {
    const f = (await D.getSupportedFormats?.()) ?? ['qr_code'];
    return f.includes('qr_code') ? new D({ formats: ['qr_code'] }) : null;
  } catch {
    return null;
  }
}

/**
 * 〔スキャン〕 (client 2026-11-29): reads someone's オボロカード with the camera, in the app — BarcodeDetector where the
 * browser has it, else jsQR on the video's frames (loaded only then). A card read gives its token (`onCard`); anything
 * else is passed by. A phone's own camera opens the same card by its link (/dachi/<token>).
 */
export function OboloScan({ onCard, onClose }: { onCard: (token: string) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [err, setErr] = useState<string | null>(null);
  const [other, setOther] = useState(false);

  useEffect(() => {
    let live = true;
    let stream: MediaStream | null = null;
    let raf = 0;
    const cv = document.createElement('canvas');
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    void (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      } catch {
        if (live) setErr('カメラを使えませんでした。設定でカメラを許してから、もう一度');
        return;
      }
      const v = video.current;
      if (!live || !v) return stream.getTracks().forEach((t) => t.stop());
      v.srcObject = stream;
      await v.play().catch(() => undefined);
      const native = await nativeDetector();
      const jsqr = native ? null : (await import('jsqr')).default;
      let busy = false;
      const tick = async () => {
        if (!live) return;
        if (!busy && v.readyState >= 2 && v.videoWidth) {
          busy = true;
          let text: string | null = null;
          try {
            if (native) text = (await native.detect(v))[0]?.rawValue ?? null;
            else if (jsqr && ctx) {
              // a smaller frame is enough and keeps it quick
              const k = Math.min(1, 640 / Math.max(v.videoWidth, v.videoHeight));
              cv.width = Math.round(v.videoWidth * k);
              cv.height = Math.round(v.videoHeight * k);
              ctx.drawImage(v, 0, 0, cv.width, cv.height);
              const img = ctx.getImageData(0, 0, cv.width, cv.height);
              text = jsqr(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' })?.data ?? null;
            }
          } catch {
            /* the next frame */
          }
          busy = false;
          if (text) {
            const token = oboloCardTokenOf(text);
            if (token) {
              live = false;
              return onCard(token);
            }
            setOther(true);
          }
        }
        raf = requestAnimationFrame(() => void tick());
      };
      void tick();
    })();
    return () => {
      live = false;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [onCard]);

  return (
    <div className="fixed inset-0 z-[200] flex flex-col items-center justify-center bg-black/90 px-4 text-center text-[#f6ecd0]" data-testid="obolo-scan">
      <p className="text-[12px] tracking-[0.4em] text-[#d9b45a]">スキャン</p>
      <div className="relative mt-4 aspect-square w-[min(84vw,360px)] overflow-hidden rounded-full border-2 border-[#d9b45a]/70 shadow-[0_0_40px_rgba(217,180,90,0.3)]">
        <video ref={video} playsInline muted className="h-full w-full object-cover" />
      </div>
      <p className="mt-4 text-[14px] leading-relaxed">オボロカードのまるいコードを、円の中に入れてね</p>
      {other && <p className="mt-1 text-[12px] text-white/60">これは、オボロカードではないみたい</p>}
      {err && <p className="mt-2 text-[13px] text-rose-300">{err}</p>}
      <button onClick={onClose} className="mt-6 rounded-full bg-white/10 px-8 py-2.5 text-[14px]">
        とじる
      </button>
    </div>
  );
}
