'use client';

import { GROUP_MAX_MEMBERS, GROUP_NAME_MAX, groupFaces, groupRoom, type DachiGroupMember, type DachiGroupView } from '@obolo/shared';
import { useState, type ReactNode } from 'react';
import { ApiError, getApi } from '@/lib/api';
import { groupsChanged } from '@/lib/dachi/useDachiGroups';
import { toneOf } from '@/lib/talk/looks';
import { dachiLookOr } from '@/lib/talk/silhouette';
import { useHead } from '@/lib/talk/figureBox';

/**
 * client 2026-12-08 — グループの会話: the group's mark (the members' minis in a ring around a lantern), making a group, and
 * the group's sheet (members — each with 通報 / ブロック one tap away —, asking ダチ in, the name, notices, leaving).
 * Moon-temple look: deep indigo glass, one warm-gold hairline, the display serif for names only.
 */

const DISPLAY = '"Shippori Mincho", "Hiragino Mincho ProN", "Yu Mincho", serif';
const GOLD = 'rgba(240,215,150,.38)';

/** a ダチ who can be asked into a group */
export type GroupFriend = { id: string; name: string; stand?: string | null; avatar?: string | null; /** client 2026-12-09: a story character (KIMORIN⭐︎ / MIKIE⭐︎DRILL / MISAKO⭐︎) */ character?: boolean };

const faceSrc = (m: { talk?: { stand?: string | null } | null; pic?: string | null; stand?: string | null; avatar?: string | null }) => m.pic ?? m.avatar ?? m.talk?.stand ?? m.stand ?? '';

/** one round mini: the head of their figure, found where it is in the picture (lib/talk/figureBox) */
export function MiniFace({ src, name, size = 34, ring = GOLD }: { src: string; name: string; size?: number; ring?: string }) {
  const head = useHead(src || null);
  // the head (its top to its neck) fills about 80% of the circle, its middle on the circle's middle
  const hh = head ? Math.max(0.03, head.neck - head.top) : 0;
  const imgH = head ? (size * 0.8) / hh : 0;
  const box = head ? { width: imgH * head.aspect, height: imgH, left: size / 2 - head.headCx * imgH * head.aspect, top: size * 0.1 - head.top * imgH } : null;
  return (
    <span className="relative block shrink-0 overflow-hidden rounded-full" style={{ width: size, height: size, boxShadow: `0 0 0 1.5px ${ring}, 0 4px 10px rgba(0,0,0,.45)`, background: 'radial-gradient(circle at 50% 35%,#3a4688,#121740)' }}>
      {src && box ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={name} className="absolute max-w-none" style={box} draggable={false} />
      ) : (
        <span className="grid h-full w-full place-items-center text-[12px] text-amber-100/80" style={{ fontFamily: DISPLAY }}>
          {name.slice(0, 1)}
        </span>
      )}
      <span className="pointer-events-none absolute inset-0 rounded-full" style={{ background: 'radial-gradient(120% 70% at 50% 0%,rgba(255,255,255,.18),rgba(255,255,255,0) 55%)' }} />
    </span>
  );
}

/** the lantern at the centre of a group's ring (a vector: warm paper, a soft inner flame) */
function Lantern({ size, lit }: { size: number; lit: boolean }) {
  return (
    <svg viewBox="0 0 40 52" width={size} height={size * 1.3} aria-hidden className={lit ? 'animate-[lantern-breathe_2.8s_ease-in-out_infinite]' : ''}>
      <defs>
        <radialGradient id="lp" cx="50%" cy="55%" r="60%">
          <stop offset="0" stopColor="#fff4d0" />
          <stop offset=".55" stopColor="#f2c674" />
          <stop offset="1" stopColor="#b9772e" />
        </radialGradient>
        <radialGradient id="lg" cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="rgba(255,214,140,.55)" />
          <stop offset="1" stopColor="rgba(255,214,140,0)" />
        </radialGradient>
      </defs>
      <circle cx="20" cy="28" r="20" fill="url(#lg)" />
      <path d="M14 8h12M20 2v6" stroke="#e9d49a" strokeWidth="1.4" strokeLinecap="round" />
      <rect x="12" y="8" width="16" height="4" rx="1.5" fill="#5a3a1c" stroke="#e9d49a" strokeWidth=".8" />
      <path d="M11 13c-3 5-3 18 0 24h18c3-6 3-19 0-24z" fill="url(#lp)" stroke="#e9d49a" strokeWidth=".9" />
      <path d="M15 13c-1.5 6-1.5 18 0 24M25 13c1.5 6 1.5 18 0 24M20 13v24" stroke="rgba(120,70,20,.35)" strokeWidth=".7" fill="none" />
      <rect x="12" y="37" width="16" height="4" rx="1.5" fill="#5a3a1c" stroke="#e9d49a" strokeWidth=".8" />
      <path d="M20 41v6" stroke="#e9d49a" strokeWidth="1" />
    </svg>
  );
}

/**
 * The group's mark on the plaza and in the list: up to five minis standing in a ring around the lantern. Unread: the
 * lantern breathes and a small count glows (never who heard what).
 */
export function GroupLantern({ group, size = 92, onOpen, label = true }: { group: Pick<DachiGroupView, 'id' | 'name' | 'members' | 'unread'>; size?: number; onOpen?: () => void; label?: boolean }) {
  const faces = groupFaces(group.members);
  const r = size * 0.36;
  const face = Math.round(size * 0.3);
  const body = (
    <span className="relative block" style={{ width: size, height: size }}>
      <span className="absolute inset-0 rounded-full" style={{ background: 'radial-gradient(circle,rgba(255,214,140,.16),rgba(255,214,140,0) 68%)' }} />
      <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
        <Lantern size={size * 0.3} lit={group.unread > 0} />
      </span>
      {faces.map((m, i) => {
        const a = -Math.PI / 2 + (i * 2 * Math.PI) / faces.length;
        return (
          <span key={m.id} className="absolute" style={{ left: size / 2 + r * Math.cos(a) - face / 2, top: size / 2 + r * Math.sin(a) - face / 2 }}>
            <MiniFace src={faceSrc(m)} name={m.name} size={face} />
          </span>
        );
      })}
      {group.unread > 0 && (
        <span className="absolute right-0 top-0 grid h-5 min-w-5 place-items-center rounded-full px-1 text-[11px] font-black text-[#1a1430]" style={{ background: 'linear-gradient(180deg,#fff3cf,#e8c77c)', boxShadow: '0 0 12px rgba(255,214,140,.7)' }}>
          {group.unread > 9 ? '9+' : group.unread}
        </span>
      )}
    </span>
  );
  const name = label && (
    <span className="mt-1 block max-w-[120px] truncate text-center text-[12px] font-bold text-[#f4f1ff] [text-shadow:0_1px_6px_#000]" style={{ fontFamily: DISPLAY }}>
      {group.name}
    </span>
  );
  if (!onOpen)
    return (
      <span className="flex flex-col items-center">
        {body}
        {name}
      </span>
    );
  return (
    <button onClick={onOpen} className="flex flex-col items-center active:scale-95 transition-transform" aria-label={`グループ「${group.name}」`} data-testid="group-lantern">
      {body}
      {name}
    </button>
  );
}

/** a bottom sheet in the Moon's look */
export function MoonSheet({ title, onClose, children, testId }: { title: ReactNode; onClose: () => void; children: ReactNode; testId?: string }) {
  return (
    <div className="absolute inset-0 z-[45] flex items-end justify-center bg-[rgba(5,7,24,.5)]" onClick={onClose} data-testid={testId}>
      <style>{'@keyframes moon-sheet-in{from{opacity:0;transform:translateY(18px)}to{opacity:1;transform:none}}@keyframes lantern-breathe{0%,100%{filter:brightness(1)}50%{filter:brightness(1.25) drop-shadow(0 0 6px rgba(255,214,140,.8))}}@media (prefers-reduced-motion: reduce){[data-moon-sheet]{animation:none!important}}'}</style>
      <div
        data-moon-sheet=""
        onClick={(e) => e.stopPropagation()}
        className="pb-safe relative max-h-[82%] w-full max-w-md overflow-y-auto rounded-t-[28px] p-4 pb-[calc(16px+env(safe-area-inset-bottom))] backdrop-blur-xl"
        style={{ background: 'linear-gradient(180deg,rgba(28,34,82,.96),rgba(10,13,40,.98))', borderTop: `1px solid ${GOLD}`, boxShadow: '0 -10px 40px rgba(120,140,255,.18), inset 0 1px 0 rgba(255,240,200,.08)', animation: 'moon-sheet-in .26s cubic-bezier(.2,.8,.2,1) both' }}
      >
        <span className="mx-auto mb-3 block h-1 w-10 rounded-full bg-white/20" />
        <p className="mb-3 text-center text-[16px] tracking-[0.12em] text-[#f6eccd]" style={{ fontFamily: DISPLAY }}>
          {title}
        </p>
        {children}
      </div>
    </div>
  );
}

const btn = 'flex min-h-[48px] w-full items-center justify-center rounded-2xl border px-4 text-[14px] font-bold disabled:opacity-40';
const errText = (e: unknown) => (e instanceof ApiError ? (e.code === 'CONTENT_FLAGGED' ? 'その名前は使えないみたい' : e.code === 'GROUP_FULL' ? `グループは${GROUP_MAX_MEMBERS}人までだよ` : e.message) : String(e));

/** pick ダチ (a list with a check each), at most `max` */
function PickFriends({ friends, picked, onPick, max }: { friends: GroupFriend[]; picked: string[]; onPick: (ids: string[]) => void; max: number }) {
  if (!friends.length) return <p className="py-5 text-center text-[13px] text-[#dfe4ff]/70">さそえるダチが、まだいないみたい</p>;
  return (
    <div className="space-y-1.5">
      {friends.map((f) => {
        const on = picked.includes(f.id);
        const full = !on && picked.length >= max;
        return (
          <button
            key={f.id}
            disabled={full}
            onClick={() => onPick(on ? picked.filter((p) => p !== f.id) : [...picked, f.id])}
            aria-pressed={on}
            className={`flex min-h-[52px] w-full items-center gap-3 rounded-2xl border px-3 text-left transition disabled:opacity-35 ${on ? 'border-[rgba(240,215,150,.7)] bg-[rgba(240,215,150,.1)]' : 'border-white/10 bg-white/[.03]'}`}
          >
            <MiniFace src={faceSrc(f)} name={f.name} size={36} />
            <span className="min-w-0 flex-1 truncate text-[15px] text-[#f4f1ff]">
              {f.name}
              {f.character && <span className="ml-1.5 text-[11px] tracking-[0.08em] text-[#efd79a]/75">ストーリーのダチ</span>}
            </span>
            <span className={`grid h-6 w-6 place-items-center rounded-full border text-[13px] ${on ? 'border-transparent bg-[#efd79a] text-[#1a1430]' : 'border-white/25 text-transparent'}`}>✓</span>
          </button>
        );
      })}
    </div>
  );
}

/** 〔グループをつくる〕: a name and the ダチ asked in */
export function CreateGroupSheet({ friends, onClose, onMade }: { friends: GroupFriend[]; onClose: () => void; onMade: (g: DachiGroupView) => void }) {
  const [name, setName] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const make = async () => {
    setBusy(true);
    setErr(null);
    try {
      const g = await getApi().createDachiGroup({ name: name.trim(), memberIds: picked });
      groupsChanged();
      onMade(g);
    } catch (e) {
      setErr(errText(e));
    } finally {
      setBusy(false);
    }
  };
  const preview = { id: 'new', name: name.trim() || 'グループ', unread: 0, members: friends.filter((f) => picked.includes(f.id)).map((f) => ({ id: f.id, name: f.name, pic: f.avatar ?? null, talk: f.stand ? { of: f.id, stand: f.stand } : null, admin: false, me: false, dachi: true })) };
  return (
    <MoonSheet title="グループをつくる" onClose={onClose} testId="group-create">
      <div className="mb-3 flex justify-center">
        <GroupLantern group={preview} size={96} label={false} />
      </div>
      <label className="mb-3 block">
        <span className="mb-1 block text-[12px] tracking-[0.1em] text-[#dfe4ff]/70">グループの名前</span>
        <input
          value={name}
          onChange={(e) => setName(e.target.value.slice(0, GROUP_NAME_MAX))}
          placeholder="たとえば「月見部」"
          className="h-12 w-full rounded-2xl border bg-[rgba(8,10,32,.6)] px-4 text-[16px] text-[#f4f1ff] outline-none placeholder:text-white/30 focus:border-[rgba(240,215,150,.7)]"
          style={{ borderColor: GOLD }}
          data-testid="group-name"
        />
      </label>
      <p className="mb-1.5 text-[12px] tracking-[0.1em] text-[#dfe4ff]/70">
        さそうダチ（{picked.length}/{GROUP_MAX_MEMBERS - 1}）
      </p>
      <PickFriends friends={friends} picked={picked} onPick={setPicked} max={GROUP_MAX_MEMBERS - 1} />
      {err && <p className="mt-2 text-center text-[12px] text-rose-300">{err}</p>}
      <button disabled={busy || !name.trim() || !picked.length} onClick={() => void make()} className="mt-4 flex min-h-[52px] w-full items-center justify-center rounded-full text-[15px] font-black text-[#1a1430] disabled:opacity-40" style={{ background: 'linear-gradient(180deg,#fff6dc,#e9d7a6)', boxShadow: '0 0 18px rgba(255,220,150,.3)' }} data-testid="group-make">
        つくる
      </button>
    </MoonSheet>
  );
}

type Step = { kind: 'home' } | { kind: 'person'; m: DachiGroupMember } | { kind: 'invite' } | { kind: 'rename' } | { kind: 'report-group' } | { kind: 'leave' };

/**
 * The group's sheet (a tap on its name, {bati}'s 〔メンバーを見る〕 / 〔招待する〕): everyone in it; a member's row opens
 * their peek with 通報する / ブロックする (and, for a 管理者, 管理者にする / グループから外す).
 */
export function GroupSheet({ group, friends, start = 'home', onClose, onChanged, onLeft, onBlocked }: { group: DachiGroupView; friends: GroupFriend[]; start?: 'home' | 'invite'; onClose: () => void; onChanged: (g: DachiGroupView) => void; onLeft: () => void; onBlocked: (id: string) => void }) {
  const [step, setStep] = useState<Step>({ kind: start === 'invite' ? 'invite' : 'home' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [name, setName] = useState(group.name);
  const run = async (f: () => Promise<void>) => {
    setBusy(true);
    setErr(null);
    try {
      await f();
    } catch (e) {
      setErr(errText(e));
    } finally {
      setBusy(false);
    }
  };
  const changed = (g: DachiGroupView) => {
    groupsChanged();
    onChanged(g);
  };
  const inGroup = new Set(group.members.map((m) => m.id));
  const askable = friends.filter((f) => !inGroup.has(f.id));
  const title = step.kind === 'person' ? step.m.name : step.kind === 'invite' ? 'ダチを招待する' : step.kind === 'rename' ? '名前を変える' : step.kind === 'report-group' ? 'グループを通報する' : step.kind === 'leave' ? 'グループを抜ける' : group.name;
  const back = step.kind !== 'home' && (
    <button onClick={() => (setStep({ kind: 'home' }), setErr(null), setNote(null))} className="absolute left-3 top-3 grid h-11 w-11 place-items-center rounded-full text-[18px] text-[#dfe4ff]" aria-label="もどる">
      ‹
    </button>
  );
  return (
    <MoonSheet title={title} onClose={onClose} testId="group-sheet">
      {back}
      {step.kind === 'home' && (
        <>
          <p className="-mt-2 mb-3 text-center text-[12px] text-[#dfe4ff]/60">{group.members.length}人</p>
          <div className="space-y-1.5" data-testid="group-members">
            {group.members.map((m) => (
              <button key={m.id} disabled={m.me} onClick={() => setStep({ kind: 'person', m })} className="flex min-h-[52px] w-full items-center gap-3 rounded-2xl border border-white/10 bg-white/[.03] px-3 text-left disabled:opacity-100">
                <MiniFace src={faceSrc(m)} name={m.name} size={36} />
                <span className="min-w-0 flex-1 truncate text-[15px] text-[#f4f1ff]">
                  {m.name}
                  {m.me && <span className="ml-1.5 text-[12px] text-[#dfe4ff]/55">（あなた）</span>}
                </span>
                {m.admin && <span className="rounded-full border px-2 py-0.5 text-[11px] text-[#efd79a]" style={{ borderColor: GOLD }}>管理者</span>}
                {!m.me && <span className="text-[16px] text-white/35">›</span>}
              </button>
            ))}
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <button disabled={!groupRoom(group.members.length)} onClick={() => setStep({ kind: 'invite' })} className={`${btn} border-[rgba(240,215,150,.5)] text-[#f6eccd]`} data-testid="group-invite">
              ＋ 招待する
            </button>
            {group.admin ? (
              <button onClick={() => setStep({ kind: 'rename' })} className={`${btn} border-white/15 text-[#dfe4ff]`}>
                名前を変える
              </button>
            ) : (
              <span />
            )}
            <button onClick={() => void run(async () => changed({ ...group, muted: (await getApi().muteDachiGroup(group.id, !group.muted)).muted }))} disabled={busy} className={`${btn} border-white/15 text-[#dfe4ff]`} aria-pressed={group.muted} data-testid="group-mute">
              {group.muted ? '通知をオンにする' : '通知をオフにする'}
            </button>
            <button onClick={() => setStep({ kind: 'report-group' })} className={`${btn} border-white/15 text-[#dfe4ff]`}>
              通報する
            </button>
          </div>
          <button onClick={() => setStep({ kind: 'leave' })} className={`${btn} mt-2 border-rose-300/35 text-rose-200`} data-testid="group-leave">
            グループを抜ける
          </button>
        </>
      )}
      {step.kind === 'person' && (
        <PersonPeek
          m={step.m}
          admin={group.admin}
          busy={busy}
          note={note}
          onReport={(reason) => void run(async () => (await getApi().reportPerson({ userId: step.m.id, kind: 'group', reason, groupId: group.id }), setNote('とどきました。運営が確認します。')))}
          onBlock={() => void run(async () => (await getApi().blockPerson(step.m.id, true), onBlocked(step.m.id)))}
          onAdmin={() => void run(async () => (changed(await getApi().updateDachiGroup(group.id, { admin: { userId: step.m.id, on: !step.m.admin } })), setStep({ kind: 'home' })))}
          onRemove={() => void run(async () => (await getApi().removeFromDachiGroup(group.id, step.m.id), changed({ ...group, members: group.members.filter((x) => x.id !== step.m.id) }), setStep({ kind: 'home' })))}
        />
      )}
      {step.kind === 'invite' && (
        <>
          <PickFriends friends={askable} picked={picked} onPick={setPicked} max={groupRoom(group.members.length)} />
          <button disabled={busy || !picked.length} onClick={() => void run(async () => (changed(await getApi().inviteToDachiGroup(group.id, picked)), setPicked([]), setStep({ kind: 'home' })))} className="mt-4 flex min-h-[52px] w-full items-center justify-center rounded-full text-[15px] font-black text-[#1a1430] disabled:opacity-40" style={{ background: 'linear-gradient(180deg,#fff6dc,#e9d7a6)' }} data-testid="group-invite-send">
            招待する
          </button>
        </>
      )}
      {step.kind === 'rename' && (
        <>
          <input value={name} onChange={(e) => setName(e.target.value.slice(0, GROUP_NAME_MAX))} className="h-12 w-full rounded-2xl border bg-[rgba(8,10,32,.6)] px-4 text-[16px] text-[#f4f1ff] outline-none" style={{ borderColor: GOLD }} />
          <button disabled={busy || !name.trim() || name.trim() === group.name} onClick={() => void run(async () => (changed(await getApi().updateDachiGroup(group.id, { name: name.trim() })), setStep({ kind: 'home' })))} className="mt-3 flex min-h-[52px] w-full items-center justify-center rounded-full text-[15px] font-black text-[#1a1430] disabled:opacity-40" style={{ background: 'linear-gradient(180deg,#fff6dc,#e9d7a6)' }}>
            変える
          </button>
        </>
      )}
      {step.kind === 'report-group' &&
        (note ? (
          <p className="py-3 text-center text-[13px] text-[#dfe4ff]/80">{note}</p>
        ) : (
          <ReportReasons
            busy={busy}
            onPick={(reason) => {
              const by = group.members.find((m) => m.admin && !m.me) ?? group.members.find((m) => !m.me);
              if (by) void run(async () => (await getApi().reportPerson({ userId: by.id, kind: 'group', reason, groupId: group.id }), setNote('とどきました。運営が確認します。')));
            }}
          />
        ))}
      {step.kind === 'leave' && (
        <>
          <p className="mb-3 px-1 text-center text-[13px] leading-relaxed text-[#dfe4ff]/75">抜けると、このグループの会話は見られなくなります。みんなには「抜けた」とは知らされません。</p>
          <button disabled={busy} onClick={() => void run(async () => (await getApi().removeFromDachiGroup(group.id, group.members.find((m) => m.me)?.id ?? ''), groupsChanged(), onLeft()))} className={`${btn} border-rose-300/40 bg-rose-400/10 text-rose-100`} data-testid="group-leave-yes">
            抜ける
          </button>
        </>
      )}
      {err && <p className="mt-2 text-center text-[12px] text-rose-300">{err}</p>}
    </MoonSheet>
  );
}

function ReportReasons({ busy, onPick }: { busy: boolean; onPick: (r: 'mean' | 'scary' | 'other') => void }) {
  return (
    <div className="space-y-2">
      {(
        [
          ['mean', 'いやなことを言われた'],
          ['scary', 'こわい・あぶない'],
          ['other', 'そのほか'],
        ] as const
      ).map(([r, label]) => (
        <button key={r} disabled={busy} onClick={() => onPick(r)} className={`${btn} border-white/15 text-[#f4f1ff]`}>
          {label}
        </button>
      ))}
    </div>
  );
}

/** a member's peek: 通報 and ブロック one tap away; a 管理者's two more */
function PersonPeek({ m, admin, busy, note, onReport, onBlock, onAdmin, onRemove }: { m: DachiGroupMember; admin: boolean; busy: boolean; note: string | null; onReport: (r: 'mean' | 'scary' | 'other') => void; onBlock: () => void; onAdmin: () => void; onRemove: () => void }) {
  const [sub, setSub] = useState<'menu' | 'report' | 'block'>('menu');
  return (
    <div data-testid="group-person">
      <div className="mb-3 flex justify-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={dachiLookOr(m.talk ?? (m.pic ? { of: m.pic, stand: m.pic } : null), m.id, toneOf(m.id).line).stand ?? ''} alt="" className="h-36 object-contain drop-shadow-[0_8px_14px_rgba(0,0,0,.5)]" />
      </div>
      {m.character ? (
        // client 2026-12-09: a story character — nothing to report or block; a 管理者 can take them out
        admin ? (
          <button disabled={busy} onClick={onRemove} className={`${btn} border-white/15 text-[#dfe4ff]`} data-testid="group-character-out">
            グループから外す
          </button>
        ) : (
          <p className="py-2 text-center text-[13px] text-[#dfe4ff]/70">ストーリーのダチ。グループでも話せるよ</p>
        )
      ) : note ? (
        <p className="py-2 text-center text-[13px] text-[#dfe4ff]/80">{note}</p>
      ) : sub === 'report' ? (
        <ReportReasons busy={busy} onPick={onReport} />
      ) : sub === 'block' ? (
        <>
          <p className="mb-2 px-1 text-center text-[13px] leading-relaxed text-[#dfe4ff]/75">ブロックすると、おたがいの言葉はグループでも見えなくなり、ダチでもなくなります。相手には知らされません。</p>
          <button disabled={busy} onClick={onBlock} className={`${btn} border-rose-300/40 bg-rose-400/10 text-rose-100`} data-testid="group-block-yes">
            ブロックする
          </button>
        </>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <button onClick={() => setSub('report')} className={`${btn} border-white/15 text-[#f4f1ff]`}>
            通報する
          </button>
          <button onClick={() => setSub('block')} className={`${btn} border-rose-300/35 text-rose-200`} data-testid="group-block">
            ブロックする
          </button>
          {admin && (
            <button disabled={busy} onClick={onAdmin} className={`${btn} border-white/15 text-[#dfe4ff]`}>
              {m.admin ? '管理者をやめてもらう' : '管理者にする'}
            </button>
          )}
          {admin && (
            <button disabled={busy} onClick={onRemove} className={`${btn} border-white/15 text-[#dfe4ff]`}>
              グループから外す
            </button>
          )}
        </div>
      )}
    </div>
  );
}
