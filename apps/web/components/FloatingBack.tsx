'use client';

import Link from 'next/link';

/**
 * client 2026-12-11 (no top bar anywhere): the one way back on inner screens — a small see-through round button floating
 * at the top left (44px to touch, clear of the notch). Homes have none: {bati}, the swipe and the vehicle move between
 * planets. Needed because a home-screen web app on iPhone has no back gesture.
 */
export function FloatingBack({ href = '/', onClick, label = 'もどる', className = '' }: { href?: string; onClick?: () => void; label?: string; className?: string }) {
  const cls = `fixed left-[max(10px,env(safe-area-inset-left))] top-[calc(env(safe-area-inset-top)+10px)] z-40 grid h-11 w-11 place-items-center rounded-full border border-white/20 bg-black/30 text-white/90 shadow-[0_2px_12px_rgba(0,0,0,.35)] backdrop-blur-md ${className}`;
  const icon = (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M15 5l-7 7 7 7" />
    </svg>
  );
  if (onClick)
    return (
      <button type="button" onClick={onClick} aria-label={label} className={cls}>
        {icon}
      </button>
    );
  return (
    <Link href={href} aria-label={label} className={cls}>
      {icon}
    </Link>
  );
}
