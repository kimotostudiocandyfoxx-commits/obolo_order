'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ATTACH_MAX, REJECT_JA, addItem, emptyTray, fmtDuration, rejectNote, removeItem, sendState, type AttachItem, type Tray } from '@/lib/moonchat/attach';
import { prepareFile, revokeItem } from '@/lib/moonchat/attachBrowser';
import { FONT } from './TypeLine';

const CREAM = '#fff6de';
const NIGHT = '#1d1633';

/** the tray state of the phone picker: files in, items out (what is sent moves to the chat, which owns its URLs from then on) */
export function useAttach(toBati: boolean, onSend: (items: AttachItem[]) => void) {
  const [tray, setTray] = useState<Tray>(emptyTray());
  const [busy, setBusy] = useState(0); // files being read (a quiet placeholder tile)
  const ref = useRef(tray);
  ref.current = tray;
  const files = useCallback(async (list: FileList | File[] | null) => {
    if (!list) return;
    for (const f of Array.from(list)) {
      if (ref.current.items.length >= ATTACH_MAX) { setTray((t) => rejectNote(t, 'full')); break; }
      setBusy((b) => b + 1);
      let r: Awaited<ReturnType<typeof prepareFile>>;
      try { r = await prepareFile(f); } catch { r = { reject: 'type' }; } finally { setBusy((b) => Math.max(0, b - 1)); }
      if ('reject' in r) { setTray((t) => rejectNote(t, r.reject)); continue; }
      if (ref.current.items.length >= ATTACH_MAX) { revokeItem(r); setTray((t) => rejectNote(t, 'full')); break; }
      setTray((t) => { const n = addItem(t, r); ref.current = n; return n; });
    }
  }, []);
  const remove = (id: string) => setTray((t) => { const it = t.items.find((x) => x.id === id); if (it) revokeItem(it); return removeItem(t, id); });
  const send = () => {
    const st = sendState(ref.current, toBati);
    if (!st.ok) return;
    const items = ref.current.items;
    setTray(emptyTray());
    onSend(items);
  };
  const clear = () => setTray((t) => { t.items.forEach(revokeItem); return emptyTray(); });
  useEffect(() => () => { ref.current.items.forEach(revokeItem); }, []);
  useEffect(() => { if (!tray.note) return; const t = window.setTimeout(() => setTray((x) => ({ ...x, note: null })), 4500); return () => clearTimeout(t); }, [tray.note]);
  return { tray, files, remove, send, clear, busy, state: sendState(tray, toBati) };
}
export type AttachApi = ReturnType<typeof useAttach>;

/** small rounded thumbnails above the composer, a hand-painted x on each, a calm note and the おくる button */
export function AttachTrayView({ a, bottom }: { a: AttachApi; bottom: number }) {
  const { tray, state } = a;
  const note = tray.note ? REJECT_JA[tray.note] : state.note;
  if (!tray.items.length && !tray.note) return null;
  return (
    <div data-attach-tray style={{ position: 'absolute', left: 12, right: 12, bottom, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, fontFamily: FONT, color: CREAM, pointerEvents: 'none' }}>
      {note && <span data-attach-note style={{ background: '#1d1633ee', border: `2px solid ${CREAM}66`, borderRadius: 999, padding: '4px 14px', fontSize: 14 }}>{note}</span>}
      {tray.items.length > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, background: '#1d1633dd', border: `3px solid ${CREAM}`, borderRadius: 26, padding: '8px 10px', pointerEvents: 'auto', maxWidth: '100%' }}>
          {tray.items.map((it) => (
            <span key={it.id} data-attach-item={it.kind} style={{ position: 'relative', width: 58, height: 58, flex: 'none' }}>
              <span style={{ position: 'absolute', inset: 0, borderRadius: 16, overflow: 'hidden', border: `3px solid ${CREAM}`, boxShadow: `0 0 0 2px ${NIGHT}`, background: '#4a78c8', boxSizing: 'border-box' }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {it.thumb && <img src={it.thumb} alt="" draggable={false} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />}
              </span>
              {it.kind === 'video' && (
                <>
                  <svg aria-hidden width="22" height="22" viewBox="0 0 22 22" style={{ position: 'absolute', left: 18, top: 18 }}><circle cx="11" cy="11" r="10" fill={NIGHT} stroke={CREAM} strokeWidth="2" /><path d="M8.6 6.6 L15.4 11 L8.6 15.4 Z" fill={CREAM} /></svg>
                  <span style={{ position: 'absolute', left: 4, bottom: 3, fontSize: 10, background: '#1d1633cc', borderRadius: 6, padding: '0 4px' }}>{fmtDuration(it.durationS ?? 0)}</span>
                </>
              )}
              <button data-attach-remove aria-label="はずす" onClick={() => a.remove(it.id)} style={{ position: 'absolute', right: -14, top: -14, width: 44, height: 44, border: 'none', background: 'transparent', padding: 0, cursor: 'pointer', display: 'grid', placeItems: 'center' }}>
                <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden><circle cx="11" cy="11" r="10" fill={CREAM} stroke={NIGHT} strokeWidth="2" /><path d="M7 7.3 C9.2 9.5 12.6 12.8 15 15 M15 7 C12.8 9.4 9.4 12.6 7.2 15" stroke={NIGHT} strokeWidth="2" strokeLinecap="round" fill="none" /></svg>
              </button>
            </span>
          ))}
          <button data-attach-send aria-label="おくる" disabled={!state.ok} onClick={a.send} style={{ minWidth: 76, height: 52, borderRadius: 26, border: `3px solid ${NIGHT}`, background: state.ok ? CREAM : '#cfc4a8', color: NIGHT, fontFamily: FONT, fontSize: 16, fontWeight: 700, cursor: state.ok ? 'pointer' : 'default', opacity: state.ok ? 1 : 0.6, flex: 'none' }}>おくる</button>
        </div>
      )}
    </div>
  );
}
