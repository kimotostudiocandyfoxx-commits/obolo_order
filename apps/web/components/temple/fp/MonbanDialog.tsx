'use client';

import { useMemo, useState } from 'react';
import { CREAM, FONT, INK } from '@/components/moon/art';
import { checkName, NAME_MAX } from '@/lib/profile/flow';
import { birthYears, tierFromBirth } from '@/lib/profile/tier';
import type { Net } from '@/lib/temple/fp/flow';
import { plate } from '../TempleUi';

/**
 * MONBAN's reception (TEMPLE-START.md "reception"): a small window at the bottom of the first-person view, MONBAN's plain words, then the name and the birth year / month. The same for everyone: nothing here depends on the age
 * (the age is only checked as the profile rules say: not in the future, not too young). Saved at 「これで いい」 (the host's api); a failed save shows one calm line and the same button works again.
 * Reuses the profile rules (lib/profile/flow.ts checkName, tier.ts birthYears / tierFromBirth); the step screens of ProfileFlow are private to it, so the two fields are drawn here in the same words.
 */
const LINES = ['ようこそ。ここは けっしゃの ほんぶ だよ。', 'きみの なまえを おしえてね。'] as const;
type Phase = 0 | 1 | 2 | 3 | 4;
const field: React.CSSProperties = { height: 56, boxSizing: 'border-box', borderRadius: 20, border: `3px solid ${INK}66`, background: '#fffaf0', color: INK, fontFamily: FONT, fontWeight: 800, fontSize: 20, padding: '0 16px', outline: 'none', width: '100%' };

export function MonbanDialog({ initialName, net, error, onSave, onClose, now }: { initialName: string; net: Net; error: string | null; onSave: (name: string, year: number, month: number) => void; onClose: () => void; now?: Date }) {
  const [phase, setPhase] = useState<Phase>(initialName ? 3 : 0);
  const [name, setName] = useState(initialName);
  const [year, setYear] = useState<number | null>(null);
  const [month, setMonth] = useState<number | null>(null);
  const years = useMemo(() => birthYears(now), [now]);
  const nm = checkName(name);
  const bc = tierFromBirth(year, month, now);
  const bWhy = year != null && month != null && !bc.ok ? (bc.reason === 'birth_future' ? 'まだ こない ひづけだよ' : bc.reason === 'birth_too_young' ? 'もうすこし おおきくなったら またね' : 'もういちど みてみてね') : null;
  const nWhy = !nm.ok && nm.reason !== 'name_empty' ? (nm.reason === 'name_too_long' ? `${NAME_MAX}もじまで` : 'この なまえは つかえないよ') : null;
  const busy = net === 'saving';
  const say = phase === 0 ? LINES[0] : phase === 1 ? LINES[1] : phase === 2 ? 'うまれた とし と つき は？' : phase === 3 ? `ありがとう、${nm.ok ? nm.name : name}。どうぞ とおってね。` : '';
  return (
    <div data-monban-dialog data-phase={phase} style={{ position: 'absolute', left: '50%', transform: 'translateX(-50%)', bottom: 'max(12px, env(safe-area-inset-bottom))', zIndex: 30, width: 'min(94vw, 420px)', boxSizing: 'border-box', padding: '12px 14px 14px', borderRadius: 24, border: `3px solid ${INK}77`, background: `${CREAM}f8`, boxShadow: `0 3px 0 ${INK}33`, color: INK, fontFamily: FONT }}>
      <div style={{ display: 'inline-block', margin: '-26px 0 4px -2px', padding: '2px 12px', borderRadius: 14, border: `2px solid ${INK}66`, background: '#e4dcf1', fontWeight: 900, fontSize: 14 }}>もんばん</div>
      <p data-monban-line style={{ margin: '0 2px 10px', fontWeight: 800, fontSize: 17, lineHeight: 1.6, minHeight: 28 }}>{say}</p>
      {phase === 0 && <button type="button" data-monban-next onClick={() => setPhase(1)} style={{ ...plate(true), width: '100%' }}>つぎへ</button>}
      {phase === 1 && (
        <>
          <input data-monban-name aria-label="なまえ" value={name} onChange={(e) => setName(e.target.value)} placeholder="なまえ" maxLength={NAME_MAX + 4} autoComplete="nickname" autoCapitalize="off" autoCorrect="off" spellCheck={false} enterKeyHint="next" style={field} />
          <div style={{ minHeight: 24, fontSize: 14, fontWeight: 800, padding: '4px 4px 0' }}>{nWhy ?? '\u00a0'}</div>
          <button type="button" data-monban-next disabled={!nm.ok} onClick={() => setPhase(2)} style={{ ...plate(true), width: '100%', opacity: nm.ok ? 1 : 0.5 }}>つぎへ</button>
        </>
      )}
      {phase === 2 && (
        <>
          <div style={{ display: 'flex', gap: 10 }}>
            <select data-monban-year aria-label="とし" value={year ?? ''} onChange={(e) => setYear(e.target.value ? Number(e.target.value) : null)} style={{ ...field, flex: 6 }}><option value="">とし</option>{years.map((y) => <option key={y} value={y}>{y}ねん</option>)}</select>
            <select data-monban-month aria-label="つき" value={month ?? ''} onChange={(e) => setMonth(e.target.value ? Number(e.target.value) : null)} style={{ ...field, flex: 4 }}><option value="">つき</option>{Array.from({ length: 12 }, (_, i) => i + 1).map((m) => <option key={m} value={m}>{m}がつ</option>)}</select>
          </div>
          <div data-monban-note style={{ minHeight: 24, fontSize: 14, fontWeight: 800, padding: '4px 4px 0' }}>{error === 'save_reception' ? 'うまく とどかなかったよ。もういちど おしてね' : error === 'birth' || bWhy ? (bWhy ?? 'もういちど みてみてね') : error === 'name' ? 'この なまえは つかえないよ' : '\u00a0'}</div>
          <div style={{ display: 'flex', gap: 10 }}>
            <button type="button" data-monban-back onClick={() => setPhase(1)} style={{ ...plate(), flex: 1 }}>もどる</button>
            <button type="button" data-monban-save disabled={busy || !bc.ok || !nm.ok} onClick={() => { if (nm.ok && year != null && month != null) { onSave(nm.name, year, month); setPhase(4); } }} style={{ ...plate(true), flex: 1.6, opacity: busy || !bc.ok ? 0.5 : 1 }}>{busy ? '…' : 'これで いい'}</button>
          </div>
        </>
      )}
      {phase === 4 && <ReceivedWait net={net} error={error} onBack={() => setPhase(2)} onDone={() => setPhase(3)} />}
      {phase === 3 && <button type="button" data-monban-close onClick={onClose} style={{ ...plate(true), width: '100%' }}>いく</button>}
    </div>
  );
}
/** after 「これで いい」: while it saves a calm dot; if it failed, back to the birth screen (the message is there and the button works again); when saved, MONBAN says the last line */
function ReceivedWait({ net, error, onBack, onDone }: { net: Net; error: string | null; onBack: () => void; onDone: () => void }) {
  if (net === 'error' || error) { queueMicrotask(onBack); return null; }
  if (net === 'idle') { queueMicrotask(onDone); return null; }
  return <div aria-live="polite" style={{ textAlign: 'center', fontWeight: 900, fontSize: 18, minHeight: 48, display: 'grid', placeItems: 'center' }}>…</div>;
}
