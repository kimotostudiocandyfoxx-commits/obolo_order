'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * The live front camera for the photo mirror. Nothing is stored or uploaded: frames only live in the <video>; a shot is one canvas -> JPEG File handed to the caller (memory).
 * Tracks are stopped as soon as `active` goes false, after a shot, and on unmount. Denied / missing camera = status 'off' (the caller falls back to the file input).
 */
export type CamStatus = 'off' | 'asking' | 'live';
export function useCamera(active: boolean) {
  const [status, setStatus] = useState<CamStatus>('off');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setStatus('off');
  }, []);
  useEffect(() => {
    if (!active) { stop(); return; }
    const md = typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined;
    if (!md?.getUserMedia || (typeof window !== 'undefined' && !window.isSecureContext)) return;
    let gone = false;
    setStatus('asking');
    md.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 1280 } }, audio: false }).then((s) => {
      if (gone) { s.getTracks().forEach((t) => t.stop()); return; }
      streamRef.current = s;
      const v = videoRef.current;
      if (v) { v.srcObject = s; void v.play().catch(() => undefined); }
      setStatus('live');
    }).catch(() => { if (!gone) setStatus('off'); });
    return () => { gone = true; stop(); };
  }, [active, stop]);
  // the <video> may mount after the stream arrived
  const attach = useCallback((v: HTMLVideoElement | null) => {
    videoRef.current = v;
    if (v && streamRef.current && v.srcObject !== streamRef.current) { v.srcObject = streamRef.current; void v.play().catch(() => undefined); }
  }, []);
  /** one square, centre-cropped JPEG of the current frame (NOT mirrored; the glass mirrors it for display), or null */
  const shoot = useCallback(async (): Promise<File | null> => {
    const v = videoRef.current;
    if (!v || !v.videoWidth || !v.videoHeight) return null;
    const side = Math.min(v.videoWidth, v.videoHeight), out = Math.min(1024, side);
    const c = document.createElement('canvas'); c.width = out; c.height = out;
    const g = c.getContext('2d'); if (!g) return null;
    g.drawImage(v, (v.videoWidth - side) / 2, (v.videoHeight - side) / 2, side, side, 0, 0, out, out);
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', 0.92));
    return blob ? new File([blob], 'photo.jpg', { type: 'image/jpeg' }) : null;
  }, []);
  return { status, attach, shoot, stop };
}
