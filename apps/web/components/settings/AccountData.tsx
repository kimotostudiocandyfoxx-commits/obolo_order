'use client';

import { useState } from 'react';
import { getApi } from '@/lib/api';
import { useAuth } from '@/lib/auth';

/** PROVISIONAL wording (client 2026-12-09) */
export const ACCOUNT_WORDS = {
  heading: 'あなたのデータ',
  exportNote: 'あなたが作ったもの・送った言葉・バティとの会話（最近88日）・設定を、ひとつのファイルで受けとれます。',
  export: 'データをうけとる',
  exporting: '用意しています…',
  exported: 'ファイルを保存しました',
  deleteNote: 'アカウントを消すと、元にはもどせません。',
  delete: 'アカウントをけす',
  sure: '本当に消しますか？',
  what: [
    'プロフィール、見た目、声、写真から作ったもの',
    '作った物と、保存しているファイル',
    'ダチやグループとの会話（あなたが送った言葉と、あなたへの言葉）',
    'バティとの会話と、魔法の部屋',
    '毎月のマナ（Obolo Order）は、すぐに止まります',
  ],
  kept: 'お金の記録（支払いやマナの出入り）だけは、法律で決められた期間、名前のわからない形で残ります。',
  typeWord: '消すときは、下に「けす」と入れてください',
  confirm: '消す',
  cancel: 'やめる',
  deleting: '消しています…',
  failed: 'うまくいきませんでした。もう一度ためしてね',
  done: 'アカウントを消しました。いままで、ありがとう。',
} as const;

/** 〔データをうけとる〕 and 〔アカウントをけす〕 (two steps: what goes, then the word 「けす」) */
export function AccountData() {
  const { signOut } = useAuth();
  const [busy, setBusy] = useState<'export' | 'delete' | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [step, setStep] = useState<0 | 1>(0);
  const [word, setWord] = useState('');
  const [gone, setGone] = useState(false);

  const download = async () => {
    setBusy('export');
    setNote(null);
    try {
      const data = await getApi().exportData();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `obolo-data-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      setNote(ACCOUNT_WORDS.exported);
    } catch {
      setNote(ACCOUNT_WORDS.failed);
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    if (word.trim() !== 'けす') return;
    setBusy('delete');
    setNote(null);
    try {
      await getApi().deleteAccount('けす');
      setGone(true);
      await signOut().catch(() => undefined);
    } catch {
      setNote(ACCOUNT_WORDS.failed);
    } finally {
      setBusy(null);
    }
  };

  if (gone)
    return (
      <section className="mt-4 rounded-3xl border border-white/10 bg-white/5 p-4" data-testid="account-gone">
        <p className="text-[14px] font-bold">{ACCOUNT_WORDS.done}</p>
      </section>
    );

  return (
    <section className="mt-4 rounded-3xl border border-white/10 bg-white/5 p-4" data-testid="settings-account">
      <h2 className="text-sm font-black">{ACCOUNT_WORDS.heading}</h2>
      <div className="flex items-center gap-3 pt-3">
        <p className="min-w-0 flex-1 text-[11px] leading-relaxed text-white/50">{ACCOUNT_WORDS.exportNote}</p>
        <button type="button" disabled={!!busy} onClick={() => void download()} data-testid="account-export" className="shrink-0 rounded-full border border-sky-200/50 px-3 py-1.5 text-[12px] text-sky-100 disabled:opacity-40">
          {busy === 'export' ? ACCOUNT_WORDS.exporting : ACCOUNT_WORDS.export}
        </button>
      </div>
      {step === 0 ? (
        <div className="flex items-center gap-3 pt-4">
          <p className="min-w-0 flex-1 text-[11px] leading-relaxed text-white/50">{ACCOUNT_WORDS.deleteNote}</p>
          <button type="button" disabled={!!busy} onClick={() => setStep(1)} data-testid="account-delete" className="shrink-0 rounded-full border border-rose-300/60 px-3 py-1.5 text-[12px] text-rose-200 disabled:opacity-30">
            {ACCOUNT_WORDS.delete}
          </button>
        </div>
      ) : (
        <div className="mt-4 rounded-2xl border border-rose-300/40 bg-rose-500/10 p-3" data-testid="account-delete-confirm">
          <p className="text-[14px] font-black text-rose-100">{ACCOUNT_WORDS.sure}</p>
          <ul className="mt-2 list-disc space-y-1 pl-4 text-[12px] leading-relaxed text-white/80">
            {ACCOUNT_WORDS.what.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
          <p className="mt-2 text-[11px] leading-relaxed text-white/50">{ACCOUNT_WORDS.kept}</p>
          <label className="mt-3 block text-[12px] text-white/70">
            {ACCOUNT_WORDS.typeWord}
            <input
              value={word}
              onChange={(e) => setWord(e.target.value)}
              aria-label={ACCOUNT_WORDS.typeWord}
              className="mt-1.5 w-full rounded-xl border border-white/20 bg-black/30 px-3 py-2 text-[15px] text-white outline-none"
              data-testid="account-delete-word"
            />
          </label>
          <div className="mt-3 flex gap-2">
            <button type="button" disabled={!!busy} onClick={() => (setStep(0), setWord(''))} className="flex-1 rounded-full border border-white/20 py-2 text-[13px] text-white/75">
              {ACCOUNT_WORDS.cancel}
            </button>
            <button
              type="button"
              disabled={!!busy || word.trim() !== 'けす'}
              onClick={() => void remove()}
              data-testid="account-delete-go"
              className="flex-1 rounded-full bg-rose-400/90 py-2 text-[13px] font-bold text-slate-950 disabled:opacity-40"
            >
              {busy === 'delete' ? ACCOUNT_WORDS.deleting : ACCOUNT_WORDS.confirm}
            </button>
          </div>
        </div>
      )}
      {note && <p className="mt-2 text-[12px] text-amber-100/80">{note}</p>}
    </section>
  );
}
