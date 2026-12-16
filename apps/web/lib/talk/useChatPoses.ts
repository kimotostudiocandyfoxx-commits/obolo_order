'use client';

import { useEffect, useMemo, useState } from 'react';
import { getApi } from '@/lib/api';
import { castPoseUrl, type ChatStyle } from './chatStyle';

export type StylePoses = Record<string, Partial<Record<1 | 2 | 3, string>>>;
/** who stands in the chat: the talk's own id for them, their user id (a member), or a story character's id */
export type PoseWho = { pid: string; user?: string | null; cast?: string | null };
/**
 * each person's style (by the talk's id; アニメ left out) and their poses; brushOf: who speaks in 筆 (no poses: their own
 * look); liveOf (client 2026-12-14): who speaks in ライブ — 筆's words with their own moving figure (they are in brushOf too)
 */
export type ChatStyles = { styleOf: Record<string, 'divine' | 'manga'>; poses: StylePoses; brushOf: Record<string, true>; liveOf: Record<string, true> };
const NONE = (): ChatStyles => ({ styleOf: {}, poses: {}, brushOf: {}, liveOf: {} });

/** ask again while a styled member's poses are still being painted (their own purchase): every 30 s, at most this many times */
const AGAIN_MS = 30_000;
const AGAIN_MAX = 6;

/**
 * client 2026-12-13 — 「チャットの演出」 per sender: every member in the style THEY chose, in their stored poses
 * (POST /me/chat-poses — never paints, never charges; until a member's poses are there they stand in their own look).
 * The story cast speak to the viewer in the viewer's own style (`own`), in poses made in advance.
 */
export function useChatPoses(own: ChatStyle, who: PoseWho[]): ChatStyles {
  const key = who.map((w) => `${w.pid}:${w.user ?? ''}:${w.cast ?? ''}`).join('|');
  const cast = useMemo<ChatStyles>(() => {
    const out: ChatStyles = NONE();
    if (own === 'anime') return out;
    // ライブ: the story cast speak to the viewer with 筆's words and their own art (their figures are not rigged yet)
    if (own === 'live') {
      for (const w of who) if (w.cast) (out.brushOf[w.pid] = true), (out.liveOf[w.pid] = true);
      return out;
    }
    // 筆: the story cast speak to the viewer in brush too (their own art, nothing painted)
    if (own === 'brush') {
      for (const w of who) if (w.cast) out.brushOf[w.pid] = true;
      return out;
    }
    for (const w of who)
      if (w.cast) {
        const set: Partial<Record<1 | 2 | 3, string>> = {};
        for (const l of [1, 2, 3] as const) {
          const u = castPoseUrl(own, w.cast, l);
          if (u) set[l] = u;
        }
        if (Object.keys(set).length) {
          out.styleOf[w.pid] = own;
          out.poses[w.pid] = set;
        }
      }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [own, key]);
  const [members, setMembers] = useState<ChatStyles>(NONE);
  useEffect(() => {
    const users = who.filter((w) => !w.cast && w.user);
    if (!users.length) return;
    let stop = false;
    let n = 0;
    let timer = 0;
    const ask = async () => {
      n++;
      try {
        const r = await getApi().chatPoses([...new Set(users.map((w) => w.user!))]);
        if (stop) return;
        const out: ChatStyles = NONE();
        let painting = false;
        for (const w of users) {
          const p = r.people[w.user!];
          if (!p || p.style === 'anime') continue;
          if (p.style === 'brush' || p.style === 'live') {
            out.brushOf[w.pid] = true;
            if (p.style === 'live') out.liveOf[w.pid] = true;
            continue;
          }
          out.styleOf[w.pid] = p.style;
          out.poses[w.pid] = p.poses;
          if (Object.keys(p.poses).length < 3) painting = true;
        }
        setMembers(out);
        if (painting && n < AGAIN_MAX) timer = window.setTimeout(ask, AGAIN_MS);
      } catch {
        /* the chat goes on in アニメ, in their own looks */
      }
    };
    void ask();
    return () => {
      stop = true;
      window.clearTimeout(timer);
    };
    // own: the viewer changed their own style in settings — ask again (their own line follows at once)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, own]);
  return useMemo(() => ({ styleOf: { ...members.styleOf, ...cast.styleOf }, poses: { ...members.poses, ...cast.poses }, brushOf: { ...members.brushOf, ...cast.brushOf }, liveOf: { ...members.liveOf, ...cast.liveOf } }), [members, cast]);
}
