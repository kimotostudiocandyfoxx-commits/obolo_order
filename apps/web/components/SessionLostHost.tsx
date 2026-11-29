'use client';

import { useEffect, useState } from 'react';
import { SESSION_LOST } from '@/lib/api/token';

/**
 * When the server says the session is gone (a 401 on a call that carried a token), say so plainly and send them to log
 * in again — the story is saved on the server, so it goes on from the same place (R22 playtest 2026-11-29: 〔この姿にする〕
 * kept falling back to the look panel after the login had lapsed).
 */
export function SessionLostHost() {
  const [lost, setLost] = useState(false);
  useEffect(() => {
    const on = () => setLost(true);
    window.addEventListener(SESSION_LOST, on);
    return () => window.removeEventListener(SESSION_LOST, on);
  }, []);
  if (!lost) return null;
  return (
    <div role="alertdialog" aria-modal="true" className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/75 px-6">
      <div className="w-full max-w-sm rounded-3xl border border-amber-200/40 bg-[#14122a] p-6 text-center text-amber-50 shadow-2xl">
        <p className="text-[16px] font-bold leading-relaxed">ログインが切れました</p>
        <p className="mt-2 text-[13px] leading-relaxed text-white/70">もう一度ログインすると、同じところから続きができます。</p>
        <button
          onClick={() => window.location.assign('/')}
          className="mt-5 w-full rounded-full border border-amber-200/80 bg-gradient-to-b from-amber-200/25 to-amber-500/10 py-3 text-base tracking-widest"
        >
          ログインする
        </button>
      </div>
    </div>
  );
}
