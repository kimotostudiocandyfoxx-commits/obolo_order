'use client';

import { SCOPE_CHIP, WORK_SCOPES, type HomeWork, type WorkScope } from '@obolo/shared';
import { useEffect, useState } from 'react';
import { getApi } from '@/lib/api';

/**
 * M-R352 (client 2026-11-29): on one's own profile, who may see each work — 〔みんな〕 (planet) 〔ダチ〕 〔自分だけ〕 (mine) —
 * and the owner changes it here, per work (PUT /planet-works/:kind/:id/scope). Whatever it is, the work stays in the
 * owner's own place (マイ〇〇) and counts for the journey; only who else sees it changes. Folded by default.
 */
export function ScopeChips({ works }: { works: HomeWork[] }) {
  const [open, setOpen] = useState(false);
  const [scopes, setScopes] = useState<Record<string, WorkScope>>({});
  const [busy, setBusy] = useState<string | null>(null);
  useEffect(() => setScopes(Object.fromEntries(works.map((w) => [w.id, w.scope ?? 'planet']))), [works]);
  if (!works.length || works.some((w) => w.demo)) return null;
  const set = async (w: HomeWork, scope: WorkScope) => {
    if (scopes[w.id] === scope || busy) return;
    const was = scopes[w.id];
    setScopes((s) => ({ ...s, [w.id]: scope }));
    setBusy(w.id);
    try {
      await getApi().setWorkScope(w.kind, w.id, scope);
    } catch {
      setScopes((s) => ({ ...s, [w.id]: was }));
    } finally {
      setBusy(null);
    }
  };
  return (
    <div className="pointer-events-auto absolute inset-x-2 bottom-24 z-20 max-h-[45%] overflow-hidden rounded-2xl bg-black/60 text-amber-50 backdrop-blur" data-testid="scope-chips">
      <button type="button" onClick={() => setOpen((o) => !o)} className="w-full px-3 py-2 text-left text-[12px] tracking-[0.15em]" aria-expanded={open}>
        見える範囲 {open ? '▲' : '▼'}
      </button>
      {open && (
        <ul className="max-h-[38svh] space-y-2 overflow-y-auto px-3 pb-3">
          {works.map((w) => {
            const pic = w.thumbUrl || (w.kind === 'jupiter_post' ? w.url : null);
            return (
              <li key={w.id} className="flex items-center gap-2">
                {pic ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={pic} alt="" className="h-9 w-9 shrink-0 rounded-lg object-cover" />
                ) : (
                  <span className="h-9 w-9 shrink-0 rounded-lg bg-white/10" />
                )}
                <span className="min-w-0 flex-1 truncate text-[12px]">{w.title || w.text || 'さくひん'}</span>
                {WORK_SCOPES.map((s) => (
                  <button
                    key={s}
                    type="button"
                    disabled={busy === w.id}
                    onClick={() => void set(w, s)}
                    aria-pressed={scopes[w.id] === s}
                    className={`rounded-full px-2 py-1 text-[11px] ${scopes[w.id] === s ? 'bg-sky-300 font-bold text-slate-950' : 'border border-white/25 text-white/80'}`}
                  >
                    {SCOPE_CHIP[s]}
                  </button>
                ))}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
