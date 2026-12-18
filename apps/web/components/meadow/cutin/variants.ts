/** The existing cut-in patterns in the codebase, inventoried for the meadow friend-tap gallery (/lab/cutin-gallery). */
export type CutinKind = 'anime' | 'comic' | 'styled' | 'ink' | 'inkgold';
export type CutinVariant = {
  id: string;
  name: string;
  kind: CutinKind;
  /** variant detail: anime mood band / comic device / style */
  sub: string;
  seconds: string;
  enter: string;
  sound: string;
  fx: string;
  /** plain Japanese, one line */
  ja: string;
  /** where it lives */
  src: string;
  /** how big it is on screen */
  size: 'band' | 'panel' | 'full' | 'slash';
};

export const BANDS = {
  joy: { c: '#f59ab8', b0: '#1a0c1e', b1: '#3b1428', edge: '#ffd9e6', deco: 'sparkle' as const },
  surprise: { c: '#46d2ff', b0: '#030a1c', b1: '#071a3a', edge: '#d8f8ff', deco: 'speed' as const },
  moved: { c: '#c9a0ff', b0: '#0a0620', b1: '#1e1040', edge: '#efe2ff', deco: 'glow' as const },
  magic: { c: '#8fe3ff', b0: '#020a1a', b1: '#0a2036', edge: '#e8fbff', deco: 'rune' as const },
};

export const VARIANTS: CutinVariant[] = [
  { id: 'A', name: 'アニメ帯 / よろこび', kind: 'anime', sub: 'joy', seconds: '1.7s', enter: '右からスライド、少し揺れて、0.8秒で細い帯に縮み、右へ退場', sound: 'chime (きらん)', fx: '暗い帯 + 筆のふち + きらきら飾り + 顔のバストアップ(頭が帯の上に少し出る) + タイトル1文字ずつ', ja: '暗い帯がシュッと入り、顔のアップとタイトルが出る。いちばん落ち着いた定番。', src: 'components/player/stage/AnimeCutIn.tsx + dachi/ChatFx.tsx', size: 'band' },
  { id: 'B', name: 'アニメ帯 / おどろき', kind: 'anime', sub: 'surprise', seconds: '1.7s', enter: 'Aと同じ', sound: 'chime', fx: 'シアン色 + 集中線の飾り', ja: 'Aの色違い。青く速い印象。', src: 'dachi/ChatFx.tsx CUT_BANDS.surprise', size: 'band' },
  { id: 'C', name: 'アニメ帯 / かんどう', kind: 'anime', sub: 'moved', seconds: '1.7s', enter: 'Aと同じ', sound: 'chime', fx: '藍紫 + やわらかい飾り', ja: 'Aの色違い。しっとり。', src: 'dachi/ChatFx.tsx CUT_BANDS.moved', size: 'band' },
  { id: 'D', name: 'アニメ帯 / まほう', kind: 'anime', sub: 'magic', seconds: '1.7s', enter: 'Aと同じ', sound: 'chime', fx: '月銀 + ルーン飾り', ja: 'Aの色違い。魔法の雰囲気でブルーナ世界に合う。', src: 'dachi/ChatFx.tsx CUT_BANDS.magic', size: 'band' },
  { id: 'E', name: 'アニメ帯 / とくべつ', kind: 'anime', sub: 'special', seconds: '1.7s (金の筆の嵐 0.9s)', enter: 'Aに加え、金の筆ストロークが集中線のように寄ってくる', sound: 'chime', fx: '金の筆の嵐 (特別な瞬間だけ・会話で1回)', ja: '特別な瞬間用。毎回出すには派手。', src: 'brushui/GoldStorm.tsx via AnimeCutIn special', size: 'band' },
  { id: 'F', name: 'コミック / パネル', kind: 'comic', sub: 'panel', seconds: '1.7s', enter: '回転しながらポンと拡大、右へ退場', sound: 'boing (ぼよん)', fx: '斜めのコマ + 色の放射線 + 顔がはねる + 文字がスタンプ', ja: 'マンガのコマ。笑い向き。', src: 'ChatFx.tsx ComicCut', size: 'panel' },
  { id: 'G', name: 'コミック / 集中線', kind: 'comic', sub: 'focus', seconds: '1.7s', enter: 'Fと同じ', sound: 'boing', fx: '黒い集中線が顔に寄る', ja: 'びっくり向き。', src: 'ChatFx.tsx ComicCut', size: 'panel' },
  { id: 'H', name: 'コミック / ガーン', kind: 'comic', sub: 'gaan', seconds: '1.7s', enter: 'Fと同じ', sound: 'boing', fx: '縦の暗い縞 + 顔が沈む + 文字が垂れる', ja: 'ショック向き。タイトル紹介には暗すぎる。', src: 'ChatFx.tsx ComicCut', size: 'panel' },
  { id: 'I', name: 'コミック / ポップ', kind: 'comic', sub: 'pop', seconds: '1.7s', enter: 'Fと同じ', sound: 'boing', fx: 'ハーフトーン + 星のバースト', ja: 'ポップで明るい。', src: 'ChatFx.tsx ComicCut', size: 'panel' },
  { id: 'J', name: 'コミック / ななめ割り', kind: 'comic', sub: 'split', seconds: '1.7s', enter: 'Fと同じ(顔が横からのぞく)', sound: 'boing', fx: '斜め2色割り', ja: '顔が横から出てくる。', src: 'ChatFx.tsx ComicCut', size: 'panel' },
  { id: 'K', name: 'コミック / 目ズーム', kind: 'comic', sub: 'zoomin', seconds: '1.7s', enter: '黒帯2本の間に目のアップ', sound: 'boing', fx: '目の細いコマ + 小さな字幕', ja: '顔が見えにくい。今回の用途には不向き。', src: 'ChatFx.tsx ComicCut', size: 'panel' },
  { id: 'L', name: '必殺技 / 神々しい', kind: 'styled', sub: 'divine', seconds: '2.4s', enter: '渦 + 光のバースト + ポーズにズーム + 金のバナー', sound: 'なし(チャットのSEなし)', fx: '全画面のRPG風必殺技。全身ポーズ絵が必要', ja: '全画面で派手。メドウでは画面を塞ぐので不向き。ポーズ絵も友達には無い。', src: 'components/talk/RpgCutIn.tsx', size: 'full' },
  { id: 'M', name: '必殺技 / バトル漫画', kind: 'styled', sub: 'manga', seconds: '2.4s', enter: '集中線 + 擬音 + ポーズ', sound: 'なし', fx: '全画面のバトル漫画風', ja: 'Lと同じ理由で不向き。', src: 'components/talk/StyleFx.tsx MangaCutIn', size: 'full' },
  { id: 'N', name: '筆のスラッシュ', kind: 'ink', sub: 'ink', seconds: '2.2s', enter: '墨の太い一筆が斜めに左から右へ走り、ナイフで縁取られ、星が飛ぶ。右へ抜ける。タップでスキップ', sound: 'brushui cutin.mp3 (紙と筆の音)', fx: 'タイトル(筆書体) + サブ行 + 横に画像。暗い背景幕0.28', ja: '筆UIの定番カットイン。画面中央を横切る。', src: 'components/brushui/InkCutIn.tsx', size: 'slash' },
  { id: 'O', name: '金の筆スラッシュ', kind: 'inkgold', sub: 'gold', seconds: '2.4s', enter: '金の筆の嵐 + 金の板', sound: 'brushui cutin.mp3', fx: '金板 + 墨文字 + 金の筆ストローク', ja: '特別用。派手。', src: 'components/brushui/InkGoldCutIn.tsx', size: 'slash' },
  { id: 'P', name: 'ショー帯 (惑星の色)', kind: 'anime', sub: 'show', seconds: '1.7s (ショーは~2.8s)', enter: 'Aと同じ、ただしムードの色なし(惑星の色)', sound: '各ショーのSE', fx: '惑星の暗い帯 + 顔 + タイトル', ja: '木星などのショーで使っている帯。', src: 'player/JupiterShow.tsx など', size: 'band' },
];
