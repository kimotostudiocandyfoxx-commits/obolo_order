import { useEffect, useRef, type RefObject } from 'react';
import { attachSwipeLeave, type SwipeAttach } from './swipeAttach';

/** attach the vertical "swipe beyond the edge to go back" to an element for the life of the component; the options are read fresh on every gesture (no re-attach) */
export function useSwipeLeave(ref: RefObject<HTMLElement | null>, o: SwipeAttach) {
  const cur = useRef(o);
  cur.current = o;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    return attachSwipeLeave(el, {
      enabled: () => cur.current.enabled(),
      allow: () => cur.current.allow?.() ?? { up: true, down: true },
      exempt: cur.current.exempt ? (t) => cur.current.exempt!(t) : undefined,
      onLeave: () => cur.current.onLeave(),
      reduced: () => !!cur.current.reduced?.(),
      shift: undefined,
      hintHost: undefined,
    });
  }, [ref]);
}
