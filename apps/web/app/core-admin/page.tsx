'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { ADMIN_FAIL_WORDS, createAdminClient, manaCsv, type AdminClient, type AdminFail, type AdminInvite, type AdminMana, type AdminRecovery, type AdminReport, type AdminStats } from '@/lib/core/admin';
import { dateTimeShort, manaText, reasonJa } from '@/lib/core/mana';
import { CORE_URL } from '@/lib/core/flag';

/**
 * /core-admin: the owner's control panel for the core (stage 5C), a production page that only does something with the admin token.
 * The token is kept in MEMORY only (a reload forgets it), sent only as the header x-admin-token to the core. Works from an iPad.
 * Counts, invites (status only; a new code is shown ONCE right after minting), reports, e-mail recovery requests. Never an e-mail address.
 */
const REASON_JA: Record<string, string> = { spam: 'スパム', harassment: 'いやがらせ', sexual: '性的', violence: '暴力', self_harm: '自傷', other: 'その他' };
const KIND_JA: Record<string, string> = { message: 'メッセージ', work: 'さくひん', user: 'ひと' };
const STATUS_JA: Record<string, string> = { open: 'あき', used: 'つかった', expired: '期限切れ', revoked: '取り消し' };
const box: CSSProperties = { border: '2px solid #333', borderRadius: 14, padding: 14, margin: '10px 0', background: '#fffdf6' };
const bigBtn: CSSProperties = { minHeight: 48, minWidth: 48, padding: '8px 18px', margin: '4px 6px 4px 0', borderRadius: 12, border: '2px solid #222', background: '#f4e9c8', fontWeight: 800, fontSize: 16, fontFamily: 'inherit', cursor: 'pointer' };
const dangerBtn: CSSProperties = { ...bigBtn, background: '#f2c9c4' };
const inputCss: CSSProperties = { minHeight: 48, padding: '6px 12px', borderRadius: 10, border: '2px solid #222', fontSize: 18, fontFamily: 'inherit', background: '#fff', boxSizing: 'border-box' };
type R = { ok: boolean; error?: AdminFail } | undefined;

export default function AdminPage() {
  const [token, setToken] = useState('');
  const clientRef = useRef<AdminClient | null>(null);
  const [on, setOn] = useState(false);
  const [msg, setMsg] = useState('');
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [invites, setInvites] = useState<AdminInvite[]>([]);
  const [reports, setReports] = useState<AdminReport[]>([]);
  const [recoveries, setRecoveries] = useState<AdminRecovery[]>([]);
  const [links, setLinks] = useState<string[]>([]);
  const [copied, setCopied] = useState<number | 'all' | null>(null);
  const [count, setCount] = useState('5');
  const [days, setDays] = useState('30');
  const [note, setNote] = useState('');
  const [armed, setArmed] = useState<string | null>(null);
  // マナ: look up one member by e-mail, read-only ledger, one grant with a required note
  const [mEmail, setMEmail] = useState('');
  const [mana, setMana] = useState<AdminMana | null>(null);
  const [gAmount, setGAmount] = useState('10');
  const [gNote, setGNote] = useState('');

  const say = useCallback((e: AdminFail | null | undefined, ok = '') => setMsg(e ? ADMIN_FAIL_WORDS(e) : ok), []);
  const refresh = useCallback(async () => {
    const c = clientRef.current;
    if (!c) return;
    const [s, i, r, v] = await Promise.all([c.stats(), c.invites(), c.reports('open'), c.recoveries()]);
    if (!s.ok) { say(s.error); if (s.error.status === 401 || s.error.status === 404) { clientRef.current = null; setOn(false); } return; }
    setStats(s.value);
    if (i.ok) setInvites(i.value.items);
    if (r.ok) setReports(r.value.items);
    if (v.ok) setRecoveries(v.value.items);
  }, [say]);
  const signIn = async () => {
    if (token.trim().length < 32) { setMsg('トークンを いれてね'); return; }
    clientRef.current = createAdminClient(token.trim());
    setToken('');
    setOn(true); setMsg('');
    await refresh();
  };
  const signOut = () => { clientRef.current = null; setOn(false); setStats(null); setMana(null); setMEmail(''); setGNote(''); setLinks([]); setMsg(''); };
  useEffect(() => () => { clientRef.current = null; }, []);
  const c = () => clientRef.current;
  const two = (key: string, run: () => void) => { if (armed === key) { setArmed(null); run(); } else setArmed(key); };
  const sure = (key: string, label: string) => (armed === key ? `${label} (もういちど おす)` : label);
  const act = async (f: () => Promise<R> | undefined, ok: string) => { const r = await f(); if (r && !r.ok) say(r.error); else say(null, ok); void refresh(); };
  const mint = async () => {
    const r = await c()?.mint(Math.max(1, Math.min(100, Number(count) || 1)), Number(days) || undefined, note.trim() || undefined);
    if (!r) return;
    if (!r.ok) { say(r.error); return; }
    setLinks(r.value.links ?? r.value.codes); say(null, `${r.value.codes.length}こ つくったよ。リンクは いまだけ みえるよ`); void refresh();
  };

  const findMana = async () => {
    const l = await c()?.lookup(mEmail.trim());
    if (!l) return;
    if (!l.ok) { say(l.error); setMana(null); return; }
    const m = await c()?.memberMana(l.value.id);
    if (!m) return;
    if (!m.ok) { say(m.error); return; }
    setMana(m.value); say(null, '');
  };
  const moreMana = async () => {
    if (!mana) return;
    const m = await c()?.memberMana(mana.userId, mana.rows.length);
    if (m?.ok) setMana({ ...m.value, rows: [...mana.rows, ...m.value.rows] }); else if (m) say(m.error);
  };
  const giveMana = async () => {
    if (!mana) return;
    const amount = Number(gAmount);
    if (!(amount >= 0.1) || !gNote.trim()) { setMsg('マナの かずと めもが ひつようだよ'); return; }
    const r = await c()?.grantMana(mana.userId, Math.round(amount * 10) / 10, gNote.trim(), `adm-${mana.userId.slice(0, 8)}-${Date.now()}`);
    if (!r) return;
    if (!r.ok) { say(r.error); return; }
    setGNote(''); say(null, 'おくったよ');
    const m = await c()?.memberMana(mana.userId);
    if (m?.ok) setMana(m.value);
    void refresh();
  };
  const saveCsv = () => {
    if (!mana) return;
    const url = URL.createObjectURL(new Blob([manaCsv(mana.rows)], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a'); a.href = url; a.download = `mana-${mana.userId.slice(0, 8)}.csv`; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
  };
  const copy = async (text: string, which: number | 'all') => {
    try { await navigator.clipboard.writeText(text); } catch {
      // older Safari: select a hidden field and copy
      const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch { /* the text stays selectable on screen */ } ta.remove();
    }
    setCopied(which); window.setTimeout(() => setCopied((c) => (c === which ? null : c)), 1500);
  };
  const section = (title: string, children: ReactNode) => <section style={{ margin: '22px 0' }}><h2 style={{ fontSize: 20, margin: '0 0 6px' }}>{title}</h2>{children}</section>;
  const wrap = (children: ReactNode) => <main data-admin style={{ maxWidth: 760, margin: '0 auto', padding: '18px 16px 60px', background: '#f6efdc', minHeight: '100vh', boxSizing: 'border-box', fontFamily: "'Zen Maru Gothic','Hiragino Maru Gothic ProN',sans-serif", color: '#222' }}>{children}</main>;
  const stat = useMemo(() => stats && ([['メンバー', stats.members], ['きょう はいった', stats.signedUpToday], ['しょうたい あき', stats.invitesOpen], ['しょうたい つかった', stats.invitesUsed], ['つうほう みかくにん', stats.reportsOpen], ['メール いれかえ まち', stats.recoveriesWaiting], ['とめている', stats.suspended], ['さくじょ しょり まち', stats.deletionPending]] as const), [stats]);

  if (!CORE_URL) return wrap(<h1>コアが ないよ</h1>);
  if (!on) {
    return wrap(<>
      <h1 style={{ fontSize: 26 }}>かんりしゃ</h1>
      <p>かんりトークンを いれてね。このページを とじると わすれるよ。</p>
      <input data-token aria-label="トークン" type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void signIn(); }} style={{ ...inputCss, width: '100%' }} />
      <p data-msg role="alert" style={{ minHeight: 24, fontWeight: 700 }}>{msg}</p>
      <button type="button" data-cta="admin-in" style={bigBtn} onClick={() => void signIn()}>はいる</button>
    </>);
  }
  return wrap(<>
    <h1 style={{ fontSize: 26 }}>かんりしゃ</h1>
    <button type="button" style={bigBtn} onClick={() => void refresh()} data-cta="refresh">さいしんに</button>
    <button type="button" style={bigBtn} onClick={signOut} data-cta="admin-out">でる</button>
    <p data-msg role="alert" style={{ minHeight: 24, fontWeight: 700 }}>{msg}</p>

    {section('かず', <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 8 }}>{stat?.map(([k, v]) => <div key={k} style={box}><div style={{ fontSize: 13 }}>{k}</div><div data-stat={k} style={{ fontSize: 28, fontWeight: 900 }}>{v}</div></div>)}</div>)}

    {stats?.mana && section('マナの かず', <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 8 }}>
      {([['しょうたいで わたした', stats.mana.issuedTenths.invite], ['うんえいが わたした', stats.mana.issuedTenths.operator], ['かわれた', stats.mana.issuedTenths.purchase], ['つかわれた', stats.mana.spentTenths], ['なくなった', stats.mana.expiredTenths], ['30にちいない に なくなる', stats.mana.expiringIn30dTenths], ['とっておき ちゅう', stats.mana.heldTenths]] as const).map(([k, v]) => <div key={k} style={box}><div style={{ fontSize: 13 }}>{k}</div><div data-mana-stat={k} style={{ fontSize: 24, fontWeight: 900 }}>{manaText(v)}</div></div>)}
      <div style={box}><div style={{ fontSize: 13 }}>うんえいが かぶった げんか（円）</div><div data-mana-stat="absorbed" style={{ fontSize: 24, fontWeight: 900 }}>{stats.mana.absorbedYen}</div></div>
    </div>)}

    {section('マナ', <>
      <div style={box}>
        <p style={{ margin: '0 0 8px' }}>メンバーの メールを いれて みる。みるだけで、きろくが のこるよ</p>
        <input data-mana-email aria-label="メール" type="email" inputMode="email" autoComplete="off" value={mEmail} onChange={(e) => setMEmail(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void findMana(); }} style={{ ...inputCss, width: '100%' }} />
        <div style={{ marginTop: 6 }}>
          <button type="button" style={bigBtn} data-cta="mana-find" onClick={() => void findMana()}>みる</button>
          <button type="button" style={bigBtn} data-cta="mana-sweep" onClick={() => two('sweep', () => void c()?.sweepMana().then((r) => { if (r.ok) say(null, `${r.value.lots}こ ${manaText(r.value.tenths)} マナ なくなったよ`); else say(r.error); void refresh(); }))}>{sure('sweep', 'きげれを しょり')}</button>
        </div>
      </div>
      {mana && <div data-mana-admin>
        <div style={box}>
          <div><b data-mana-name>{mana.displayName}</b> <small>({mana.status})</small></div>
          <div data-mana-balances style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(120px,1fr))', gap: 6, marginTop: 8 }}>
            {([['つかえる', mana.balances.spendable], ['とっておき', mana.balances.held], ['しょうたい', mana.balances.gift], ['うんえい', mana.balances.operator], ['かった', mana.balances.gem], ['まいつき', mana.balances.monthly]] as const).map(([k, v]) => <div key={k}><small>{k}</small><div data-mana-bal={k} style={{ fontSize: 22, fontWeight: 900 }}>{manaText(v)}</div></div>)}
          </div>
        </div>
        <div style={box} data-mana-grant>
          <b>うんえいから おくる</b>
          <div style={{ marginTop: 6 }}>
            <label>マナ <input data-grant-amount inputMode="decimal" value={gAmount} onChange={(e) => setGAmount(e.target.value.replace(/[^\d.]/g, '').slice(0, 6))} style={{ ...inputCss, width: 90 }} /></label>{' '}
            <input data-grant-note aria-label="めも(ひっす)" placeholder="めも（ひっす）" value={gNote} maxLength={200} onChange={(e) => setGNote(e.target.value)} style={{ ...inputCss, width: 220, maxWidth: '100%' }} />{' '}
            <button type="button" style={dangerBtn} data-cta="mana-grant" onClick={() => two('grant', () => void giveMana())}>{sure('grant', 'おくる')}</button>
          </div>
        </div>
        <h3 style={{ margin: '14px 0 4px' }}>なくなる ひ</h3>
        {mana.lots.length === 0 ? <p>ないよ</p> : mana.lots.map((l) => (
          <div key={l.id} data-mana-lot={l.expired ? 'expired' : 'live'} style={{ ...box, padding: 8, margin: '6px 0', overflowWrap: 'anywhere' }}>
            <div>{l.source}{l.note ? ` / ${l.note}` : ''} <small>({l.bucket}, {l.kind})</small></div>
            <div>{dateTimeShort(Date.parse(l.issuedAt))} → <b>{dateTimeShort(Date.parse(l.expiresAt))}</b>{l.expired ? ' きれた' : ''}</div>
            <div>はじめ {manaText(l.amountTenths)} / のこり <b>{manaText(l.remainingTenths)}</b> / きえた {manaText(l.expiredTenths)}</div>
          </div>
        ))}
        <h3 style={{ margin: '14px 0 4px' }}>きろく <button type="button" style={bigBtn} data-cta="mana-csv" onClick={saveCsv}>CSVで ほぞん</button></h3>
        {mana.rows.map((r, i) => (
          <div key={r.txId + i} data-mana-arow={r.reason} style={{ ...box, padding: 8, margin: '6px 0', display: 'flex', justifyContent: 'space-between', gap: 8, overflowWrap: 'anywhere' }}>
            <div style={{ minWidth: 0 }}>
              <div><b>{reasonJa({ reason: r.reason, purpose: r.purpose ?? undefined })}</b> <small>{r.reason}{r.purpose ? `/${r.purpose}` : ''}</small></div>
              <small>{dateTimeShort(Date.parse(r.at))}{r.note ? ` / ${r.note}` : ''}{r.returnedTenths ? ` / もどり ${manaText(r.returnedTenths)}` : ''}{r.capped ? ' / さいだい' : ''}</small>
            </div>
            <div style={{ textAlign: 'right', flex: 'none' }}><b>{r.deltaTenths > 0 ? '＋' : r.deltaTenths < 0 ? '−' : ''}{manaText(Math.abs(r.deltaTenths))}</b><div><small>のこり {manaText(r.balanceAfterTenths)}</small></div></div>
          </div>
        ))}
        {mana.hasMore && <button type="button" style={bigBtn} data-cta="mana-more" onClick={() => void moreMana()}>もっと みる</button>}
        <h3 style={{ margin: '14px 0 4px' }}>かかった ひよう</h3>
        {mana.charges.length === 0 ? <p>ないよ</p> : mana.charges.map((h, i) => (
          <div key={i} data-mana-charge style={{ ...box, padding: 8, margin: '6px 0', overflowWrap: 'anywhere' }}>
            <div><b>{h.purpose}</b> <small>{dateTimeShort(Date.parse(h.at))}</small></div>
            <div>げんか {h.costYen}円 / てすうりょう {h.feeBps / 100}% / りえき {h.marginBps / 100}%</div>
            <div>うけとる {manaText(h.chargedTenths)}（さいだいなしなら {manaText(h.uncappedTenths)}）{h.capped ? ' さいだいで とめた' : ''} / うんえいが かぶる {h.absorbedYen}円</div>
          </div>
        ))}
      </div>}
    </>)}

    {section('しょうたい リンク', <>
      <div style={box}>
        <label>こすう <input data-count inputMode="numeric" value={count} onChange={(e) => setCount(e.target.value.replace(/\D/g, '').slice(0, 3))} style={{ ...inputCss, width: 80 }} /></label>{' '}
        <label>ゆうこう日数 <input data-days inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value.replace(/\D/g, '').slice(0, 3))} style={{ ...inputCss, width: 80 }} /></label>{' '}
        <input data-note aria-label="めも" placeholder="めも" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} style={{ ...inputCss, width: 180 }} />{' '}
        <button type="button" style={bigBtn} onClick={() => void mint()} data-cta="mint">つくる</button>
        {links.length > 0 && <div data-links style={{ marginTop: 10 }}>
          {links.map((l, i) => (
            <div key={l} style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '6px 0' }}>
              <code data-link style={{ flex: 1, minWidth: 0, fontSize: 15, fontWeight: 700, userSelect: 'all', background: '#fff', padding: 8, borderRadius: 8, overflowWrap: 'anywhere' }}>{l}</code>
              <button type="button" data-cta="copy-link" style={bigBtn} onClick={() => void copy(l, i)}>{copied === i ? 'コピーしたよ' : 'コピー'}</button>
            </div>
          ))}
          <button type="button" data-cta="copy-all" style={bigBtn} onClick={() => void copy(links.join('\n'), 'all')}>{copied === 'all' ? 'コピーしたよ' : 'ぜんぶ コピー'}</button>
          <button type="button" style={bigBtn} onClick={() => setLinks([])}>リンクを かくす</button>
        </div>}
      </div>
      {invites.slice(0, 30).map((i) => (
        <div key={i.id} style={{ ...box, display: 'flex', alignItems: 'center', gap: 10, padding: 8 }} data-invite={i.status}>
          <span style={{ flex: 1 }}>{STATUS_JA[i.status]}{i.note ? ` / ${i.note}` : ''} <small>{i.createdAt.slice(0, 10)}</small></span>
          {i.status === 'open' && <button type="button" style={dangerBtn} onClick={() => two(`inv:${i.id}`, () => void act(() => c()?.revokeInvite(i.id), 'とりけしたよ'))}>{sure(`inv:${i.id}`, 'とりけす')}</button>}
        </div>
      ))}
    </>)}

    {section('つうほう', reports.length === 0 ? <p>ないよ</p> : reports.map((r) => (
      <div key={r.id} style={box} data-report={r.kind}>
        <div><b>{KIND_JA[r.kind]}</b> / {REASON_JA[r.reason] ?? r.reason} / <small>{r.createdAt.slice(0, 16).replace('T', ' ')}</small></div>
        {r.target && <div>あいて: {r.target.displayName ?? '?'} ({r.target.status}) / この ひとへの つうほう {r.reportsAboutThisPerson}けん</div>}
        {r.message && <div style={{ background: '#fff', padding: 8, borderRadius: 8, margin: '6px 0' }}>{r.message.hidden ? '(かくしたよ)' : r.message.text ?? `(${r.message.kind})`}</div>}
        {r.work && <div style={{ background: '#fff', padding: 8, borderRadius: 8, margin: '6px 0' }}>{r.work.title}{r.work.hidden ? ' (かくしたよ)' : ''}</div>}
        {r.detail && <div>ひとこと: {r.detail}</div>}
        <div>
          {r.message && !r.message.hidden && <button type="button" style={dangerBtn} onClick={() => two(`m:${r.id}`, () => void act(() => c()?.hideMessage(r.message!.id), 'かくしたよ'))}>{sure(`m:${r.id}`, 'メッセージを かくす')}</button>}
          {r.work && !r.work.hidden && <button type="button" style={dangerBtn} onClick={() => two(`w:${r.id}`, () => void act(() => c()?.hideWork(r.work!.id, true), 'かくしたよ'))}>{sure(`w:${r.id}`, 'さくひんを かくす')}</button>}
          {r.target && r.target.status === 'active' && <button type="button" style={dangerBtn} onClick={() => two(`s:${r.id}`, () => void act(() => c()?.suspend(r.target!.userId, true), 'とめたよ'))}>{sure(`s:${r.id}`, 'アカウントを とめる')}</button>}
          <button type="button" style={bigBtn} onClick={() => void act(() => c()?.markReport(r.id, 'actioned'), 'おわりにしたよ')}>たいおうした</button>
          <button type="button" style={bigBtn} onClick={() => void act(() => c()?.markReport(r.id, 'dismissed'), 'おわりにしたよ')}>もんだいなし</button>
        </div>
      </div>
    )))}

    {section('メール いれかえ', recoveries.length === 0 ? <p>ないよ</p> : recoveries.map((v) => (
      <div key={v.id} style={box} data-recovery>
        <div>{v.displayName}: {v.oldHint ?? '?'} → {v.newHint ?? '?'} <small>{(v.verifiedAt ?? v.requestedAt).slice(0, 16).replace('T', ' ')}</small></div>
        <p style={{ margin: '4px 0' }}>ほんにんか、べつの ほうほうで たしかめてから ゆるしてね</p>
        <button type="button" style={dangerBtn} onClick={() => two(`r:${v.id}`, () => void act(() => c()?.decideRecovery(v.id, true), 'かえたよ'))}>{sure(`r:${v.id}`, 'ゆるす')}</button>
        <button type="button" style={bigBtn} onClick={() => void act(() => c()?.decideRecovery(v.id, false), 'ことわったよ')}>ことわる</button>
      </div>
    )))}
  </>);
}
