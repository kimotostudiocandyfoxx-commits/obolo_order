'use client';

import { useEffect, useRef, type RefObject } from 'react';
import { classify, liveAxis, moveTrack, startTrack, touchActionFor, type Gesture, type SwipeDir, type Track } from '@/lib/brushui/gesture';
import { haptic } from '@/lib/brushui/haptics';
import { playSe } from '@/lib/brushui/sound';

/**
 * Listen to a finger on an element the kit's way (lib/brushui/gesture.ts). Pointer events, `touch-action` set on the
 * element so the browser never steals the swipe (no page scroll, no zoom, no 300 ms wait), the press answered at once.
 *   const ref = useRef<HTMLDivElement>(null);
 *   useInkGesture(ref, { onSwipe: (d) => lane(d), onTap: (x) => …, onDrag: (dx) => follow(dx) });
 * onDrag follows the finger live along the axis the swipe started on (so a lane pan moves with the thumb and snaps on
 * lift); onSwipe / onTap / onHold fire on lift. `sound`: the swipe's brush whoosh and a tiny buzz (default on).
 */
export interface InkGestureHandlers {
  onPress?: (x: number, y: number) => void;
  onTap?: (x: number, y: number) => void;
  onSwipe?: (dir: SwipeDir, g: Extract<Gesture, { kind: 'swipe' }>) => void;
  onHold?: (x: number, y: number) => void;
  /** live drag along the started axis: dx / dy from the start (px), and the axis */
  onDrag?: (d: number, axis: 'x' | 'y') => void;
  /** the finger lifted or was cancelled (after onTap / onSwipe) */
  onRelease?: () => void;
  swipeX?: boolean;
  swipeY?: boolean;
  sound?: boolean;
}

export function useInkGesture(ref: RefObject<HTMLElement | null>, h: InkGestureHandlers): void {
  const hr = useRef(h);
  hr.current = h;
  const swipeX = h.swipeX ?? !!h.onSwipe;
  const swipeY = h.swipeY ?? false;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.touchAction = touchActionFor({ swipeX, swipeY });
    let k: Track | null = null;
    let id = -1;
    let axis: 'x' | 'y' | null = null;
    const down = (e: PointerEvent) => {
      if (k || (e.pointerType === 'mouse' && e.button !== 0)) return;
      id = e.pointerId;
      k = startTrack(e.clientX, e.clientY, e.timeStamp);
      axis = null;
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        /* no capture: still tracked on the element */
      }
      hr.current.onPress?.(e.clientX, e.clientY);
    };
    const move = (e: PointerEvent) => {
      if (!k || e.pointerId !== id) return;
      k = moveTrack(k, e.clientX, e.clientY, e.timeStamp);
      axis ??= liveAxis(k);
      if (axis && ((axis === 'x' && swipeX) || (axis === 'y' && swipeY))) hr.current.onDrag?.(axis === 'x' ? k.x - k.x0 : k.y - k.y0, axis);
    };
    const up = (e: PointerEvent) => {
      if (!k || e.pointerId !== id) return;
      k = moveTrack(k, e.clientX, e.clientY, e.timeStamp);
      const g = classify(k);
      k = null;
      const c = hr.current;
      if (g.kind === 'tap') c.onTap?.(g.x, g.y);
      else if (g.kind === 'hold') c.onHold?.(g.x, g.y);
      else if (g.kind === 'swipe' && ((swipeX && (g.dir === 'left' || g.dir === 'right')) || (swipeY && (g.dir === 'up' || g.dir === 'down')))) {
        if (c.sound !== false) {
          playSe('swipe');
          haptic('swipe');
        }
        c.onSwipe?.(g.dir, g);
      }
      c.onRelease?.();
    };
    const cancel = (e: PointerEvent) => {
      if (!k || e.pointerId !== id) return;
      k = null;
      hr.current.onRelease?.();
    };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', cancel);
    return () => {
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', cancel);
    };
  }, [ref, swipeX, swipeY]);
}
