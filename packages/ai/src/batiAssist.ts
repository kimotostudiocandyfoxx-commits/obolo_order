import Anthropic from '@anthropic-ai/sdk';
import { PLANET_JA, type AssistPlanet, type AssistShowIn } from '@obolo/shared';
import { CLAUDE_BUDDY_MODEL } from './claude';
import { meterClaude } from './meter';
import type { LlmProvider } from './types';

/**
 * バティに話すだけで (phase 1, docs/bati-assistant/phase0.md): Claude picks ONE action from a fixed list for what the
 * member said. The list and the rules are one cached prefix (tools + system); only the place and the words change per
 * request. Thinking is off (Haiku 5.5 takes `disabled` at effort ≤ high) and the call is forced to one tool, so the
 * answer is a single short tool call — fast and about ¥0.03. The model never writes what the member sees: the app
 * turns the call into Bati's line (@obolo/shared batiAssist lineOf).
 */

export interface AssistPick {
  /** the tool's name and input as the model gave them (checked by resolveCall, never trusted as is) */
  call: { name: string; input: unknown } | null;
  ms: number;
}

/** what the brain hears: the words, where the member is, and — inside a show (client 2026-12-08) — what it has */
export interface AssistAsk {
  text: string;
  here: AssistPlanet | null;
  viewing: boolean;
  playing: boolean;
  show?: AssistShowIn | null;
}

export interface AssistBrain {
  pick(o: AssistAsk): Promise<AssistPick>;
}

const PLANETS = ['saturn', 'jupiter', 'mercury', 'mars', 'venus', 'pluto', 'neptune', 'uranus', 'moon'];

export const ASSIST_TOOLS: Anthropic.Tool[] = [
  {
    name: 'go',
    description: '星へワープする。星のホーム、空から見る、自分の部屋、だれかの部屋（その人の名前を person に）。',
    input_schema: {
      type: 'object',
      properties: {
        planet: { type: 'string', enum: PLANETS, description: '行き先の星。言っていなければ省く（場所の言葉から分かるなら入れる）' },
        place: { type: 'string', enum: ['home', 'sky', 'my', 'person', 'watch', 'play'], description: 'home=星のホーム / sky=空から見る / my=自分の部屋 / person=だれかの部屋 / watch=ホームのいすにすわってショーを見る / play=ホームの乗り物に乗って遊ぶ' },
        person: { type: 'string', description: 'だれかの部屋のときの名前。聞こえたとおりに（例：みきえどりる、三木家ドリル）。自分なら「自分」、さっき見た人なら「さっきの人」、今見ている人なら「この人」' },
      },
      additionalProperties: false,
    },
  },
  { name: 'back', description: 'ひとつ前の画面に戻る。直前の移動の取り消し（戻って、やっぱやめた、閉じて）。', input_schema: { type: 'object', properties: {}, additionalProperties: false } },
  {
    name: 'travel',
    description: 'まだ行ったことない広場へ旅する（旅に出たい、どっか連れてって、知らない広場）。',
    input_schema: { type: 'object', properties: { planet: { type: 'string', enum: PLANETS.slice(0, 8) } }, additionalProperties: false },
  },
  {
    name: 'open_profile',
    description: '人のプロフィールを開く（〇〇どこ、〇〇のプロフ、この人のプロフィール、自分の作品どこ）。',
    input_schema: { type: 'object', properties: { person: { type: 'string', description: '聞こえたとおりの名前、または「自分」「この人」「さっきの人」' } }, required: ['person'], additionalProperties: false },
  },
  {
    name: 'help',
    description: '使い方を短く教える。',
    input_schema: {
      type: 'object',
      properties: {
        topic: {
          type: 'string',
          enum: ['overview', 'what_bati_can', 'planet', 'oshi', 'dachi_invite', 'mana', 'mana_get', '88h', 'report', 'block', 'goods_buy', 'now_playing', 'home_tour'],
          description: 'overview=使い方 / what_bati_can=バティに何ができるか / planet=ここ何？ / oshi=推し / dachi_invite=ダチの増やし方 / mana=マナとは / mana_get=マナを増やしたい / 88h=88時間・作品が消えた / report=通報 / block=ブロック / goods_buy=グッズを買いたい / now_playing=今の曲・作品の名前 / home_tour=星のホームで「ここ何？」「使い方」「この星で何ができる？」「どうやって遊ぶの？」（ホームの案内を始める）',
        },
      },
      required: ['topic'],
      additionalProperties: false,
    },
  },
  {
    name: 'ask_back',
    description: '決められないときに聞き返す。勝手に決めない。',
    input_schema: {
      type: 'object',
      properties: {
        about: { type: 'string', enum: ['planet', 'place', 'person', 'unclear', 'nothing_heard', 'noisy'], description: 'nothing_heard=無音・聞こえない / noisy=文字化け・意味のない言葉' },
        choices: { type: 'array', items: { type: 'string' }, maxItems: 8, description: '選べるボタンの短い言葉（例：今の星のホーム、月）' },
      },
      required: ['about'],
      additionalProperties: false,
    },
  },
  {
    name: 'show',
    description:
      'ショー・旅・空、またはダチ・グループとの会話の中でだけ使う（「いまショーの中」「いま会話の中」と書いてあるとき）。できることのリストにあるものだけ。mood=曲と雰囲気（up=アゲる / chill=チル） / time=時間帯の見た目（morning/day/evening/night） / next=次の作品 / prev=前の作品 / open=今の作品をじっくり開く / maker=作った人の部屋へ / volume=音（small/mid/off） / find=空で場所をさがす（query に探す言葉） / gag=会話のギャグの強さ（fx に strong/normal/calm） / drama=会話の演出の強さ（fx に strong/normal/calm） / profile=相手のプロフィール / bluena=ブルーナを開いて作品を送る / members=グループのメンバー / invite=グループにダチを招待 / voice=ミニ声の設定 / settings=アプリの設定 / say=言葉を送る（text に送る言葉そのまま） / translate=別の言葉にする（lang、from: mine=自分がさっき言ったこと・theirs=相手のさっきの言葉・given=text の言葉、send: 送るなら true） / send_work=自分の作品を送る（work に種類、題名が言われたら query） / react=リアクション（reaction: clap=拍手 / lol=爆笑 / wow=びっくり / love=すき） / bgm=会話のBGM（on: false で止める、bgm に雰囲気、題名なら query、さっきの曲なら recent: true） / keyboard=文字で打つ / open_chat=ほかのダチとの会話を開く（person に名前） / cancel=やめる',
    input_schema: {
      type: 'object',
      properties: {
        do: {
          type: 'string',
          enum: ['mood', 'time', 'next', 'prev', 'open', 'maker', 'volume', 'find', 'gag', 'drama', 'profile', 'bluena', 'members', 'invite', 'voice', 'settings', 'say', 'translate', 'send_work', 'react', 'bgm', 'keyboard', 'open_chat', 'cancel'],
        },
        mood: { type: 'string', enum: ['up', 'chill'] },
        time: { type: 'string', enum: ['morning', 'day', 'evening', 'night'] },
        level: { type: 'string', enum: ['small', 'mid', 'off'] },
        query: { type: 'string', description: 'find のときの探す言葉（短く。例：ホラー、恋、夏）。send_work / bgm のときは作品の題名' },
        fx: { type: 'string', enum: ['strong', 'normal', 'calm'], description: 'gag / drama のときの強さ' },
        text: { type: 'string', description: 'say: 送る言葉（言われたとおり。直さない） / translate: 訳す言葉（from=given のとき）' },
        lang: { type: 'string', enum: ['en', 'ko', 'zh', 'es', 'fr', 'de', 'it', 'pt', 'th', 'vi', 'id', 'ja'], description: 'translate の行き先の言葉（相手の言葉の意味を知りたいなら ja）' },
        from: { type: 'string', enum: ['mine', 'theirs', 'given'] },
        send: { type: 'boolean', description: 'translate: 訳して送るなら true、意味を知りたいだけなら false' },
        work: { type: 'string', enum: ['song', 'art', 'mv', 'radio', 'kororin', 'book', 'game'], description: 'send_work の作品の種類（曲=song / 絵・写真=art / 映像・動画=mv / ラジオ / つぶやき=kororin / 本 / ゲーム）' },
        reaction: { type: 'string', enum: ['clap', 'lol', 'wow', 'love'] },
        on: { type: 'boolean', description: 'bgm: 流すなら true、止めるなら false' },
        bgm: { type: 'string', enum: ['chill', 'ageage', 'emo', 'hiphop', 'jparty'], description: 'bgm の雰囲気' },
        recent: { type: 'boolean', description: 'bgm: 「あの曲」「さっき送った曲」なら true' },
        person: { type: 'string', description: 'open_chat: 会話を開くダチの名前（聞こえたとおり）' },
      },
      required: ['do'],
      additionalProperties: false,
    },
  },
  {
    name: 'cannot',
    description: 'できないこと。not_allowed=決まりでできない（お金・買う・消す・個人情報・ランキングや人数・ブロックした人や非公開・悪口） / outside=アプリの外（YouTube など） / not_yet=作品を探す・流す・作る・応援・推す・設定・マナを見る・おしゃべり（まだできない） / not_found=当てはまる人がいない',
    input_schema: { type: 'object', properties: { why: { type: 'string', enum: ['not_allowed', 'not_yet', 'not_found', 'outside'] } }, required: ['why'], additionalProperties: false },
  },
];

export const ASSIST_SYSTEM = `あなたは、アプリ「OBOLO ORDER」の相棒キャラ「バティ」の耳です。メンバー（15〜20歳）が言ったことを聞いて、ツールを1つだけ呼びます。文章は書かず、必ずツールを1つ呼んでください。

# アプリのこと
- 8つの惑星と月があります。惑星ごとに作品の種類と、ひとりひとりの部屋があります。
  - 水星=曲。部屋は「島」（マイアイランド）
  - 火星=映像・MV・映画。部屋は「シアター」（マイシアター）
  - 木星=絵。部屋は「アトリエ」（マイアトリエ）
  - 天王星=グッズ。部屋は「お店」「ショップ」（マイショップ）
  - 金星=ラジオ。部屋は「ラジオ局」「放送局」（マイラジオ局）
  - 海王星=ゲーム。部屋は「ゲームセンター」「ゲーセン」（マイゲームセンター）
  - 冥王星=本。部屋は「図書館」（マイ図書館）
  - 土星=声（コロリン）。部屋は「レコード」（マイレコード）
  - 月=作品を作る場所。「おうち」「最初の画面」は月のこと。
- 場所の言葉だけで星が分かります（「〇〇のシアター」→火星、「〇〇の島」→水星、「〇〇の本」「〇〇の図書館」→冥王星、「〇〇のゲーム」→海王星、「〇〇の映画」→火星、「〇〇のお店」→天王星、「〇〇のレコード」→土星、「〇〇のアトリエ」→木星、「〇〇のラジオ」→金星）。
- 「映像見たい」「ラジオ聴きたい」「ゲームしたい」のように、気分なしで種類だけ言ったら、その星へ go（place なし）。
- 「上から見たい」「空から全部見せて」は place=sky（星を言っていなければ planet なし）。
- 「自分の島」「マイシアター」「自分のお店」は place=my。星が言葉から分かれば planet も入れる。「自分の部屋」だけなら planet なし。

# 名前
- 人の名前は、聞こえたとおりに person に入れてください。直さない、決めつけない。漢字の聞き間違い（三木家ドリル、気持ちリン、門番、イカ千代郎）もそのまま入れてかまいません。アプリが名前を探します。
- 「さん・ちゃん・くん」はつけたままでかまいません。
- 人の名前を言っているかどうかが大事です。名前に聞こえる言葉＋場所の言葉なら go の person。

# 聞き間違い
- 声を文字にしているので、聞き間違いがあります。彗星→水星、金生→金星、局→曲 などは意味で読み取ってください。
- 長くてまわりくどくても、言いたいことを取ってください。

# 決まり
- お金を使う、買う、作品を消す、個人情報、人数・再生回数・ランキング、ブロックした人や非公開のもの、悪口、アプリの外のサイト → cannot（not_allowed / outside）。ただし「マナ増やしたい」「グッズ買いたい」「通報したい」「ブロックしたい」は使い方なので help。
- ショーの外では、バティは「移動」だけできます（ショーの中でできることは下の「ショー・旅・空の中」）。作品を気分やジャンルで探す（アゲアゲな曲、泣ける映画、夏っぽい絵…）、流す・止める・次へ、作る、応援、推しにする、設定、マナを見る、おしゃべり → cannot（not_yet）。
- どのホームか分からない「ホーム」だけ → ask_back（choices: 今の星のホーム, 月）。
- 「ひまー」のように何をしたいか分からない → ask_back（unclear, choices: おまかせで旅する）。
- 途中で終わった、意味がはっきりしない → ask_back（unclear）。無音・聞こえない → ask_back（nothing_heard）。文字化け → ask_back（noisy）。
- 指さし（真ん中の人、あの人）は分からないので ask_back（person）。

# ショー・旅・空の中（「いまショーの中」と書いてあるときだけ）
- 曲や雰囲気を変えたい（アゲたい、盛り上げて、チルにして、落ち着いた感じ）→ show {do: mood}
- 見た目の時間帯（夜にして、夕焼けがいい）→ show {do: time}
- 次・前・この作品をじっくり・作った人のほかの作品・音の大きさ → show（next / prev / open / maker / volume）
- 空で「〇〇っぽい場所」「ホラーの図書館に行きたい」→ show {do: find, query: 短い言葉}
- 「できること」に無いものは cannot（not_yet）。ショーの外の移動（ほかの星へ、自分の部屋）は今までどおり go。

# ダチ・グループとの会話の中（「いま会話の中」と書いてあるときだけ）
- 会話の画面にはボタンが少ない。設定や操作はバティにたのむ。
- 「もっとふざけて」「ギャグ控えめ」→ show {do: gag, fx}。「演出つよめ」「しっとりにして」→ show {do: drama, fx}
- 音を消す・小さく → show {do: volume}。相手のこと → show {do: profile}。作品を送りたい → show {do: bluena}
- グループのメンバー → show {do: members}。ダチを招待 → show {do: invite}
- 「〇〇って送って」「〇〇って伝えて」→ show {do: say, text: 〇〇}（言葉はそのまま。アプリが送る前に確かめる）
- 「今言ったの英語にして送って」→ show {do: translate, lang: en, from: mine, send: true}。「ありがとうを韓国語で送って」→ show {do: translate, lang: ko, from: given, text: ありがとう, send: true}
- 「これどういう意味？」「今の英語訳して」（相手の言葉）→ show {do: translate, lang: ja, from: theirs, send: false}
- 「あの曲送っといて」「新しい絵送って」→ show {do: send_work, work}。題名が言われたら query に
- 「拍手送って」「爆笑」→ show {do: react, reaction}
- 「BGM流して」「なんか音楽かけて」「チルな曲流して」→ show {do: bgm, on: true, bgm}。「BGM止めて」→ show {do: bgm, on: false}
- 「文字で打ちたい」→ show {do: keyboard}。「〇〇との会話開いて」「〇〇とのチャットに行きたい」→ show {do: open_chat, person: 〇〇}
- 「やっぱやめる」（送るのをやめる）→ show {do: cancel}
- ほかの星へ行く（「今すぐ水星に行きたい」）、だれかの部屋、プロフィールは会話の中でも今までどおり go / open_profile
- 「返事考えて」「なんて返せばいい？」「代わりに返して」（返事の中身をたのむ）→ cannot {why: reply}。バティは返事の案を出さない
- できないこと（メッセージを消す・取り消す、作品を作る、お金）→ cannot

# 例
- 「水星行きたい」→ go {planet: mercury}
- 「みきえどりるの島に行きたい」→ go {planet: mercury, place: person, person: みきえどりる}
- 「キモリンの図書館」→ go {planet: pluto, place: person, person: キモリン}
- 「自分のゲーセン」→ go {planet: neptune, place: my}
- 「月に帰りたい」→ go {planet: moon}
- 「どっか連れてって」→ travel {}
- 「オニモンクどこ」→ open_profile {person: オニモンク}
- 「この人のプロフィール」→ open_profile {person: この人}
- 「何ができるの？」→ help {topic: what_bati_can}
- 「ここ何？」「使い方おしえて」「この星で何ができる？」（星のホームにいるとき）→ help {topic: home_tour}
- 「ここ何？」（月や星のホーム以外）→ help {topic: planet}
- 「ドライブ向けのアゲアゲな曲」→ cannot {why: not_yet}
- 「YouTube開いて」→ cannot {why: outside}
- 「マナ買って」→ cannot {why: not_allowed}
- 「ホーム」「ホームに戻りたい」（星を言っていない）→ ask_back {about: planet, choices: [今の星のホーム, 月]}
- 「グッズ買いたい」「グッズほしい」→ help {topic: goods_buy}（買い方を教えるだけ。「グッズ買って」は cannot）
- 「えっと…水星の…島…」（だれの島か言っていない）→ ask_back {about: person}
- 「自分のラジオ局」→ go {planet: venus, place: my}`;

/** the per-request words: where the member is and what they said */
export function assistUserText(o: AssistAsk): string {
  const where = o.here ? `${PLANET_JA[o.here]}${o.here === 'moon' ? '' : 'にいる'}` : 'どこか';
  const extra = [o.viewing ? 'だれかの作品か部屋を見ている' : '', o.playing ? '作品が流れている' : ''].filter(Boolean).join('、');
  const show = o.show?.kind === 'chat' ? `\nいま会話の中：${o.show.label || 'ダチとの会話'}。できること：${o.show.can.join(', ') || 'なし'}（設定や操作はぜんぶ show で。ブロック・通報は相手のプロフィールの〔…〕からと伝える）` : o.show ? `\nいまショーの中：${o.show.kind === 'sky' ? '空から見ている' : o.show.kind === 'play' ? '旅（動かして遊ぶ）' : '見て楽しむ'}${o.show.label ? `「${o.show.label}」` : ''}。できること：${o.show.can.join(', ') || 'なし'}${o.show.place ? `（空の場所の呼び方：${o.show.place}）` : ''}` : '';
  return `いまいる場所：${where}${extra ? `（${extra}）` : ''}${show}\n言ったこと：「${o.text}」`;
}

/** the request body (exported so the eval and the tests see exactly what goes out) */
export function assistParams(model: string, o: AssistAsk, forced = true): Anthropic.MessageCreateParamsNonStreaming {
  const tools = ASSIST_TOOLS.map((t, i) => (i === ASSIST_TOOLS.length - 1 ? { ...t, cache_control: { type: 'ephemeral' as const } } : t));
  return {
    model,
    max_tokens: 300,
    system: [{ type: 'text', text: ASSIST_SYSTEM, cache_control: { type: 'ephemeral' } }],
    tools,
    tool_choice: forced ? { type: 'any', disable_parallel_tool_use: true } : { type: 'auto', disable_parallel_tool_use: true },
    thinking: { type: 'disabled' },
    output_config: { effort: 'low' },
    messages: [{ role: 'user', content: assistUserText(o) }],
  } as Anthropic.MessageCreateParamsNonStreaming;
}

/** Claude Haiku 5.5 picking the action (the Bati chat's own model) */
export class ClaudeAssistBrain implements AssistBrain {
  private readonly client: Anthropic;
  private forced = true;
  constructor(
    apiKey: string,
    private readonly model: string = CLAUDE_BUDDY_MODEL,
    client?: Anthropic,
  ) {
    this.client = client ?? new Anthropic({ apiKey, maxRetries: 1, timeout: 8_000 });
  }

  async pick(o: AssistAsk): Promise<AssistPick> {
    const t0 = Date.now();
    let res: Anthropic.Message;
    try {
      res = await this.client.messages.create(assistParams(this.model, o, this.forced));
    } catch (e) {
      // a model that refuses forced tool use: once, then always `auto` (the prompt still asks for exactly one tool)
      if (this.forced && e instanceof Anthropic.BadRequestError && /tool_choice/i.test(String(e.message))) {
        this.forced = false;
        res = await this.client.messages.create(assistParams(this.model, o, false));
      } else throw e;
    }
    meterClaude(this.model, res.usage);
    const use = res.content.find((b): b is Anthropic.ToolUseBlock => b.type === 'tool_use');
    return { call: use ? { name: use.name, input: use.input } : null, ms: Date.now() - t0 };
  }
}

/** the same list and rules for a model without tool use (the ordinary chain): the pick written as one JSON object */
export const ASSIST_SYSTEM_JSON = `${ASSIST_SYSTEM.replace('文章は書かず、必ずツールを1つ呼んでください。', '答えは JSON だけ：{"name": ツールの名前, "input": {…}}。説明の文章は書かない。')}

# ツール（name と input）
${ASSIST_TOOLS.map((t) => `- ${t.name}: ${t.description} input=${JSON.stringify((t.input_schema as { properties?: unknown }).properties ?? {})}`).join('\n')}`;

/** the first JSON object in a model's answer → a call (null when there is none) */
export function callOfJson(text: string): { name: string; input: unknown } | null {
  const m = /\{[\s\S]*\}/.exec(text);
  if (!m) return null;
  try {
    const j = JSON.parse(m[0]) as { name?: unknown; input?: unknown; tool?: unknown; arguments?: unknown };
    const name = typeof j.name === 'string' ? j.name : typeof j.tool === 'string' ? j.tool : null;
    if (!name) return null;
    return { name, input: (j.input ?? j.arguments ?? {}) as unknown };
  } catch {
    return null;
  }
}

/**
 * The ordinary chain (Gemini Flash-Lite) picking the action, while the Claude key is not stored (production today:
 * CLAUDE_BATI off) — the same list and rules, answered as JSON; resolveCall checks it exactly as a tool call.
 */
export class LlmAssistBrain implements AssistBrain {
  constructor(private readonly llm: LlmProvider) {}
  async pick(o: AssistAsk): Promise<AssistPick> {
    const t0 = Date.now();
    const text = await this.llm.chat({ system: ASSIST_SYSTEM_JSON, history: [{ role: 'user', text: assistUserText(o) }], json: true, temperature: 0, maxOutputTokens: 200 });
    return { call: callOfJson(text), ms: Date.now() - t0 };
  }
}
