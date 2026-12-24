'use client';

import { useCallback, useEffect, useState } from 'react';
import { PlateButton, Backdrop } from '@/components/profile/ui';
import { FONT, TOKENS, type Tokens } from '@/components/profile/theme';
import { makeWords, memberInvites, type MemberInvites } from '@/lib/core/invites';

/**
 * 「ともだちを よぶ」: ONE invite link at a time (copy / share / QR drawn here, no outside service), its state, and 「とりけす」 for an unused one.
 * Opened from the profile sheet only when the core has the feature on (INVITE_MEMBER_ENABLED). The link is shown while it is open; it is never stored on this device.
 */
const STATE_JA = { open: 'まだ', used: 'つかった', expired: 'きれた', revoked: 'とりけした' } as const;

export function InviteSheet({ onClose, t: T = TOKENS.night }: { onClose: () => void; /** a light skin for the Temple (components/temple/templeTheme.ts); the plaza's night theme by default */ t?: Tokens }) {
  const [data, setData] = useState<MemberInvites | null>(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [qr, setQr] = useState('');
  const [copied, setCopied] = useState(false);
  const load = useCallback(async () => { const r = await memberInvites.list(); if (r.ok) setData(r.value); else setMsg(makeWords(r)); }, []);
  useEffect(() => { void load(); }, [load]);
  const open = data?.items.find((i) => i.state === 'open' && i.link) ?? null;
  const link = open?.link ?? '';
  useEffect(() => {
    let live = true;
    if (!link) { setQr(''); return; }
    // drawn on this device (the qrcode package), nothing is sent anywhere
    void import('qrcode').then((m) => m.toDataURL(link, { margin: 1, width: 360, errorCorrectionLevel: 'M' })).then((u) => { if (live) setQr(u); }).catch(() => { if (live) setQr(''); });
    return () => { live = false; };
  }, [link]);
  const make = async () => { setBusy(true); setMsg(''); const r = await memberInvites.make(); setBusy(false); if (!r.ok) setMsg(makeWords(r)); await load(); };
  const revoke = async (id: string) => { setBusy(true); setMsg(''); const r = await memberInvites.revoke(id); setBusy(false); if (!r.ok) setMsg(makeWords(r)); await load(); };
  const copy = async () => {
    try { await navigator.clipboard.writeText(link); } catch { const ta = document.createElement('textarea'); ta.value = link; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch { /* the link stays visible */ } ta.remove(); }
    setCopied(true); window.setTimeout(() => setCopied(false), 1500);
  };
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  const share = async () => { try { await navigator.share({ url: link, title: 'OBOLO' }); } catch { /* cancelled */ } };
  return (
    <div data-invite-sheet role="dialog" aria-label="ともだちを よぶ" style={{ position: 'fixed', inset: 0, zIndex: 50, display: 'flex', flexDirection: 'column', background: T.bg, color: T.ink, fontFamily: FONT, overflow: 'hidden' }}>
      <Backdrop t={T} />
      <div style={{ position: 'relative', zIndex: 1, flex: 1, minHeight: 0, width: '100%', maxWidth: 520, margin: '0 auto', padding: 'max(18px,env(safe-area-inset-top)) 22px max(18px,env(safe-area-inset-bottom))', display: 'flex', flexDirection: 'column', gap: 12, overflowY: 'auto' }}>
        <h1 style={{ margin: '8px 4px 0', fontWeight: 900, fontSize: 30 }}>ともだちを よぶ</h1>
        {!data && !msg && <p style={{ margin: '0 4px', opacity: 0.8 }}>…</p>}
        {open && (
          <div data-invite-open style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
            {qr ? <img data-invite-qr src={qr} alt="QR" width={200} height={200} style={{ width: 200, height: 200, borderRadius: 12, background: '#fff' }} /> : <div style={{ width: 200, height: 200 }} />}
            <code data-invite-link style={{ fontSize: 13, opacity: 0.9, overflowWrap: 'anywhere', textAlign: 'center', userSelect: 'all' }}>{link}</code>
            <div style={{ display: 'flex', gap: 10, width: '100%' }}>
              <PlateButton t={T} seed={71} onClick={() => void copy()} data-cta="invite-copy" style={{ flex: 1 }}>{copied ? 'コピーしたよ' : 'コピー'}</PlateButton>
              {canShare && <PlateButton t={T} seed={72} onClick={() => void share()} data-cta="invite-share" style={{ flex: 1 }}>おくる</PlateButton>}
            </div>
            <PlateButton t={T} seed={73} primary={false} disabled={busy} onClick={() => void revoke(open.id)} data-cta="invite-revoke" style={{ width: '100%' }}>とりけす</PlateButton>
          </div>
        )}
        {data && !open && (data.canMake
          ? <PlateButton t={T} seed={74} disabled={busy} onClick={() => void make()} data-cta="invite-make">リンクを つくる</PlateButton>
          : <p data-invite-none style={{ margin: '0 4px', fontWeight: 700 }}>{data.remaining === 0 ? 'もう つくれないよ' : ''}</p>)}
        {data && data.items.filter((i) => i.state === 'used' || i.state === 'expired').length > 0 && (
          <ul data-invite-list style={{ listStyle: 'none', margin: '6px 4px 0', padding: 0, display: 'flex', flexDirection: 'column', gap: 6, fontSize: 15 }}>
            {data.items.filter((i) => i.state === 'used' || i.state === 'expired').map((i) => <li key={i.id} data-invite-state={i.state}>{i.createdAt.slice(0, 10)}　{STATE_JA[i.state]}</li>)}
          </ul>
        )}
        <p data-invite-msg role="alert" style={{ margin: '4px 4px 0', minHeight: 22, fontWeight: 700, fontSize: 15 }}>{msg || '\u00a0'}</p>
        <div style={{ marginTop: 'auto' }}>
          <PlateButton t={T} seed={75} primary={false} onClick={onClose} data-cta="invite-close">もどる</PlateButton>
        </div>
      </div>
    </div>
  );
}
