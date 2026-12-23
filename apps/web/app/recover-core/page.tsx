'use client';

import { useState, type ReactNode } from 'react';
import { PlateButton, Backdrop, TAP } from '@/components/profile/ui';
import { FONT, TOKENS } from '@/components/profile/theme';
import { BrushPlate } from '@/components/moonchat/BrushPlate';
import { ACCOUNT_WORDS, accountReason, cleanCode, isEmailLike, recoveryRequest, recoveryVerify, type AccountReason } from '@/lib/core/account';
import { CORE_URL } from '@/lib/core/flag';
import { CORE_PATHS } from '@/lib/core/paths';

/**
 * /recover-core: "I can no longer read my e-mail". Old address + new address -> a code goes to the NEW address -> after the code, the owner checks it is really
 * the member and swaps the address (the owner's screen: /core-admin). The answer never says whether the old address exists.
 */
export default function Recover() {
  const t = TOKENS.night;
  const [oldE, setOldE] = useState('');
  const [newE, setNewE] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'form' | 'code' | 'done'>('form');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<AccountReason | null>(null);
  const input = { width: '100%', height: 60, boxSizing: 'border-box' as const, padding: '0 20px', border: 0, background: 'none', outline: 'none', fontSize: 20, fontWeight: 700, color: t.plateInk, fontFamily: FONT };
  const field = (seed: number, children: ReactNode) => <BrushPlate seed={seed} fill={t.plate} line={t.plateLine} r={24} style={{ height: 60 }}>{children}</BrushPlate>;
  const send = async () => { setBusy(true); setErr(null); const r = await recoveryRequest(oldE, newE); setBusy(false); if (!r.ok) { setErr(accountReason(r.error)); return; } setStep('code'); };
  const verify = async () => { setBusy(true); setErr(null); const r = await recoveryVerify(oldE, newE, code); setBusy(false); if (!r.ok) { setErr(accountReason(r.error)); return; } setStep('done'); };
  const body = !CORE_URL ? <h1>つながらないよ</h1> : step === 'done' ? (
    <>
      <h1 style={{ margin: 0, fontWeight: 900, fontSize: 28 }}>うけつけたよ</h1>
      <p style={{ lineHeight: 1.7 }}>うんえいが ほんにんか たしかめるよ。おわったら あたらしい メールで ログインしてね。</p>
      <PlateButton t={t} seed={5} onClick={() => window.location.assign(CORE_PATHS.login)} data-cta="to-login" style={{ minHeight: TAP + 12 }}>ログインへ</PlateButton>
    </>
  ) : (
    <>
      <h1 style={{ margin: 0, fontWeight: 900, fontSize: 28 }}>メールが つかえない</h1>
      <p style={{ lineHeight: 1.7 }}>つかっていた メールと、あたらしい メールを いれてね。あたらしい メールに コードを おくるよ。</p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {field(1, <input data-old aria-label="つかっていた メール" type="email" value={oldE} onChange={(e) => setOldE(e.target.value)} placeholder="つかっていた メール" autoCapitalize="off" spellCheck={false} disabled={step === 'code'} style={input} />)}
        {field(2, <input data-new aria-label="あたらしい メール" type="email" value={newE} onChange={(e) => setNewE(e.target.value)} placeholder="あたらしい メール" autoCapitalize="off" spellCheck={false} disabled={step === 'code'} style={input} />)}
        {step === 'code' && field(3, <input data-code aria-label="コード" value={code} onChange={(e) => setCode(cleanCode(e.target.value))} inputMode="numeric" maxLength={6} placeholder="000000" style={{ ...input, fontSize: 28, letterSpacing: '.3em', textAlign: 'center' }} />)}
      </div>
      <p role="alert" data-error={err ?? ''} style={{ minHeight: 22, fontWeight: 700 }}>{err ? ACCOUNT_WORDS[err] : '\u00a0'}</p>
      {step === 'form'
        ? <PlateButton t={t} seed={4} disabled={busy || !isEmailLike(oldE) || !isEmailLike(newE)} onClick={send} data-cta="recover-send" style={{ minHeight: TAP + 12 }}>コードを おくる</PlateButton>
        : <PlateButton t={t} seed={4} disabled={busy || cleanCode(code).length !== 6} onClick={verify} data-cta="recover-verify" style={{ minHeight: TAP + 12 }}>おくる</PlateButton>}
    </>
  );
  return (
    <div data-recover style={{ position: 'fixed', inset: 0, background: t.bg, color: t.ink, fontFamily: FONT, overflow: 'hidden' }}>
      <Backdrop t={t} />
      <div style={{ position: 'relative', zIndex: 1, height: '100%', overflowY: 'auto', maxWidth: 520, margin: '0 auto', padding: 'max(18px,env(safe-area-inset-top)) 22px 24px' }}>{body}</div>
    </div>
  );
}
