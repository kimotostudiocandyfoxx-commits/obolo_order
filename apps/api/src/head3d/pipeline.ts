import type { BackgroundRemover, GeneratedImage, ImageProvider, LlmProvider } from '@obolo/ai';
import { alphaGate, cleanViews, declothe, jsonOf, matchSkin, sideBySide, type Lab } from './gates';
import type { TierDeriver, Tiers } from './deriver';
import { HEAD3D_FRONT_QUESTION, HEAD3D_VIEWS_QUESTION, head3dFrontPrompt, head3dSidePrompt } from './prompts';
import { TRIPO_FACE_LIMIT, type TripoMaker } from './tripo';

/** hard cap per user per look (owner OK 2026-12-19) */
export const HEAD3D_CAP_YEN = 120;
/** at most 2 Tripo calls per look (spec §6) */
export const HEAD3D_TRIPO_CALLS = 2;
/** picture tries per view: the first + one re-roll with the failure words */
export const HEAD3D_VIEW_TRIES = 2;
/** measured in the e2e test (2026-12-19, ¥155/USD; production FX 160 adds ~3 %): yen per call, picture + cut-out */
export const HEAD3D_PRICE = { front: 5.4, side: 4.9, critic: 0.5, tripo: 47 } as const;

export type Head3dRun = {
  ok: boolean;
  /** the step that stopped it (flagged: a person looks; the member keeps the 2D look) */
  why?: string;
  yen: number;
  tries: Record<'front' | 'left' | 'back' | 'critic' | 'tripo', number>;
  cover: 'hijab' | 'turban' | null;
  views?: { front: Buffer; left: Buffer; back: Buffer };
  tiers?: Tiers;
};

export type Head3dDeps = {
  painter: ImageProvider;
  cutter: BackgroundRemover;
  critic?: LlmProvider | null;
  tripo: TripoMaker;
  deriver: TierDeriver;
  /** the chibi style reference (the approved Jupiter chibi) */
  chibiStyle: GeneratedImage;
  /** the eye measure of the clean front view (fractions of its height), for the neck line; none = the skin-slice finder */
  eyes?: (frontView: Buffer) => Promise<{ eyeY: number; eyeFrac: number } | null>;
  /** the skin colour of a painted face (CIE Lab); with it the chibi views keep the painted head's skin tone (matchSkin) */
  skin?: (img: Buffer) => Promise<Lab | null>;
};


const png = (b: Buffer): GeneratedImage => ({ data: b, mime: 'image/png' });

/**
 * Steps 2-7 of the spec for one member (pure of the database and storage: Head3dService stores and records). Input is
 * the member's PAINTED head (Persona v7 front, or the painted non-photo look) — never a photo.
 * Every paid call is counted against HEAD3D_CAP_YEN before it is made; over the cap = flagged, nothing more is paid.
 */
export class Head3dPipeline {
  constructor(private readonly d: Head3dDeps) {}

  async run(painted: GeneratedImage, spentBefore = 0): Promise<Head3dRun> {
    const run: Head3dRun = { ok: false, yen: spentBefore, tries: { front: 0, left: 0, back: 0, critic: 0, tripo: 0 }, cover: null };
    const pay = (step: keyof typeof HEAD3D_PRICE) => {
      if (run.yen + HEAD3D_PRICE[step] > HEAD3D_CAP_YEN) throw new CapError(step);
      run.yen += HEAD3D_PRICE[step];
    };
    try {
      // 2. chibi front: local alpha gate + the critic (hat removed, covering kept, no clothes, gentle face, likeness)
      let extra = '';
      let front: Buffer | null = null;
      for (let t = 0; t < HEAD3D_VIEW_TRIES && !front; t++) {
        pay('front');
        run.tries.front++;
        let pic = await this.cut(await this.d.painter.generate(head3dFrontPrompt(extra), 11 + t, [painted, this.d.chibiStyle]));
        const q = await this.ask(await sideBySide([painted.data, pic]), HEAD3D_FRONT_QUESTION, run, pay);
        if (q && (q.cover === 'hijab' || q.cover === 'turban')) run.cover = q.cover;
        // fix (b): a flat black top under long braids / locs painted out locally — never with a hijab / turban (a black
        // covering legitimately reaches the bottom of the picture; deep-skin check 2026-12-19, d02 black hijab)
        if (!run.cover) pic = (await declothe(pic)).png;
        const a = await alphaGate(pic, !!run.cover);
        const fails = frontFails(a.ok ? '' : a.why, q, run.cover);
        if (!fails.length) front = pic;
        else extra = fails.join('; ');
      }
      if (!front) return { ...run, why: `front: ${extra}` };
      // skin tone: the chibi's skin moved to the painted head's (deep skins drifted lighter / more orange), all views alike
      const skinTo = this.d.skin ? await this.d.skin(painted.data).catch(() => null) : null;
      const skinFrom = skinTo && this.d.skin ? await this.d.skin(front).catch(() => null) : null;
      const keepTone = async (b: Buffer) => (skinTo && skinFrom ? (await matchSkin(b, skinFrom, skinTo)).png : b);
      front = await keepTone(front);
      // 3. left + back from the front; one critic on the three; a failing view is painted once more
      const fixes: Record<'left' | 'back', string> = { left: '', back: '' };
      const got: Partial<Record<'left' | 'back', Buffer>> = {};
      for (let round = 0; round < HEAD3D_VIEW_TRIES; round++) {
        const need = (['left', 'back'] as const).filter((s) => !got[s]);
        for (const s of need) {
          pay('side');
          run.tries[s]++;
          let pic = await this.cut(await this.d.painter.generate(head3dSidePrompt(s, fixes[s]), 21 + round * 2 + (s === 'back' ? 1 : 0), [png(front), painted]));
          if (!run.cover) pic = (await declothe(pic)).png;
          const a = await alphaGate(pic, !!run.cover);
          if (a.ok || round === HEAD3D_VIEW_TRIES - 1) got[s] = pic;
          else fixes[s] = a.why;
        }
        if (!got.left || !got.back) continue;
        if (round === HEAD3D_VIEW_TRIES - 1) break;
        const q = await this.ask(await sideBySide([front, got.left, got.back], 384), HEAD3D_VIEWS_QUESTION, run, pay);
        const leftBad = !!q && (q.leftOk === false || q.hat === true || q.clothes === true);
        const backBad = !!q && (q.backOk === false || q.clothes === true);
        if (!leftBad && !backBad) break;
        if (leftBad) (got.left = undefined), (fixes.left = `${String(q?.why ?? '')} The nose must point to the LEFT edge, a true 90-degree profile, no hat.`);
        if (backBad) (got.back = undefined), (fixes.back = `${String(q?.why ?? '')} Only the back of the head, no face.`);
      }
      if (!got.left || !got.back) return { ...run, why: 'side views' };
      run.views = { front, left: got.left, back: got.back };
      // 4-5. clean views -> Tripo (the R master), at most HEAD3D_TRIPO_CALLS
      const views = await cleanViews(front, await keepTone(got.left), await keepTone(got.back));
      let master: Buffer | null = null;
      let lastErr = '';
      for (let t = 0; t < HEAD3D_TRIPO_CALLS && !master; t++) {
        pay('tripo');
        run.tries.tripo++;
        try {
          const r = await this.d.tripo.make(views, TRIPO_FACE_LIMIT);
          // Tripo's own price when it reports one (the estimate was counted before the call)
          if (r.usd > 0) run.yen += r.usd * 155 - HEAD3D_PRICE.tripo;
          master = r.glb;
        } catch (e) {
          lastErr = String(e).slice(0, 160);
        }
      }
      if (!master) return { ...run, why: `tripo: ${lastErr}` };
      // 7. tiers on our CPU (one retry); 6 (cleanup) and 8 (final look check) are TODO in the job image (spec §11)
      let tiers: Tiers | null = null;
      const eyes = this.d.eyes ? await this.d.eyes(views[0]).catch(() => null) : null;
      for (let t = 0; t < 2 && !tiers; t++) tiers = await this.d.deriver.derive(master, eyes).catch(() => null);
      if (!tiers) return { ...run, why: 'tiers' };
      // the seat on the body (packages/shared head3dSeat, computed on R by the deriver): a head whose seat still fails its
      // QA after the automatic correction (the clamp to the neck) is flagged, never shown (owner 2026-12-19: profile making
      // is core; a wrong neck must not reach a member)
      const sq = tiers.stats?.seatQa as { ok?: boolean; fails?: string[] } | undefined;
      if (sq && sq.ok === false) return { ...run, tiers, why: `seat: ${(sq.fails ?? []).join('; ')}` };
      return { ...run, ok: true, tiers };
    } catch (e) {
      if (e instanceof CapError) return { ...run, why: `cap ¥${HEAD3D_CAP_YEN} before ${e.step}` };
      return { ...run, why: String(e).slice(0, 200) };
    }
  }

  private async cut(img: GeneratedImage): Promise<Buffer> {
    return (await this.d.cutter.remove(img)).data;
  }

  /** the vision critic (one picture); no critic or an unreadable answer = no verdict (the local gates still hold) */
  private async ask(pic: Buffer, question: string, run: Head3dRun, pay: (s: 'critic') => void): Promise<Record<string, unknown> | null> {
    if (!this.d.critic?.perceive) return null;
    pay('critic');
    run.tries.critic++;
    const text = await this.d.critic.perceive({ mime: 'image/jpeg', data: pic }, question).catch(() => '');
    return jsonOf(text);
  }
}

class CapError extends Error {
  constructor(readonly step: string) {
    super(`cap before ${step}`);
  }
}

/** the front's failure words (they go into the re-roll's prompt) */
export function frontFails(alphaWhy: string, q: Record<string, unknown> | null, cover: 'hijab' | 'turban' | null): string[] {
  const f: string[] = [];
  if (alphaWhy) f.push(alphaWhy);
  if (!q) return f;
  if (q.oneHead === false) f.push('draw exactly one head');
  if (q.hat === true) f.push('remove the hat or cap completely, show natural hair');
  if (q.coverKept === false && cover) f.push(`keep the ${cover} exactly`);
  if (q.clothes === true) f.push('no clothes, no collar, no shoulders: the picture ends at the short neck');
  if (q.gentle === false) f.push('soft open eyes and a small closed-mouth smile');
  if (q.glassesKept === false) f.push('keep the glasses');
  if (typeof q.likeness === 'number' && q.likeness < 5) f.push('make the face clearly the same person');
  return f;
}
