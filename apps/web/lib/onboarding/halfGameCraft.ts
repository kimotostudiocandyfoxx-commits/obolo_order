import type { Step } from './script';

const say = (who: 'OBOLON' | 'バティ2', text: string): Step => ({ t: 'say', who, text });

/**
 * 半月編 H5 (story P06/c01.md, M-R494 / M-R496 / M-R502): the 中級 game (HALF-S008, Neptune) and craft (HALF-S009,
 * Uranus). Each: {bati2} glows silver, OBOLON names the magic, the telop and the silver letters in the spellbook, the
 * answers, the spell card with 〔使う〕〔やめる〕 (no numbers; no mana left → M-R401's way: it waits, the scene paused), the
 * silver circle, then the work (step 'halfwork': paid once with the server's quote, no remake, the magic marked learned).
 * The craft goes straight on to HALF-S010 (no 88 minutes: components/half/HalfStory).
 */
export const HALF_S008: Step[] = [
  { t: 'scene', id: 'HALF-S008' },
  { t: 'bgm', track: 'moon' },
  { t: 'still', image: 's/moon-temple' },
  { t: 'sprite', image: ['obolon', '@bati'] },
  // {bati2}の体が、銀色に光る
  { t: 'se', sound: 'sparkle' },
  say('OBOLON', '、、、音で、遊ぶ魔法だ。'),
  { t: 'caption', text: '{bati2}が『中級ゲーム魔法』を覚えた' },
  // スペルブックの『ゲーム魔法』のページに、銀の文字
  { t: 'se', sound: 'gem-hum' },
  say('バティ2', '{name}の曲で、リズムゲームを作ろう。'),
  say('バティ2', '1面は、最初の旅の曲。2面は、この前の曲。'),
  { t: 'label', id: 'half-game-ask' },
  say('バティ2', 'どんな世界で、遊ぶ？'),
  // 答えの札：〔森〕〔海の中〕〔空〕〔宇宙〕〔おまかせ〕（マイクで話してもいい）
  { t: 'choice', key: 'half_game_world', voice: true, options: [{ label: '森' }, { label: '海の中' }, { label: '空' }, { label: '宇宙' }, { label: 'おまかせ' }] },
  say('バティ2', '遊び方は？'),
  // 答えの札（小さな動く見本つき）：〔星を集める〕〔タイミングよくタップ〕〔ジャンプでよける〕
  { t: 'choice', key: 'half_game_mode', options: [{ label: '星を集める' }, { label: 'タイミングよくタップ' }, { label: 'ジャンプでよける' }] },
  say('バティ2', 'いいね。主役は、{name}。僕も、出るよ。'),
  // チャットに、スペルの札。下に、丸のガイドと〔使う〕〔やめる〕（数字は出さない：M-R502）
  { t: 'choice', key: 'f_half_game_mana', prompt: 'スペル：{name}の曲で、リズムゲーム', options: [{ label: '使う', goto: 'half-game-cast', short: 'half-game-gem' }, { label: 'やめる', goto: 'half-game-ask' }] },
  // M-R401: no mana left — the spell waits; the scene pauses here and comes back when there is mana again
  { t: 'label', id: 'half-game-gem' },
  { t: 'notice', text: 'マナジェムが、光っていない。マナがたまったら、ここから続けよう' },
  { t: 'pause', resume: 'half-game-ask' },
  { t: 'label', id: 'half-game-cast' },
  { t: 'cast', key: 'f_half_game_cast', magic: 'game', tone: 'silver' },
  say('バティ2', '〈スペル〉——ここに、リズムを。'),
  // チャットに、ゲームのカード → テロップ：遊んでみよう → 1面：最初の旅の曲（約30秒）。2面：中級の曲（約20秒）
  { t: 'halfwork', what: 'game', key: 'f_half_game', answers: ['half_game_world', 'half_game_mode'] },
  { t: 'branch', key: 'f_half_game', cases: { made: 'half-game-made' }, otherwise: 'half-game-later' },
  { t: 'label', id: 'half-game-later' },
  { t: 'pause', resume: 'half-game-cast' },
  { t: 'label', id: 'half-game-made' },
  say('バティ2', '……クリア。さすがだ。'),
  say('バティ2', '上級になったら、もっと自由に、どんなゲームでも作れるよ。'),
  say('バティ2', '海王星に、飛ばそう。'),
  { t: 'se', sound: 'whoosh' },
  say('OBOLON', '、、、無事に、海王星へ、飛んだな。'),
  { t: 'set', key: 'f_half', value: '7' },
  { t: 'end' },
];

export const HALF_S009: Step[] = [
  { t: 'scene', id: 'HALF-S009' },
  { t: 'bgm', track: 'moon' },
  { t: 'still', image: 's/moon-temple' },
  { t: 'sprite', image: ['obolon', '@bati'] },
  // {bati2}の体が、銀色に光る
  { t: 'se', sound: 'sparkle' },
  say('OBOLON', '、、、形のある物を、生み出す魔法だ。'),
  { t: 'caption', text: '{bati2}が『中級クラフト魔法』を覚えた' },
  // スペルブックの『クラフト魔法』のページに、銀の文字
  { t: 'se', sound: 'gem-hum' },
  say('バティ2', '{name}のお店に並べる物を、一つ作ろう。'),
  { t: 'label', id: 'half-craft-ask' },
  say('バティ2', '何を作る？　ペン、扇子、帽子、服……なんでもいい。'),
  // 答えの札：〔話してみる〕〔おまかせ〕 — {name}が話す。言った言葉が、そのまま吹き出しになる
  { t: 'choice', key: 'half_craft_what', voice: true, options: [{ label: '話してみる', goto: 'half-craft-mic' }, { label: 'おまかせ', goto: 'half-craft-animal' }] },
  { t: 'label', id: 'half-craft-mic' },
  { t: 'branch', key: 'half_craft_whatWords', cases: { '*': 'half-craft-animal' }, otherwise: 'half-craft-say' },
  { t: 'label', id: 'half-craft-say' },
  { t: 'choice', key: 'half_craft_what', voice: true, options: [{ label: 'おまかせ' }] },
  { t: 'label', id: 'half-craft-animal' },
  say('バティ2', '{animal}っぽくする？'),
  { t: 'choice', key: 'half_craft_animal', options: [{ label: 'する' }, { label: 'しない' }] },
  // チャットに、スペルの札。下に、丸のガイドと〔使う〕〔やめる〕（数字は出さない：M-R502）
  { t: 'choice', key: 'f_half_craft_mana', prompt: 'スペル：{name}のお店の、ひとつの品物', options: [{ label: '使う', goto: 'half-craft-cast', short: 'half-craft-gem' }, { label: 'やめる', goto: 'half-craft-ask' }] },
  { t: 'label', id: 'half-craft-gem' },
  { t: 'notice', text: 'マナジェムが、光っていない。マナがたまったら、ここから続けよう' },
  { t: 'pause', resume: 'half-craft-ask' },
  { t: 'label', id: 'half-craft-cast' },
  { t: 'cast', key: 'f_half_craft_cast', magic: 'craft', tone: 'silver' },
  say('バティ2', '〈スペル〉——ここに、かたちを。'),
  // チャットに、グッズのカード（背景は無く、品物だけが、くるりと回る）→ テロップ：お店に並べてみよう → 〔マイショップに並べる〕
  { t: 'halfwork', what: 'craft', key: 'f_half_craft', answers: ['half_craft_what', 'half_craft_animal'] },
  { t: 'branch', key: 'f_half_craft', cases: { made: 'half-craft-made' }, otherwise: 'half-craft-later' },
  { t: 'label', id: 'half-craft-later' },
  { t: 'pause', resume: 'half-craft-cast' },
  { t: 'label', id: 'half-craft-made' },
  say('バティ2', '……いい店になってきた。'),
  say('バティ2', '天王星に、飛ばそう。'),
  { t: 'se', sound: 'whoosh' },
  say('OBOLON', '、、、無事に、天王星へ、飛んだな。'),
  { t: 'set', key: 'f_half', value: '8' },
  { t: 'end' },
];
