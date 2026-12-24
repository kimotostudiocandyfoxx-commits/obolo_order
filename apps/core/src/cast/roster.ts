import type { ProfilePutBody } from '@obolo/core-types';
import { FACE_PHOTO_CONSENT_VERSION } from '@obolo/core-types';
import { uuidv5 } from '../ids';

/**
 * THE DEMO CAST (owner request, Dec 2026): eight brand-new FICTIONAL adult members whose relations (name, colour, robe, 2D figure, 3D head, ears, friends, chat, works, placement)
 * the owner checks one by one. Nobody here is a real person: every face is a synthetic portrait made by an image model from the description below, used once as the "photo" of the
 * normal figure job and thrown away (the same way a member's photo is). The descriptions were checked against the lab fixtures (design/style-ac/planetmini/e2e/people.json e01-e16):
 * none is the same person type (test/cast.roster.test.ts compares them when the fixture file is present).
 *
 * Ids are deterministic (uuidv5 of "cast:<slug>:g<generation>"), so a re-run finds its own rows and a reset + re-seed makes a NEW generation (the old rows stay as the anonymous
 * tombstones the account deletion leaves, see account/delete.ts).
 */
export interface CastMember {
  slug: string;
  /** the display name: a short nickname (no real person's name) */
  name: string;
  /** a label for the owner's notes only (never stored) */
  country: string;
  gender: 'woman' | 'man';
  birth: { year: number; month: number };
  memberColor: ProfilePutBody['memberColor'];
  robeStyle: ProfilePutBody['robeStyle'];
  earsId: 'dog' | 'cat' | 'bear' | 'rabbit' | 'sheep' | 'wolf' | 'panda' | 'tiger';
  /** the portrait prompt body: "a fictional <age>-year-old ..." (the same words style as the lab fixtures) */
  photo: string;
  /** what the owner should see (hair / face), for the review sheet */
  look: string;
  /** three short lines this person sends to the hero */
  lines: [string, string, string];
  /** their first work (posted) and a private one (kept in their own Bluena) */
  works: { posted: string; private: string };
  /** an item on their own planet (placement catalogue id) */
  item: string;
}

export const CAST: readonly CastMember[] = [
  {
    slug: 'hina', name: 'ヒナ', country: 'Japan', gender: 'woman', birth: { year: 1999, month: 4 }, memberColor: 'sakura', robeStyle: 'whitish', earsId: 'dog',
    photo: 'a fictional 27-year-old Japanese woman with very long straight black hair parted in the middle with blunt eyebrow-length bangs, light warm skin, a calm gentle smile',
    look: '長いまっすぐな黒髪・ぱっつん前髪', lines: ['はじめまして、ヒナです。よろしくね', 'この前の星の絵、みたよ。やさしい色だった', 'こんど広場であそぼう'],
    works: { posted: 'さくらいろの朝', private: 'ひなたぼっこ' }, item: 'cloud-cushion',
  },
  {
    slug: 'jide', name: 'ジデ', country: 'Nigeria', gender: 'man', birth: { year: 1995, month: 7 }, memberColor: 'ruri', robeStyle: 'full', earsId: 'tiger',
    photo: 'a fictional 31-year-old Nigerian man with deep dark brown skin, very closely cropped black hair and a neat short full black beard, a broad relaxed smile',
    look: '濃い肌・短く刈った髪・短いひげ', lines: ['やあ、ジデだよ。星のうえで会えてうれしい', 'きのう作った曲、あとで聴いてみて', 'ひさしぶり、元気にしてる？'],
    works: { posted: 'ルリの夜のうた', private: 'メモがきのスケッチ' }, item: 'moon-lamp',
  },
  {
    slug: 'aiy', name: 'アイ', country: 'Turkey', gender: 'woman', birth: { year: 1998, month: 12 }, memberColor: 'fuji', robeStyle: 'whitish', earsId: 'panda',
    photo: 'a fictional 28-year-old Turkish woman with fair olive skin and dark brown eyes wearing a dusty-rose hijab neatly wrapped around the head and neck, no hair showing, a warm soft smile',
    look: 'くすんだピンクのヒジャブ', lines: ['アイです。パンダの耳、気に入ってるの', 'お茶をのみながら絵をかいてたよ', 'また見に来てね'],
    works: { posted: 'ふじいろのお茶会', private: 'ひみつのスケッチ' }, item: 'star-plush',
  },
  {
    slug: 'seble', name: 'ベテ', country: 'Ethiopia', gender: 'woman', birth: { year: 2001, month: 10 }, memberColor: 'tamago', robeStyle: 'full', earsId: 'rabbit',
    photo: 'a fictional 25-year-old Ethiopian woman with warm medium-brown skin and short natural tapered curly black hair forming a compact rounded shape close to the head, a small gold stud earring, a round soft face, a gentle shy smile',
    look: '短いテーパーの自然なカール(丸くコンパクト)', lines: ['ベテだよ！うさぎの耳にしたんだ', 'たまごいろの絵、できたよ', 'いっしょに見よう'],
    works: { posted: 'たまごいろの丘', private: 'ねむる前のらくがき' }, item: 'moon-flower',
  },
  {
    slug: 'mile', name: 'ミレ', country: 'Brazil', gender: 'woman', birth: { year: 2001, month: 9 }, memberColor: 'coral', robeStyle: 'full', earsId: 'sheep',
    photo: 'a fictional 25-year-old Brazilian woman with warm medium-brown skin and big voluminous loose dark-brown curls to the shoulders, a joyful wide smile',
    look: 'ふわふわの大きなカール', lines: ['ミレです、ひつじの耳だよ', 'この色、あなたに似合うと思う', 'ねえ、こんど音もきかせて'],
    works: { posted: 'コーラルのダンス', private: 'うみのメモ' }, item: 'moon-mailbox',
  },
  {
    slug: 'jun', name: 'ジュン', country: 'Korea', gender: 'man', birth: { year: 2000, month: 11 }, memberColor: 'mint', robeStyle: 'whitish', earsId: 'wolf',
    photo: 'a fictional 26-year-old Korean man with light skin and a neat short taper fade haircut with a little longer hair on top swept to the side, clean-shaven, a quiet polite smile',
    look: '短いフェードカット', lines: ['ジュンです。おおかみの耳にしてみた', 'ミントの色がすきなんだ', 'またチャットしよう'],
    works: { posted: 'ミントの散歩道', private: 'へやのひかり' }, item: 'telescope',
  },
  {
    slug: 'ravi', name: 'ラヴィ', country: 'India', gender: 'man', birth: { year: 1997, month: 2 }, memberColor: 'wakaba', robeStyle: 'full', earsId: 'bear',
    photo: 'a fictional 29-year-old Indian man with warm brown skin, medium-length wavy black hair swept back from the forehead and a thin neat moustache, kind dark eyes, a friendly smile',
    look: 'うしろになでつけた波うつ髪・うすいひげ', lines: ['ラヴィだよ、くまの耳をつけてみた', 'わかばの色の絵、見てほしいな', 'きょうはいい天気だね'],
    works: { posted: 'わかばのこもれび', private: 'ノートのらくがき' }, item: 'crescent-shelf',
  },
  {
    slug: 'diego', name: 'ディエ', country: 'Mexico', gender: 'man', birth: { year: 2003, month: 6 }, memberColor: 'sky', robeStyle: 'whitish', earsId: 'cat',
    photo: 'a fictional 23-year-old Mexican man with tan skin and straight black hair worn long enough to be tied back in a small man bun, a light stubble, an easygoing grin',
    look: 'まとめた長めの髪（お団子）・うすい無精ひげ', lines: ['ディエだよ、ねこの耳にした', 'そらいろの絵、できたよ', 'ひまなときに遊ぼうね'],
    works: { posted: 'そらいろのひこうき', private: 'ゆうやけのメモ' }, item: 'planet-stand',
  },
];

/** the pilot = the first two (a long straight-haired face and a dark-skinned bearded face: the two kinds the model is most likely to get wrong) */
export const PILOT = 2;

export const CAST_NAMESPACE = '3f6f1a0e-7b7a-4c9e-9f4b-0c1d2e3f4a5b';
export const castIdOf = (slug: string, gen: number): string => uuidv5(`cast:${slug}:g${gen}`, CAST_NAMESPACE);
export const MAX_GEN = 20;

/** the portrait prompt (the lab fixtures' wording): no ears, no sunglasses (the figure job paints them), never a real person */
export const portraitPrompt = (m: CastMember): string =>
  `A plain studio passport-style colour photo of ${m.photo}, head and shoulders, plain t-shirt, centred, neutral light grey background, soft even light, natural skin texture, sharp focus. A fictional person, not a real person.`;

/** the PUT /v1/me/profile body of a cast member (adult face avatar, round sunglasses on the eyes, the photo-consent card both boxes ticked: the operator confirms for a synthetic person) */
export function profileBodyOf(m: CastMember): ProfilePutBody {
  return {
    displayName: m.name,
    birth: m.birth,
    memberColor: m.memberColor,
    robeStyle: m.robeStyle,
    avatar: { kind: 'face' },
    faceConsent: { version: '1', guardianPermissionChecked: false, photoConsent: { version: FACE_PHOTO_CONSENT_VERSION, adultConfirmed: true, ownFaceConfirmed: true } },
    glassesId: 'round',
    glassesWear: 'eyes',
    earsId: m.earsId,
  } as ProfilePutBody;
}

/** per member estimate (yen): the portrait, the figure (with its critic), the 3D head */
export const EST = { photo: 5, figure: 5.2, head: 60 } as const;
export const ESTIMATE_PER_MEMBER = EST.photo + EST.figure + EST.head;

/** the member colour as a pastel for the generated work pictures (no text, shapes only) */
export const COLOUR_HEX: Record<CastMember['memberColor'], string> = {
  sakura: '#f6b8c8', coral: '#f58f84', tamago: '#f8de7e', wakaba: '#a8d86e', mint: '#8fe0c0', sky: '#8ec9f0', fuji: '#b9a6e8', ruri: '#5b7bd6',
};

/** free checks of the roster itself (the dry stage and the tests): returns the problems, empty = fine */
export function rosterProblems(r: readonly CastMember[] = CAST): string[] {
  const p: string[] = [];
  const uniq = (k: string, vals: string[]) => { if (new Set(vals).size !== vals.length) p.push(`${k} not unique`); };
  if (r.length !== 8) p.push(`expected 8 members, got ${r.length}`);
  uniq('colour', r.map((m) => m.memberColor));
  uniq('animal', r.map((m) => m.earsId));
  uniq('country', r.map((m) => m.country));
  uniq('name', r.map((m) => m.name));
  uniq('slug', r.map((m) => m.slug));
  uniq('photo', r.map((m) => m.photo));
  if (r.filter((m) => m.gender === 'woman').length !== 4) p.push('need 4 women');
  if (r.filter((m) => m.robeStyle === 'whitish').length !== 4) p.push('need 4 whitish robes');
  for (const m of r) {
    if (!/fictional/.test(m.photo)) p.push(`${m.slug}: the portrait must be described as fictional`);
    const age = Number(/(\d+)-year-old/.exec(m.photo)?.[1]);
    const now = new Date('2026-12-24T00:00:00Z');
    const real = now.getUTCFullYear() - m.birth.year - (now.getUTCMonth() + 1 < m.birth.month ? 1 : 0);
    if (!(real >= 21)) p.push(`${m.slug}: must be an adult (21+ here), is ${real}`);
    if (Math.abs(age - real) > 1) p.push(`${m.slug}: described age ${age} differs from the birth date`);
  }
  return p;
}
