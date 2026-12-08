import { z } from 'zod';

/**
 * Earth mail & phone (client decision 2026-10-08): opened to each member after the ¥88 ORDER,
 * between ダチ only (people who follow each other). Mail: the API checks and keeps every message,
 * Firebase delivers it in real time. Phone: the API rings / answers / ends, Agora carries the audio.
 * No counts anywhere (client rule): unread is a dot, not a number.
 */
export type CommsPerson = { id: string; handle: string; displayName: string | null; neoForm: string | null; pic: string | null };

export type CommsStatus = {
  /** a paid member (or members-only is off) */
  open: boolean;
  /** how new mail arrives: Firebase real time, or the app checks every few seconds */
  mail: 'firebase' | 'poll';
  /** Firebase project for the web SDK (null until Firebase is set up) */
  firebaseProjectId: string | null;
  /** the Firebase web config for the app (public values), when set on the server */
  firebaseWeb: { apiKey: string; appId: string; projectId: string; authDomain: string } | null;
};

/** Someone found by their user ID, and how you two are connected (no counts). */
export type CommsFound = CommsPerson & { followedByMe: boolean; followsMe: boolean; blockedByMe: boolean };

/** Report someone (mail, a call, a ダチ voice message thread (M-R212), or the person). Kept for the team to review (P-COMMS-5). */
export const ReportBody = z.object({
  userId: z.string().uuid(),
  kind: z.enum(['mail', 'call', 'person', 'voice', 'group']),
  reason: z.enum(['mean', 'scary', 'other']),
  note: z.string().trim().max(300).default(''),
  /** client 2026-12-08: kind 'group' — the group talk it happened in (kept as the report's target) */
  groupId: z.string().uuid().optional(),
});
export type ReportBody = z.infer<typeof ReportBody>;

export const FollowBody = z.object({ on: z.boolean() });

export type CommsContact = CommsPerson & { lastText: string | null; lastAt: string | null; unread: boolean };

export type DmMessage = { id: string; fromMe: boolean; kind: 'text' | 'voice'; text: string; audioUrl: string | null; createdAt: string };

export const SendDmBody = z
  .object({ text: z.string().trim().max(500).default(''), audioUrl: z.string().url().max(500).optional() })
  .refine((b) => b.text.length > 0 || !!b.audioUrl, { message: 'empty message' });
export type SendDmBody = z.infer<typeof SendDmBody>;
