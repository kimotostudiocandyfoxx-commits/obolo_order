import type { Work } from '@/components/atelier/work';

/**
 * M-R401 / M-R403 (days 4–7): what a making in {bati}'s chat tells the story — the flags its script branches on. Read
 * off the works the chat hands back (AtelierShell story mode onDone): the first ready work of the step's kind, and the
 * works it was made from (WorkMaterial). `prior` reads a story value of an earlier day (vars.story, e.g. 'd4.f_d05_from').
 *   art   (day 4, D05-S007)  f_d05_art made / none, f_d05_from colorin (from yesterday's kororin) / photo / auto
 *   song  (day 5, D06-S006)  f_d06_song made / none, f_d06_jacket d05art (an art as its jacket) / other
 *   video (day 6, D07-S004)  f_d07_mv made / none, f_d07_song d06song (a song as its music) / other / auto, f_d07_style
 *                            misako (MISAKO⭐︎'s spell read with the compass; M-R407, was mikie) / talk / auto, f_d07_link
 *                            all / jupiter / other
 *   radio (day 7, D07V-S003) f_d07v_show made / none, f_d07v_voice colorin / readname (M-R497's four buttons; before:
 *                            voice / text / songonly)
 * Nothing made (the chat closed, every try failed): the kind's flag is none and its other flags are left alone.
 */
export type ReportKind = 'art' | 'song' | 'video' | 'radio';

/** M-R407: the day-5 song's id (what KIMORIN⭐︎ sings again, D06-S006) and its KIMORIN⭐︎ version being ready */
export const FEAT_SONG_KEY = 'f_d06_song_id';
export const FEAT_READY_KEY = 'f_d06_feat_ready';

export function readyOf(kind: string, works: readonly Work[]): Work | undefined {
  // M-D001: an MV's cuts (the アート魔法's step, before its ムービー魔法) are not the MV yet
  return works.find((w) => w.kind === kind && w.status === 'ready' && !w.cuts);
}

const madeFrom = (w: Work, kind: string) => (w.materials ?? []).some((m) => m.kind === kind);

export function atelierReport(kind: ReportKind, works: readonly Work[], prior: (key: string) => string | undefined, now: Record<string, string> = {}): Record<string, string> {
  const w = readyOf(kind, works);
  if (kind === 'art') {
    if (!w) return { f_d05_art: 'none' };
    const from = madeFrom(w, 'voice') ? 'colorin' : madeFrom(w, 'image') || !!w.ref?.mediaId ? 'photo' : 'auto';
    return { f_d05_art: 'made', f_d05_from: from };
  }
  if (kind === 'song') {
    if (!w) return { f_d06_song: 'none' };
    return { f_d06_song: 'made', f_d06_jacket: madeFrom(w, 'art') ? 'd05art' : 'other' };
  }
  if (kind === 'video') {
    if (!w) return { f_d07_mv: 'none' };
    // the music: a song of Bluena (yesterday's, as the script offers it) unless {bati} chose one
    const song = madeFrom(w, 'song') ? 'd06song' : (now.f_d07_song ?? 'auto');
    // M-R407: the Mars MV is MISAKO⭐︎'s (a spell read from MIKIE's of before counts the same)
    const misako = /misako|ミサコ|mikie|ミキ/i;
    const style = misako.test(w.ref?.style ?? '') || (w.spell ?? []).some((s) => misako.test(JSON.stringify(s))) ? 'misako' : w.prompt?.trim() ? 'talk' : 'auto';
    const toJupiter = prior('d5.f_d06_song') === 'made' && prior('d5.f_d06_jacket') === 'd05art' && song === 'd06song';
    const link = toJupiter && prior('d4.f_d05_from') === 'colorin' ? 'all' : toJupiter ? 'jupiter' : 'other';
    return { f_d07_mv: 'made', f_d07_song: song, f_d07_style: style, f_d07_link: link };
  }
  // radio
  if (!w) return { f_d07v_show: 'none' };
  // M-R497: the four-button radio says which left disc it played
  if (w.ref?.radioVoice) return { f_d07v_show: 'made', f_d07v_voice: w.ref.radioVoice };
  const said = !!(w.text?.trim() || w.prompt?.trim());
  const voice = w.voice?.using === 'own' || w.audio ? (said ? 'voice' : 'songonly') : w.text?.trim() ? 'text' : 'songonly';
  return { f_d07v_show: 'made', f_d07v_voice: voice };
}
