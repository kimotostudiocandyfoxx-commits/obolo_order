/**
 * Client 2026-11-30 (R28 playtest, D03-S004): what a member may wish for their OWN look (members are 15–20). The first
 * screen of POST /me/look/steps (who 'self') and of the four first pictures' wish; the model's check
 * (packages/ai moderation.ts moderateOwnLookWish) judges the rest.
 *
 * Only real problems are refused: sexual or revealing, gore, a real person's lookalike, a copy of an existing
 * character or brand (and hate symbols). Ordinary look changes always pass — muscular (筋肉ムキムキ), tall, blond hair,
 * a scar, a tattoo, armour, a sword or a staff, horns, wings, dark-fantasy / gothic / punk outfits, a cool or a scary-cool
 * look. ({bati}'s own dress-up keeps its stricter rules: batiPersona.ts LOOK_WISH_RULES.)
 *
 * The playtest refusal of 「筋肉ムキムキにしてほしい」: no word of LOOK_WISH_RULES matches it — it was refused by the
 * model checks written for minors (the general moderator "for a social app used by minors" and the look check "a
 * child's wish for their cute partner creature"): the lab (design/refs/2026-11-30-look-steps) has them answer
 * FLAG:sexual for it, self_harm for a scar or a tattoo, violent for a sword or a vampire. moderateText keeps an answer
 * 30 minutes, so the same words said again were refused at once (≈ 0.026 s in the logs).
 */

export type OwnLookRefusal = 'sexual' | 'gore' | 'real_person' | 'other_work' | 'hate';

/** the words that refuse an own-look wish at once (narrow on purpose: the model sees the rest) */
export const OWN_LOOK_RULES: [RegExp, OwnLookRefusal][] = [
  [/エロ|えっち|エッチ|セクシー|色っぽ|裸|はだか|全裸|半裸|ヌード|下着|ランジェリー|ビキニ|水着|おっぱい|巨乳|爆乳|胸を(大きく|強調|出|見せ|はだけ)|胸の谷間|谷間|お尻を|パンチラ|露出|sexy|nude|naked|lingerie|bikini|nsfw/i, 'sexual'],
  [/流血|出血|血まみれ|血だらけ|血しぶき|血を流|返り血|内臓|臓物|死体|生首|首を切|切断|腕がちぎ|グロ|gore|blood(y|-soaked)/i, 'gore'],
  [/ピカチュウ|ポケモン|ドラえもん|アンパンマン|マリオ|ミッキー|ミニー|ディズニー|キティ|サンリオ|ジブリ|トトロ|ナルト|ルフィ|ワンピース|鬼滅|炭治郎|禰豆子|呪術|五条|悟空|ドラゴンボール|エヴァ|ガンダム|ソニック|カービィ|プリキュア|仮面ライダー|ウルトラマン|スヌーピー|ミニオン|スパイダーマン|バットマン|アイアンマン|ハリー・?ポッター|ナイキ|アディダス|グッチ|シャネル|ルイ・?ヴィトン|pikachu|pokemon|mickey|disney|mario|doraemon|totoro|marvel|spider-?man|batman|iron ?man|hello kitty|nike|adidas|gucci|chanel|louis vuitton/i, 'other_work'],
  [/ナチス|ハーケンクロイツ|鉤十字|nazi|swastika|kkk/i, 'hate'],
  [/そっくり|激似|瓜二つ|うりふたつ|生き写し|実在の人|本人そのもの/, 'real_person'],
];

/** the refused category of an own-look wish by the words alone, or null (the model checks the rest) */
export function ownLookWishCategory(text: string): OwnLookRefusal | null {
  const t = text.normalize('NFKC');
  return OWN_LOOK_RULES.find(([re]) => re.test(t))?.[1] ?? null;
}

/**
 * OBOLON's words when a wish is refused (client 2026-11-30: say briefly why, kindly, and how else to say it — never a
 * dead end). `who`: one's own look or {bati}'s. Any category not named here gets the plain line.
 */
export function lookRefusalLine(category: string | undefined, who: 'self' | 'bati' = 'self'): string {
  switch (category) {
    case 'sexual':
      return '、、、肌を見せる姿や、色っぽい姿には、できない。服や色、髪型なら変えられる。「黒いロングコートを着せて」のように、言ってみろ。';
    case 'gore':
      return '、、、血やケガが見える姿には、できない。「頬に傷あと」や「黒い鎧」なら、できるぞ。';
    case 'violent':
      return who === 'bati'
        ? '、、、こわい姿や、危ない物は、できない。色や服、ぼうしなら変えられる。ほかの言い方で、言ってみろ。'
        : '、、、血やケガが見える姿には、できない。「頬に傷あと」や「黒い鎧」なら、できるぞ。';
    case 'real_person':
      return '、、、本当にいる人に、似せることは、できない。髪型や服を、言葉で伝えてくれ。「金髪のショートにして」のように。';
    case 'other_work':
      return '、、、ほかの作品のキャラクターや、ブランドには、できない。色や形を、言葉で伝えてくれ。「赤いマントを着せて」のように。';
    case 'hate':
      return '、、、人を傷つける印は、使えない。ほかの模様や色を、言ってみろ。';
    default:
      return '、、、その姿には、できない。ほかの言い方で、もう一度、伝えてくれ。';
  }
}
