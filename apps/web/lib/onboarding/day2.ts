import type { Step } from './script';

/**
 * DAY 2 【地球 → 月】 — the simple version with the client's fixes of 2026-11-22 (M-R207; wip/P01/c04.md D02-S001〜S002,
 * c05.md D02-S004〜S009, P02/c01.md D03-S003〜S005, c02.md D03-S008〜S009):
 *  - the ticket glows and a line of light leads to the HQ gate (no crane); KIMORIN's 「待ちなさい。」 comes at once, before
 *    MONBAN checks the ticket; his warning and his mother's invitation at the gate
 *  - 「待ちなさい。」 to 〔ロケットに乗る〕 (client 2026-11-28, design/refs/2026-11-28-rocket/storyboard.md): no generated video —
 *    painted stills and plates moved by the stage (still steps with a `shot`, lib/onboarding/shots.ts); no pit and no
 *    corridor: the temple's far wall opens straight onto the open-air rocket plaza; on the plaza OBOLON and MONBAN are
 *    filmed over KIMORIN's shoulder and his lines are the reverse shot
 *  - the Earth temple, the rocket plaza and the Moon temple are back to the longer conversations (KIMORIN's 24-hour skip,
 *    「魔法、使えるのですか？」, the 「引っかけ問題」)
 *  - on the Moon (M-R350, client 2026-11-29; script P02/c01.md): 「魔法の星、月へ、ようこそ」 (D03-S003), then KIMORIN's dragon as the
 *    quick example (OBOLON casts; he comes back in the lab coat), the visitor's own look cast by OBOLON (D03-S004, client
 *    2026-12-01: the planet gacha — selfie → colour → planet → all 8 looks of the planet → one chosen, confirmed), its closing beat (D03-S004d 〔ペルソナができた〕: the splash
 *    turns KIMORIN into the red robe, hood and round sunglasses, no wing, for the rest of the day), the eggs (moon = ♀, sun = ♂, shown
 *    only as a small mark once {bati} is born), うんちピンポンくん, {bati} born from the food's name and named, the voice,
 *    {bati}'s evolution (D03-S005b), {bati}'s chat (D03-S008) and sleep on the Moon (D03-S009). No name is asked on
 *    day 2 any more: the name told on day 1 is {neo} too (the old D03-S004c is gone). Bluena comes on the morning of day 3.
 *  - mana: every picture is taken from the gem as it is made — the birth, each step ({mana_step}) and the confirmed look
 *    ({mana_fix}); the own look's gacha is free (its 8 pictures absorbed, no re-roll); the numbers are the live
 *    prices (MAKE_COST is their fallback).
 * Pictures: Seedance motions d2-* (each starting and ending on the stills around it), the Day-1 motions for
 * the HQ (d1-gate-loop, 9, 11, 12), Seedream stills s/d2-*.
 * The egg (M-R215 / M-R334): the visitor picks the moon egg (♀) or the sun egg (♂), f_egg; KIMORIN⭐︎ gets the other one.
 * Saved: times (+ timesWords), egg, the favourite food (its name only), {bati} and its name, f_d03_voice, f_bati_evolve, the look
 * (f_d03_photo, f_d03_card, f_d03_colour, f_d03_planet, f_d03_pulls), f_neo_created, f_d03_bati_look, f_d03_bati_talk.
 */
export const DAY2: Step[] = [
  // client 2026-12-02: not the HQ music at the ticket (it comes with the arrival at HQ): the opening theme, as on day 1
  { t: 'bgm', track: 'opening' },
  { t: 'scene', id: 'D02-S001' }, // 宇宙行きの切符（no email check before it since 2026-11-28: stories.ts）
  { t: 'caption', text: '2日目' },
  { t: 'se', sound: 'sparkle' },
  { t: 'video', motion: 'd2-ticket' }, // 光の粒が集まって、細長い金色の切符になる
  { t: 'ticket', dest: '地球 → 月' }, // 切符の文字（宇宙行きの切符／本日の目的地）と星のスタンプ欄4つ
  { t: 'caption', text: '宇宙行きの切符を手に入れた' },
  { t: 'action', label: '本部へ向かう' },

  // M-R207: the ticket no longer folds into a crane — it glows in the hand and a thin line of light runs along the ground
  // to the HQ gate. M-R334 (client 2026-11-27): the order — MONBAN comes out of black smoke and checks the ticket, the
  // gate opens, and only as the visitor goes through KIMORIN calls from behind; his entrance is one short still (the
  // walk-up and the long reveal film are cut), he talks at once
  { t: 'scene', id: 'D02-S002' }, // お待ちなさい
  // the flight to HQ is back (client 2026-11-28: 「本部へ向かう時の紙飛行機の映像が消えている」): the ticket folds into the
  // crane and flies, as it did until M-R207 (the day-1 crane's films, M-R169), then the gate with its line of light
  { t: 'se', sound: 'paper' }, // 切符が折り鶴に折れる
  { t: 'video', motion: '5-f' }, // 鶴が空を飛んでいく
  { t: 'se', sound: 'whoosh' },
  // client 2026-12-02: the HQ music on day 2 too, from 2 s into the arrival (MONBAN's theme still comes with him)
  { t: 'video', motion: 'd1-arrive', bgmAt: { track: 'hq2', at: 2 } }, // 金の雲を抜けて都へ降り、本部の門の前へ
  // no city music here any more (playtest 2026-11-28: its intro is a run of plucked koto-like strings that rang out just as
  // the crane reached the gate): the opening theme plays on until MONBAN's theme comes with him
  // the descent flows straight into the gate (playtest 2026-11-28: the still s/d2-gate-near is framed closer than the
  // film's last frame, and the camera pushed in on it and held — the gate seemed to jump bigger and freeze): the gate's
  // own loop, which starts on the film's last frame and is where MONBAN's smoke film starts too, as on day 1
  { t: 'loop', motion: 'd1-gate-loop' },
  { t: 'wait', s: 1.6 },
  { t: 'se', sound: 'smoke' },
  // 黒い煙が湧き、MONBANが現れる。金色の目が、こちらへ向く (the day-1 film of his arrival; his music comes with him)
  // his music 2 s earlier than it was (client playtest 2026-11-28: 6.5 s → 4.5 s into the smoke)
  // client 2026-12-02: no MONBAN theme — the HQ music plays on through him until KIMORIN's 「待ちなさい。」
  // client 2026-12-02: from the arrival at the gate into MONBAN's smoke as a cross-dissolve (not a cut)
  { t: 'video', motion: 'd1-monban', xfade: 1 },
  // client playtest 2026-11-30: MONBAN's loop slower, its passes joined by a very short crossfade, every other one mirrored
  { t: 'loop', motion: '9-l', mode: 'mirror-xfade', rate: 0.85 },
  { t: 'say', who: 'MONBAN', text: '来たか…切符は持ってきたか？' },
  { t: 'action', label: '切符を見せる' },
  { t: 'se', sound: 'chime' },
  { t: 'video', motion: 'd2-ticket-give' }, // MONBANが切符を受け取り、金色のロケットの絵を確かめて、こちらに返す
  // the line comes while the gate opens and MONBAN steps aside (client 2026-10-29), as on day 1
  { t: 'bgvideo', motion: 11 }, // 門が開き、MONBANが、横へ動く（M-R180）
  { t: 'say', who: 'MONBAN', text: '地球の神殿に行け…その奥に、ロケットがある…' },
  // ── 「待ちなさい。」 to 〔ロケットに乗る〕 told with pictures (client 2026-11-28, design/refs/2026-11-28-rocket/storyboard.md):
  // no generated video any more — painted stills and plates moved by the stage (lib/onboarding/shots.ts), effects, sounds.
  // A1 門をくぐった、その時 — the film day 1 walks through the gate with (motion 12, client 2026-11-29), cut just past the
  // archway (2.3 s: its sides still frame us; 2.6 s: we are through, the avenue to the temple ahead); there his voice comes
  // from behind: the picture cuts to pitch black, only his bubble (client playtest 2026-11-28,
  // design/refs/2026-11-28-playtest/README.md 2)
  { t: 'video', motion: 12, until: 2.6 },
  { t: 'black' },
  // no music under 「待ちなさい。」 (client 2026-11-29): MONBAN's theme stops with the cut to black
  { t: 'bgm', track: null, fade: 0.3 },
  // A2 (client 2026-11-29: his full figure is not shown at all — the whip pan to s/d2-reveal-end is gone) from the black
  // straight to only his mouth in a pool of light, moving with his voice — his eyes are not seen yet (playtest 3).
  // Client playtest 2026-11-30: the mouth-only still from 「待ちなさい。」 on, and nothing else between (a wrong picture
  // flashed before 「なんですか…」): the black lifts only once this still is in place (StoryPlayer, still over black)
  { t: 'still', image: 's/d2-kimorin-mouth-only', clear: true, fade: 0.5 },
  { t: 'say', who: 'KIMORIN', text: '待ちなさい。' }, // 後ろから
  // the client's KIMORIN theme (2026-11-28) from his appearance until just before the Earth temple: it crossfades from
  // MONBAN's theme as we look back, and replaces the pause, MONBAN's theme and the comedy theme that played here
  { t: 'bgm', track: 'd2-kimorin' },
  { t: 'say', who: 'KIMORIN', text: 'なんですか、この怪しい建物は。' }, // こちらの横まで歩いてきて、本部の建物を、下から上まで、じろじろと見上げる
  // A4 shot / reverse shot (playtest 2026-11-28, story M-R347): MONBAN over KIMORIN's shoulder, then KIMORIN
  { t: 'still', image: 's/d2-gate-near-ots', shot: 'gate-ots-monban', fade: 0.35 },
  { t: 'say', who: 'MONBAN', text: '誰だお前…。' },
  // M-R348 (the client's shortened day 2): KIMORIN walks right up to MONBAN — 「…キリンです。」 — and presses Pinpon 2.5:
  // ピンポン♪, the two cut-ins (the paw on the button, the ○ on the box on his head; playtest 2026-11-28), シーン……
  { t: 'still', image: 's/rv-kimorin', shot: 'gate-rv-kimorin', fade: 0.1 },
  // client 2026-11-29: split in two — the music stops just before 「キリンです。」 so it lands in silence
  { t: 'say', who: 'KIMORIN', text: '見てわかりませんか？　どっからどう見ても、、、' },
  { t: 'bgm', track: null, fade: 0.3 },
  { t: 'say', who: 'KIMORIN', text: 'キリンです。' },
  { t: 'se', sound: 'pinpon' }, // ポチッ。ピンポンピンポン♪　頭の上の本体の画面に、◎が光る
  { t: 'sprite', image: null },
  // client playtest 2026-11-30: after the press and the 大正解 the screen no longer goes back to KIMORIN with his
  // 「キリンです。」 bubble — the cut-ins without it, then MONBAN's silence (「、、、、」), then 「気になりますか？」
  { t: 'still', image: 's/pp-hand', shot: 'pp-hand', fade: 0.08, clear: true },
  { t: 'wait', s: 1.2 },
  { t: 'still', image: 's/pp-head', shot: 'pp-head', fade: 0.08 },
  { t: 'wait', s: 1.6 },
  { t: 'still', image: 's/d2-gate-near-ots', shot: 'gate-ots-monban', fade: 0.12 }, // シーン……
  { t: 'say', who: 'MONBAN', text: '、、、、' },
  { t: 'bgm', track: 'd2-kimorin' },
  // he shows the button, proudly, to us and MONBAN — the device itself on screen for 「これが。」
  // client 2026-12-02: the device held out in both paws, the ○ on its screen (s/pp-show-coat, design/playtest-art-queue.json)
  { t: 'still', image: 's/pp-show-coat', shot: 'pp-show-coat', fade: 0.2 },
  { t: 'say', who: 'KIMORIN', text: '気になりますか？　これが。' },
  { t: 'still', image: 's/rv-kimorin', shot: 'gate-rv-kimorin', fade: 0.12 },
  { t: 'say', who: 'KIMORIN', text: 'これは私が発明した、持ち運び式完全肯定型デバイス『ピンポン2.5』です。' },
  { t: 'say', who: 'KIMORIN', text: 'どんな適当なことを言っても、ボタン一つで、必ず大正解してしまうのです！' },
  // MONBAN asks again, KIMORIN finally gives his name (client 2026-11-29, script fc447751)
  { t: 'still', image: 's/d2-gate-near-ots', shot: 'gate-ots-monban', fade: 0.1 },
  { t: 'say', who: 'MONBAN', text: '……………。' },
  { t: 'say', who: 'MONBAN', text: '誰だ…お前は…。' },
  { t: 'still', image: 's/rv-kimorin', shot: 'gate-rv-kimorin', fade: 0.1 },
  { t: 'say', who: 'KIMORIN', text: '申し遅れました。わたしは、このように、人々の幸せに繋がる発明を、次々にしている。天才発明家、KIMORINです。' },
  { t: 'still', image: 's/d2-gate-near-ots', shot: 'gate-ots-monban', fade: 0.1 },
  { t: 'say', who: 'MONBAN', text: 'この先はObolo Orderしか入れない…帰れ…。' },
  { t: 'still', image: 's/rv-kimorin', shot: 'gate-rv-kimorin', fade: 0.1 },
  { t: 'say', who: 'KIMORIN', text: 'おやおや、帰れは失礼なのでは？　なぜなら、私は！招待客なんですよー？' },
  { t: 'sprite', image: null },
  // A5 KIMORINが白衣のポケットから招待状を出して、MONBANに渡す
  { t: 'still', image: 's/d2-invite-hand', shot: 'invite-hand', fade: 0.3 },
  { t: 'se', sound: 'pop' },
  { t: 'say', who: 'MONBAN', text: '……なんだ、招待か。' },
  // A6 KIMORINが門をくぐろうとして、止まる。こちらに向き直る (he speaks to the visitor: facing us is right here)
  // the film is back (client 2026-11-29): after showing the invitation he walks from MONBAN's side up to us, ending on
  // his face close up — then that close-up as a still for his lines
  { t: 'video', motion: 'd2-kimorin-face' },
  { t: 'still', image: 's/d2-gate-kimorin-face', shot: 'kimorin-turn' },
  { t: 'say', who: 'KIMORIN', text: 'おや、そこのあなた、もしかして、あなたも招待客？' },
  { t: 'say', who: 'KIMORIN', text: '気をつけなさい。' },
  { t: 'say', who: 'KIMORIN', text: '私は、この世の全ての仕組みを理解しているので、分かります。' },
  { t: 'say', who: 'KIMORIN', text: 'こいつらは、大してすごくもないことを、めちゃくちゃすごそうに言い、そのあとに、超高額の入会費を請求してくる詐欺グループに違いありません。' },
  // client playtest 2026-11-30: KIMORIN has his goggles over his eyes at the gate (every picture of him until here shows
  // them so) and takes them off — pushes them up onto his forehead — right before 「実は、私の母が…」; off from here on.
  // The same close-up painted with the goggles up (d2-gate-kimorin-face-goggles-up, design/playtest-art-queue.json,
  // 2026-11-30), his mouth moving with the voice; it stays for his lines to the end of the scene
  { t: 'se', sound: 'pop' },
  { t: 'still', image: 's/d2-gate-kimorin-face-goggles-up', shot: 'kimorin-turn', fade: 0.15 },
  // M-R201/M-R207: his mother gave him the invitation; he came to expose them (her name and face are never shown)
  { t: 'say', who: 'KIMORIN', text: '実は、私の母が、この怪しい組織に、入れ込んでしまっておりましてね。' },
  { t: 'say', who: 'KIMORIN', text: 'ついに、私にまで、この招待状を渡してきたのです。『あなたも来なさい』と。' },
  // client 2026-11-29: no flash of s/d2-gate-two-inside (MONBAN's narrowing eyes) here — his face stays on through the line
  { t: 'say', who: 'KIMORIN', text: '母が悪徳商法に引っかかっているなら、この天才発明家KIMORINが、こいつらの正体を暴いてみせましょう。' },
  { t: 'action', label: '地球の神殿に向かう' },
  { t: 'bgm', track: null, fade: 2 },

  { t: 'scene', id: 'D02-S004' }, // お金は、かからない（M-R207：削る前の形に戻した）
  // the client's day-2 temple music (2026-11-28) from the walk into the temple until KIMORIN catches on (the 〔ピンとくる〕
  // after 「はい！ぜひ！」): it replaces OBOLON's theme and its pause under 「……めちゃくちゃすごい！」
  { t: 'bgm', track: 'd2-temple' },
  // A9–B2 門をくぐり、神殿の奥へ (client 2026-11-29): day 1's film again — motion 12 from just past the gate (where the cut
  // before 「待ちなさい。」 stopped) down the avenue into the temple, to the pillar of light and OBOLON in it; then his loop
  // (13), as on day 1. KIMORIN walks with us: his lab-coat back big and soft in the foreground (as in the universe scene)
  // client 2026-12-02: no back view on the way (it looked cheap); it appears when the screen comes back up from the dark
  // just before OBOLON — with his loop
  { t: 'video', motion: 12, from: 2.6 },
  { t: 'fore', layers: 'kimorin-walk' },
  { t: 'loop', motion: 13 },
  // M-R169 (QA 6 §4-6・QA 8 R20): OBOLON looks at you once, and his eyes narrow
  // (QA 10 R28: in to him and the eyes narrow; they stay narrowed into his first line)
  // no still of KIMORIN beside OBOLON before his first line any more (client 2026-11-29): the camera goes in on OBOLON in
  // his loop, KIMORIN's back still with us in front
  { t: 'wait', s: 0.8 },
  { t: 'cam', move: 'in', focus: '50% 57%' },
  { t: 'wait', s: 1.2 },
  { t: 'cam', move: 'out' },
  { t: 'say', who: 'OBOLON', text: '俺の名前はOBOLON、双子座だ。' }, // 黒い球が、KIMORINのほうへ向く
  // B4 KIMORINがのけぞる (replaces d2-kimorin-startle): the camera jolts, his shock close-up — no boing behind it (client 2026-11-29)
  { t: 'sprite', image: null },
  { t: 'cam', move: 'shake' },
  { t: 'still', image: 's/tk-kimorin-shock', shot: 'tk-shock', fade: 0.06 },
  { t: 'say', who: 'KIMORIN', text: 'うわ！なんやこの喋る黒い玉は！　宙に浮いとる！　どういう仕組み！？' },
  // KIMORIN ↔ OBOLON as shot / reverse shot (playtest 2026-11-28, story M-R347 addendum): OBOLON's lines over KIMORIN's
  // shoulder, KIMORIN's facing us (goggles pushed up), a clean cut on each change of speaker
  { t: 'still', image: 's/d2-hall-noorb-kb', shot: 'tr-obolon', fade: 0.15 },
  { t: 'say', who: 'OBOLON', text: 'ここは、宇宙秘密結社だ。' },
  { t: 'still', image: 's/tk-kimorin', shot: 'tk-solo', fade: 0.12 }, // KIMORIN alone (client 2026-11-29), not beside OBOLON
  { t: 'say', who: 'KIMORIN', text: '宇宙秘密結社?…すごそう...' },
  { t: 'still', image: 's/d2-hall-noorb-kb', shot: 'tr-obolon', fade: 0.12 },
  { t: 'say', who: 'OBOLON', text: 'お前は宇宙に行ってみたいと思うか？' },
  { t: 'still', image: 's/tk-kimorin', shot: 'tk-solo', fade: 0.12 },
  { t: 'say', who: 'KIMORIN', text: 'え？宇宙、、、行ってみたい' },
  { t: 'still', image: 's/d2-hall-noorb-kb', shot: 'tr-obolon', fade: 0.12 },
  { t: 'say', who: 'OBOLON', text: '実はな、お前は、、、もう宇宙にいる。' },
  { t: 'sprite', image: null },
  // B6 神殿の天井が夜空になる。金の輪をまとった地球が浮かぶ: a slow dissolve while the camera tilts up to the Earth (replaces d2-sky)
  // client playtest 2026-11-28: the SAME films as day 1 here (an exception to "no video in this span", asked for by the
  // client) — 14 the ceiling becomes the night sky and the Earth comes up, 15 on from it (dissolving into each other,
  // dualVideo) — with KIMORIN's back large and soft in front, watching
  { t: 'se', sound: 'star-sky' },
  { t: 'fore', layers: 'kimorin-watch' },
  // client 2026-12-01: the over-the-shoulder still dissolves into the film (no cut), KIMORIN's back staying where it was
  { t: 'bgvideo', motion: 14, then: [15], dissolve: 1.2 },
  { t: 'wait', s: 6.5 }, // 地球が浮かんでから、しばらく、見とれる間（client 2026-10-22／10-29）
  { t: 'say', who: 'KIMORIN', text: '……めちゃくちゃすごい！' }, // ゴーグルを額に押し上げる。目の切れ目が、青く光る
  // B8 MONBANが、入り口から歩いてくる (replaces d2-monban-walkin): out of the dark, he is there
  { t: 'still', image: 's/d2-hall-sky-monban', fade: 1.2 }, // 星空の大広間。MONBANが左、OBOLONが真ん中、KIMORINが右（QA 5 N8）
  { t: 'say', who: 'MONBAN', text: 'お前はObolo Orderに招待された...だから知る権利がある。' },
  { t: 'say', who: 'MONBAN', text: 'どうだ、宇宙へ行ってみるか？' },
  // ピンとくる → 咳払い: the 'it clicked' cut-in before the cough (client 2026-10-29)
  { t: 'still', image: 's/tk-kimorin-sky2', shot: 'tk-solo', fade: 0.12 },
  { t: 'say', who: 'KIMORIN', text: 'はい！ぜひ！', duck: 0.2 }, // the music well down under it (playtest 2026-11-28), back after
  // KIMORIN catches on (勘付く): the client's Crimson Pulse (2026-11-28) from here until he goes home — it replaces the
  // comedy theme and its stop before 「…………。」
  { t: 'bgm', track: 'd2-crimson' },
  { t: 'spark', image: 's/d2-kimorin-pin-a', sound: 'pin' }, // 差し込み絵：ピンとくるKIMORIN
  // his face matches his words through the money talk (client 2026-11-30; design/playtest-art-queue.json): sly, paw on
  // his chin, as if he has seen through a scam (tk-kimorin-sly) for the cough and 「…お金が、かかりますよねー？」; genuinely
  // client 2026-12-01: both repainted facing the camera, natural (…2): surprised for 「え？　本当に？」 (tk-kimorin-surprised2); wary for 「後から請求書を…」 and the silence after; cheerful again
  // (tk-kimorin-sky2) for 「、、、そうですか！…」
  // client 2026-12-02: the cough itself — smug, a paw at his mouth (tk-kimorin-cough, design/playtest-art-queue.json)
  { t: 'still', image: 's/tk-kimorin-cough', shot: 'tk-solo', fade: 0.12 },
  { t: 'say', who: 'KIMORIN', text: '、、、は！、、ゴホンゴホン！' }, // 咳払い
  { t: 'still', image: 's/tk-kimorin-sly', shot: 'tk-solo', fade: 0.12 },
  { t: 'say', who: 'KIMORIN', text: 'なるほどなるほど。わかりました。そういう手口ですか。' },
  { t: 'say', who: 'KIMORIN', text: '宇宙に行ってみたいかですって？ふふ、、' },
  { t: 'say', who: 'KIMORIN', text: 'もちろんそれには、、お金が、かかりますよねー？' },
  { t: 'still', image: 's/d2-hall-sky-monban', fade: 0.12 },
  { t: 'say', who: 'MONBAN', text: 'かからない。' },
  { t: 'still', image: 's/tk-kimorin-surprised2', shot: 'tk-solo', fade: 0.12 },
  { t: 'say', who: 'KIMORIN', text: 'え？　本当に？' },
  { t: 'still', image: 's/d2-hall-sky-monban', fade: 0.12 },
  { t: 'say', who: 'MONBAN', text: '本当だ' },
  { t: 'still', image: 's/tk-kimorin-wary', shot: 'tk-solo', fade: 0.12 },
  { t: 'say', who: 'KIMORIN', text: '後から請求書を送ってきたりしない？' },
  { t: 'still', image: 's/d2-hall-sky-monban', fade: 0.12 },
  { t: 'say', who: 'OBOLON', text: 'しない。' },
  { t: 'still', image: 's/tk-kimorin-wary', shot: 'tk-solo', fade: 0.12 },
  { t: 'say', who: 'KIMORIN', text: '…………。' },
  { t: 'still', image: 's/tk-kimorin-sky2', shot: 'tk-solo', fade: 0.12 },
  { t: 'say', who: 'KIMORIN', text: '、、、そうですか！それではめちゃくちゃ宇宙に行かせていただきます！' },
  { t: 'say', who: 'KIMORIN', text: '宇宙行きの切符、私の家に、送っといてください。' },
  { t: 'sprite', image: null },
  // he goes home: the music fades as he leaves, his humming alone (quiet as before until the rocket plaza's music)
  { t: 'bgm', track: null, fade: 2.5 },
  // B10 白衣の裾をひるがえし、門の外へ。扇の尾をぱたぱた、光の点になって空へ (replaces d2-kimorin-leave): seen from behind,
  // he walks out through the arch, then a point of light shoots up into the sky
  { t: 'still', image: 's/d2-gate-inside', shot: 'leave-gate', clear: true, fade: 0.4 },
  { t: 'se', sound: 'streak-up', after: 3.0 },
  // the client's own recording of the hum (2026-11-29, design/story/voices/kimorin-hum-uchuu-raw.m4a), cleaned (RNNoise +
  // afftdn, −18 LUFS) into this line's voice file (voices/lines/1p53pmv1d4jsjp.mp3, kept at its own speed: tempo.json says 1.3
  // so the voice script never speeds it up again)
  { t: 'say', who: 'KIMORIN', text: 'ふんふ、ふーん♪　宇宙、宇宙♪　うっちゅう、うっちゅう〜♪' }, // 鼻歌
  // B11 すぐに、光の点が戻ってきて門の前で急停止 → ダッシュで神殿に戻る (replaces d2-kimorin-back)
  { t: 'still', image: 's/d2-gate-inside', shot: 'back-gate' },
  { t: 'se', sound: 'zoom-back' },
  { t: 'wait', s: 1.0 },
  { t: 'still', image: 's/d2-hall-run-goggles-up', fade: 0.08 }, // 肩で息をしている（ゴーグルは額のまま）
  { t: 'cam', move: 'shake' },
  { t: 'se', sound: 'thud' },
  { t: 'say', who: 'KIMORIN', text: 'どういう仕組みかわからんけど……24時間、スキップできた！' }, // M-R207 で戻した
  { t: 'say', who: 'OBOLON', text: '、、、では、、、宇宙へ、行こう。' },
  // B14 光の柱の奥の壁が、左右に開く — straight beyond it, out in the open air, the rocket plaza (replaces d2-floor-open;
  // client 2026-11-28: no stairs down, no corridor)
  { t: 'se', sound: 'magic' },
  { t: 'still', image: 's/d2-hall', shot: 'wall-push', clear: true, fade: 0.5 },
  { t: 'se', sound: 'stone-door', after: 0.6 },
  { t: 'wait', s: 1.4 },
  { t: 'still', image: 's/gh-wall-open-b', shot: 'wall-open', fade: 1.4 },
  { t: 'wait', s: 2.6 },

  { t: 'scene', id: 'D02-S009' }, // ロケット場／マナジェム（client 2026-11-28: the rocket stands on an open-air plaza straight beyond the temple）
  { t: 'bgm', track: 'launch' },
  // C1 まっすぐ外へ: through the open doors toward the rocket, into the evening light
  { t: 'still', image: 's/gh-wall-open-b', shot: 'wall-through' },
  { t: 'wait', s: 2.4 },
  // C2 the plaza: KIMORIN (and we) in front, looking up at the rocket; OBOLON and MONBAN beyond, before it
  { t: 'se', sound: 'hall-reveal' },
  { t: 'still', image: 's/gh-hall-wide', shot: 'plaza-wide', clear: true, fade: 0.05 },
  { t: 'wait', s: 3.2 },
  { t: 'caption', text: 'ロケット場に着いた' },
  // C3 the rocket from the foot of its steps; OBOLON's voice over it
  { t: 'still', image: 's/gh-hall-low-b', shot: 'plaza-low', fade: 0.3 },
  { t: 'say', who: 'OBOLON', text: 'これがロケットだ。月に行く。乗れ。' },
  // C4– over KIMORIN's shoulder to OBOLON and MONBAN; KIMORIN's lines are the reverse (the plaza behind him, his close-up)
  { t: 'still', image: 's/gh-ots-base-kb', shot: 'ots-monban', fade: 0.25 },
  { t: 'say', who: 'MONBAN', text: 'では、いってこい。' },
  { t: 'still', image: 's/gh-reverse', shot: 'reverse', fade: 0.2 },
  { t: 'say', who: 'KIMORIN', text: 'え？あなた達は乗らないのですか？' },
  { t: 'still', image: 's/gh-ots-base-kb', shot: 'ots-monban', fade: 0.2 },
  { t: 'say', who: 'MONBAN', text: '俺は…門を、守る必要がある…。' },
  { t: 'still', image: 's/gh-reverse', shot: 'reverse', fade: 0.2 },
  { t: 'say', who: 'KIMORIN', text: 'え？知らない人といきなり2人っきりで宇宙？おかしいやろ。' },
  { t: 'still', image: 's/gh-ots-base-kb', shot: 'ots-obolon', fade: 0.2 },
  { t: 'say', who: 'OBOLON', text: '俺は先に月に行って待ってる。大丈夫だ' },
  { t: 'still', image: 's/gh-reverse', shot: 'reverse', fade: 0.2 },
  { t: 'say', who: 'KIMORIN', text: 'そうですか、わかりました。' },
  { t: 'still', image: 's/gh-ots-base-kb', shot: 'ots-monban', fade: 0.2 },
  { t: 'say', who: 'MONBAN', text: 'そうだ、{inviter}から、{name}宛てに、これを預かっている。受け取れ' }, // M-R350
  // C11 手のひらに、小さな石。中の光が、ゆっくり揺れている — MONBAN's gloved hand holds it out to us
  { t: 'se', sound: 'sparkle' },
  { t: 'still', image: 's/gh-gem-monban', shot: 'gem-monban', clear: true, fade: 0.3 },
  { t: 'se', sound: 'gem-hum', after: 0.4 },
  { t: 'say', who: 'MONBAN', text: 'マナジェムだ…。' },
  { t: 'caption', text: 'マナジェムを手に入れた' },
  // M-R354: the inviter's letter comes with the gem. Client playtest 2026-11-30: ALWAYS — their own note when they wrote
  // one, else the default letter from the inviter (INVITER_LETTER_DEFAULT, lib/onboarding/script.ts; MIKIE⭐︎DRILL too)
  { t: 'still', image: 's/gh-ots-base-kb', shot: 'ots-monban', fade: 0.2 },
  { t: 'say', who: 'MONBAN', text: '……それと、手紙も、預かっている…。' },
  // 小さな封筒。羅針盤の形の金の封印。開くと、{inviter}の字で
  { t: 'se', sound: 'paper' },
  { t: 'letter', to: '{name}へ', text: '{inviter_letter}', from: '{inviter}' },
  // M-R350: KIMORIN hears the name on the gift — he learns it here, and introduces himself
  { t: 'still', image: 's/gh-reverse', shot: 'reverse', fade: 0.25 },
  { t: 'say', who: 'KIMORIN', text: 'あなた、{name}、という名前なのですね。' },
  { t: 'say', who: 'KIMORIN', text: '私はキモリンです。よろしくお願いします。' },
  { t: 'still', image: 's/gh-ots-base-kb', shot: 'ots-monban', fade: 0.2 },
  { t: 'say', who: 'MONBAN', text: 'キモリンのもある' }, // MONBANが、KIMORINの手のひらにも、小さな石をのせる（M-R334）
  // C13 KIMORIN staring at the stone in his paws, lit from below
  { t: 'still', image: 's/gh-gem-kimorin-c', shot: 'gem-kimorin', clear: true, fade: 0.15 },
  { t: 'se', sound: 'gem-hum' },
  { t: 'say', who: 'KIMORIN', text: 'なんやこれ！　光っとる！　どういう仕組み！？' },
  { t: 'still', image: 's/gh-ots-base-kb', shot: 'ots-monban', fade: 0.2 },
  { t: 'say', who: 'MONBAN', text: '使い方は…そのうち、わかる…。' },
  { t: 'still', image: 's/gh-reverse', shot: 'reverse', fade: 0.2 },
  { t: 'say', who: 'KIMORIN', text: 'いや今教えてくださいよ。' },
  // client 2026-12-04: the legend comes back here — MONBAN's 「コスモスを見つけよ」, and KIMORIN takes it up as the goal
  { t: 'still', image: 's/gh-ots-base-kb', shot: 'ots-monban', fade: 0.2 },
  { t: 'say', who: 'MONBAN', text: 'コスモスを見つけよ。そこに、お前の宝がある。' },
  { t: 'still', image: 's/gh-reverse', shot: 'reverse', fade: 0.2 },
  { t: 'say', who: 'KIMORIN', text: 'え！？宝があるんですか？' },
  { t: 'still', image: 's/gh-ots-base-kb', shot: 'ots-monban', fade: 0.2 },
  { t: 'say', who: 'MONBAN', text: 'そうだ。' },
  { t: 'still', image: 's/gh-reverse', shot: 'reverse', fade: 0.2 },
  { t: 'say', who: 'KIMORIN', text: 'よし、コスモスいっぱい見つけよ！' },
  { t: 'still', image: 's/gh-ots-base-kb', shot: 'ots-obolon', fade: 0.2 },
  { t: 'say', who: 'OBOLON', text: 'それでは、先に月に行ってる' },
  // C17 OBOLONが消える: 神秘的に、光の粒になって薄れていく（client 2026-10-29）
  { t: 'still', image: 's/gh-ots-base-kb', shot: 'ots-vanish' },
  { t: 'se', sound: 'dissolve' },
  { t: 'wait', s: 2.4 },
  // C18 he says it from behind, looking up at the rocket
  { t: 'still', image: 's/gh-hall-wide', shot: 'plaza-after', fade: 0.4 },
  { t: 'say', who: 'KIMORIN', text: 'すごい、、全然どういう仕組みかわからん、、、。' },
  // M-R358: MONBAN sends them off (client 2026-11-29; was KIMORIN's 「…宇宙へ！」). Client playtest 2026-11-30: tight, no
  // 「、、、」 and no 「宇宙へ…」
  // client 2026-12-04: KIMORIN sends them off (「コスモスへ！」), MONBAN answers 「月だ」 (was MONBAN's 「…行ってこい。」)
  { t: 'say', who: 'KIMORIN', text: 'それでは{name}さん、私たちも行きましょう。' },
  { t: 'say', who: 'KIMORIN', text: 'コスモスへ！' },
  { t: 'still', image: 's/gh-ots-base-kb', shot: 'ots-monban-alone', fade: 0.25 },
  { t: 'say', who: 'MONBAN', text: '月だ' },
  // C20 the plaza held under the button: the song film (the story session's) starts from this same rocket
  { t: 'still', image: 's/gh-hall-wide', shot: 'plaza-after', fade: 0.5 },
  { t: 'action', label: 'ロケットに乗る' },
  { t: 'sprite', image: null },
  // a fade to black, then 2 s of dark before the song (client 2026-11-29)
  { t: 'bgm', track: null, fade: 0.8 },
  { t: 'black', fade: 0.8 },
  { t: 'wait', s: 2 },
  // 豪華映像 (M-R358, client 2026-11-29): the rocket song 「今を生きるって」 (KIMORIN sings, 74.68 s) as painted still cuts
  // on the song's clock — lib/onboarding/mv/rocket.json (design/story/rocket-mv.json): 12 cuts, the six lines before
  // the chorus as film subtitles, the chorus without. The BGM stops for it. From 37.5 s the last cut (KIMORIN smiling in
  // the rocket, the Earth in the window) stays and the song's outro plays on under his lines; when it has ended, the Moon.
  { t: 'mv', id: 'rocket' },
  { t: 'say', who: 'KIMORIN', text: 'ロケットの中、広すぎませんか？　2人で乗るのもったいないですよ。' },
  { t: 'say', who: 'KIMORIN', text: 'みてください、、、なんと、、美しい、、、。' },
  // client 2026-11-30: no waiting for the outro's end — his lines run on over it (lower), and when the landing comes in
  // the outro fades out under it (MvPlayer's fade on leaving)
  { t: 'say', who: 'KIMORIN', text: 'おや、もう月についたみたいですね' },
  // its first 0.29 s are a leftover shot of the rocket over the Earth (client 2026-11-29: 「一瞬だけ間違った映像」): start past it
  { t: 'video', motion: 'd2-landing', from: 0.3 }, // 月が近づき、神殿の横に着陸する
  { t: 'caption', text: '月に着いた' },

  { t: 'scene', id: 'D03-S003' }, // 魔法の星、月へようこそ／KIMORINの見本のドラゴン（M-R350、依頼主 2026-11-29 の言葉）
  { t: 'bgm', track: 'moon' },
  { t: 'video', motion: 'd2-moon-enter' }, // 神殿の中へ。床の器の水、光の柱の中のOBOLON
  // M-R348 / client 2026-11-29: the whole talk on arrival, through the dragon and the line before the look, is at ONE
  // place — the Moon temple's water bowl, the Bati chat's terrace (s/moon-bowl) — as shot / reverse shot: OBOLON over
  // KIMORIN's shoulder, and KIMORIN alone before the bowl for his own lines (never beside OBOLON): the painted reverse
  // shot from the far side of the bowl (s/bw-kimorin, design/playtest-art-queue.json, 2026-11-30); clean cuts
  { t: 'still', image: 's/moon-bowl', shot: 'bowl-obolon', fade: 0.5 },
  { t: 'say', who: 'OBOLON', text: '、、、きたか。魔法の星、月へ、ようこそ。' },
  { t: 'still', image: 's/bw-kimorin', shot: 'bw-kimorin', fade: 0.12 },
  { t: 'say', who: 'KIMORIN', text: '魔法の星？' },
  { t: 'still', image: 's/moon-bowl', shot: 'bowl-obolon', fade: 0.12 },
  { t: 'say', who: 'OBOLON', text: 'そうだ。月では、、、魔法が使えるんだ。' },
  { t: 'still', image: 's/bw-kimorin', shot: 'bw-kimorin', fade: 0.12 },
  { t: 'say', who: 'KIMORIN', text: 'え？　流石にそれは、ジョークですよね？' },
  { t: 'still', image: 's/moon-bowl', shot: 'bowl-obolon', fade: 0.12 },
  { t: 'say', who: 'OBOLON', text: 'ジョークじゃない。{name}たちも、魔法を使えるようになる。' },
  { t: 'still', image: 's/bw-kimorin', shot: 'bw-kimorin', fade: 0.12 },
  { t: 'say', who: 'KIMORIN', text: 'え？　そうなの？　魔法って、例えば、どんな魔法ですか？' },
  // KIMORIN's dragon as the quick example before the visitor's own look (M-R350 correction: OBOLON casts; うんちピンポンくん
  // is not born yet)
  { t: 'still', image: 's/moon-bowl', shot: 'bowl-obolon', fade: 0.12 },
  { t: 'say', who: 'OBOLON', text: 'そうだな、、、せっかく、宇宙旅行に来たんだ。' },
  // M-R375 (client 2026-12-01): the look-making magic is named 「ペルソナ魔法」
  { t: 'say', who: 'OBOLON', text: '、、、ペルソナ魔法を、唱えてみよう。' },
  { t: 'still', image: 's/bw-kimorin', shot: 'bw-kimorin', fade: 0.12 },
  { t: 'say', who: 'KIMORIN', text: 'ペルソナ魔法？' },
  { t: 'still', image: 's/moon-bowl', shot: 'bowl-obolon', fade: 0.12 },
  { t: 'say', who: 'OBOLON', text: '宇宙での、もう一人の自分に、変身する魔法だ。' },
  // 黒い球が、KIMORINのほうへ向く
  { t: 'say', who: 'OBOLON', text: 'では、KIMORIN、この魔法の水の前に来てほしい。' },
  // KIMORINが、白衣の裾をひるがえして、水の器の前に立つ
  { t: 'say', who: 'OBOLON', text: 'どんな姿になりたい？　言ってくれたら、、、魔法で、その姿にする。' },
  { t: 'still', image: 's/bw-kimorin', shot: 'bw-kimorin', fade: 0.12 },
  { t: 'say', who: 'KIMORIN', text: 'どんな姿にも、なれるのですか？' },
  { t: 'still', image: 's/moon-bowl', shot: 'bowl-obolon', fade: 0.12 },
  { t: 'say', who: 'OBOLON', text: 'なれる。でも、、、少しずつ変えて行ったほうがいい。一気にあれこれ変えようとすると、変になるから。' },
  { t: 'still', image: 's/bw-kimorin', shot: 'bw-kimorin', fade: 0.12 },
  { t: 'say', who: 'KIMORIN', text: 'そうですか。。' },
  { t: 'still', image: 's/bw-kimorin', shot: 'bw-kimorin', fade: 0.12 },
  { t: 'say', who: 'KIMORIN', text: 'わかりました。' },
  // no music under his wish (client 2026-10-29): it comes with the dragon
  { t: 'bgm', track: null, fade: 0.6 },
  { t: 'still', image: 's/bw-kimorin', shot: 'bw-kimorin', fade: 0.12 },
  // client playtest 2026-11-30: said in one breath (no 「、、、」 pause)
  { t: 'say', who: 'KIMORIN', text: 'それでは、腕が80本の、パーティーが大好きなドラゴンにしてください。' },
  { t: 'still', image: 's/moon-bowl', shot: 'bowl-obolon', fade: 0.12 },
  { t: 'say', who: 'OBOLON', text: '、、、わかった。' },
  { t: 'sprite', image: null },
  { t: 'se', sound: 'magic' },
  // 黒い球の目が細くなる。KIMORINのマナジェムから光が器の水へ。水が立ち上がってKIMORINを包む
  { t: 'video', motion: 'd2-transform' },
  { t: 'bgm', track: 'party' },
  { t: 'se', sound: 'crackers' },
  { t: 'video', motion: 'd2-dragon' }, // 腕80本のドラゴン。いっせいにクラッカー、紙吹雪
  { t: 'bgm', track: null, fade: 1.5 }, // シーン……
  // 〔画面が暗転。背景は黒、声だけ〕 (client 2026-11-29): no picture under his line
  { t: 'black' },
  { t: 'say', who: 'KIMORIN', text: 'やっぱり、戻してください。' },
  // 光が引く。KIMORINは、もとの白衣とゴーグルの姿に戻っている — alone at the bowl again (M-R350 addendum: he changes into
  // the robe only with the visitor's own look, D03-S004d)
  { t: 'se', sound: 'magic' },
  { t: 'still', image: 's/bw-kimorin', shot: 'bw-kimorin', fade: 0.6 },
  { t: 'bgm', track: 'moon' },
  { t: 'wait', s: 1.2 },
  // 黒い球が、くるりと、こちらへ向く
  { t: 'still', image: 's/moon-bowl', fade: 0.4 },
  { t: 'sprite', image: 'obolon' },
  { t: 'say', who: 'OBOLON', text: '、、、{name}も、ペルソナ魔法を、唱えよう。' },

  // M-R334 / M-R350, client 2026-11-30 / 12-01 (shared lookGacha.ts): the visitor's own look, cast by OBOLON (the first
  // magic, before {bati} is born) — a planet gacha: the selfie on the bowl's water (an in-app front camera only; no photo
  // may be used — under 13, 13〜15 without the guardian's consent, M-R250 — or the camera refused: the look in words) →
  // the favourite colour (glowing orbs over the bowl) → the favourite planet (9, a carousel; its 8 silhouettes above it) →
  // client decision 2026-12-01: all 8 archetypes of that planet are painted at once and come out of the water as each is
  // ready (8 orbs in two arcs; free, no re-roll) → an 8-way choice, a tap shows it larger, 〔この姿にする〕 makes it the
  // look, confirmed at once ({mana_fix}: the expressions, the back view, the figures on every planet). No transform steps in the story any more (the hologram panel stays for a later
  // change outside it). One pass; no name is asked (the day-1 name is kept).
  { t: 'scene', id: 'D03-S004' }, // ペルソナ
  // M-R364 (client 2026-11-29): the client's look-making music (media bucket, BGM_REMOTE) from here — before the photo —
  // through the gacha until the look is decided; it loops from its start if it runs out
  // client 2026-11-30: the music before fades out, about 1 s of quiet, then the (re-edited, v2) look-making music
  // client 2026-12-01: still heard over each other — the music before fades out slowly (3 s), then 2 s of quiet
  { t: 'bgm', track: null, fade: 3 },
  { t: 'wait', s: 5 },
  { t: 'bgm', track: 'd2-profile' },
  { t: 'sprite', image: null },
  {
    t: 'gacha',
    camera: { t: 'say', who: 'OBOLON', text: '、、、器の水に、顔を映せ。' },
    noCamera: { t: 'say', who: 'OBOLON', text: '、、、水に、顔が映らないようだ。言葉で、{name}の姿を教えてくれ。' },
    words: { t: 'say', who: 'OBOLON', text: '、、、器の水に、なりたい姿を、思い浮かべろ。' },
    colour: { t: 'say', who: 'OBOLON', text: '、、、{name}の好きな色は？' },
    planet: { t: 'say', who: 'OBOLON', text: '、、、{name}の好きな星は？' },
    spell: { t: 'say', who: 'OBOLON', text: '、、、器の水よ。{name}の姿を、呼び出せ。' },
    pick: { t: 'say', who: 'OBOLON', text: '、、、どれが、{name}だ？' },
  },

  // M-R350: the closing beat of the look — 決めの止め絵 (about 6 s): the water rises like a pillar and the visitor comes out
  // of the light in the new look, the blue Earth behind. Until its plate is painted: the bowl and the visitor's own figure
  { t: 'scene', id: 'D03-S004d' }, // この姿で、宇宙へ行く
  // M-R364: the look-making music fades at the decision, and the Moon's music comes back as before
  { t: 'bgm', track: null, fade: 1.5 },
  { t: 'bgm', track: 'moon', after: 2 },
  { t: 'still', image: 's/moon-bowl', fade: 0.6 },
  { t: 'se', sound: 'magic' },
  { t: 'sprite', image: '@me' },
  { t: 'wait', s: 2.4 },
  // M-R350 addendum: the splash catches KIMORIN too — the lab coat and goggles turn into the deep-red robe and hood with
  // round sunglasses (white face, fox ears and fan tail stay; NO dragon wing); the ピンポン2.5 on his head and the push
  // button melt into light. From here on he is in the robe for the rest of the day. (The film d2-kimorin-back-normal
  // was remade 2026-11-30 from the lab coat, s/d2-kimorin-labcoat-before, to the wingless robe, s/d2-kimorin-after-nowing
  // — design/story-video-queue.json; no wing at any frame — and the still below is its last frame.)
  { t: 'sprite', image: null },
  { t: 'se', sound: 'magic' },
  { t: 'video', motion: 'd2-kimorin-back-normal' },
  { t: 'still', image: 's/d2-kimorin-after-nowing' },
  { t: 'wait', s: 1.2 },
  { t: 'still', image: 's/moon-bowl', fade: 0.4 },
  // client 2026-12-02: {neo} and KIMORIN side by side (not over each other); OBOLON's lines past their backs (bowl-three),
  // KIMORIN's with the camera pushed in on him beside {neo}, his face and pose with the words
  { t: 'sprite', image: ['@me', 'kimorin-sun'], together: true },
  { t: 'se', sound: 'sparkle' },
  { t: 'caption', text: 'ペルソナができた' },
  { t: 'set', key: 'f_neo_created', value: 'true' },
  { t: 'cam', move: 'out' },
  { t: 'sprite', image: null },
  { t: 'still', image: 's/moon-bowl', shot: 'bowl-three', fade: 0.12 },
  { t: 'say', who: 'OBOLON', text: '、、、いい姿だ。Obolo Orderになれば、上級ペルソナ魔法を唱え、自分の姿を、変幻自在に操れるようになる。' },
  { t: 'say', who: 'OBOLON', text: '今は、、、この姿で、宇宙旅行に行くとしよう。' },
  { t: 'still', image: 's/moon-bowl', fade: 0.12 },
  { t: 'sprite', image: ['@me', 'kimorin-sun'], together: true },
  { t: 'face', who: 'kimorin-sun', expr: 'joy' },
  { t: 'cam', move: 'in', focus: '58% 34%' },
  { t: 'say', who: 'KIMORIN', text: 'あなたの姿、とてもいいですね。、、、私も、この姿、とっても気に入っております。' },
  { t: 'cam', move: 'out' },
  { t: 'sprite', image: null },
  { t: 'still', image: 's/moon-bowl', shot: 'bowl-three', fade: 0.12 },
  { t: 'say', who: 'OBOLON', text: 'それでは、、、魔法の相方、バティを、誕生させよう。' },
  { t: 'still', image: 's/moon-bowl', fade: 0.12 },
  { t: 'sprite', image: ['@me', 'kimorin-sun'], together: true },
  { t: 'face', who: 'kimorin-sun', expr: 'shock' },
  { t: 'cam', move: 'in', focus: '58% 34%' },
  { t: 'say', who: 'KIMORIN', text: 'バティ？' },
  { t: 'cam', move: 'out' },
  { t: 'sprite', image: null },
  { t: 'still', image: 's/moon-bowl', shot: 'bowl-three', fade: 0.12 },
  { t: 'say', who: 'OBOLON', text: 'ああ、さっき魔法を使えるようになると言ったが、正確には、一人では魔法は使えない。バティと共に、魔法を唱えるんだ。' }, // client 2026-11-29
  { t: 'cam', move: 'out' },
  { t: 'face', who: 'kimorin-sun', expr: '' }, // his plain face again for what follows

  { t: 'scene', id: 'D03-S005' }, // 相方の誕生
  { t: 'sprite', image: null },
  // M-R215 / M-R334: the moon egg (♀) and the sun egg (♂) — never told before the birth. PROVISIONAL (docs/placeholders.md P-BATI-EGGS):
  // the moon egg's pictures and films are the old earth-and-moon egg's ('earth' in the file names) until the new ones come
  // the bowl's water stirs, two eggs rise out of it and float above it (白く静かに光る月のたまご／金色に燃える太陽のたまご)
  // — painted at the bowl (design/playtest-art-queue.json egg-bowl-*, 2026-11-30) in place of the old altar film
  { t: 'still', image: 's/egg-bowl-stir', shot: 'egg-bowl', fade: 0.6 },
  { t: 'se', sound: 'magic' },
  { t: 'wait', s: 1.6 },
  { t: 'still', image: 's/egg-bowl-rise', shot: 'egg-bowl', fade: 0.5 },
  { t: 'wait', s: 1.8 },
  { t: 'still', image: 's/egg-bowl-float', shot: 'egg-bowl', fade: 0.6 },
  { t: 'say', who: 'OBOLON', text: '月と、太陽。、、、陰と陽の力で、このたまごは、生まれた。' },
  { t: 'say', who: 'OBOLON', text: 'どちらか好きな方を選べ' },
  // (client 2026-11-29: no note under 「たまごをタップして選ぼう」 any more)
  // the egg itself is tapped (client 2026-10-29); f_egg = moon / sun (the script's ids)
  { t: 'choice', key: 'egg', pics: ['/onboarding/egg-pick-earth.webp', '/onboarding/egg-pick-sun.webp'], options: [{ label: '月のたまご', goto: 'egg-moon' }, { label: '太陽のたまご', goto: 'egg-sun' }] },
  // KIMORIN names the one left (client 2026-10-29)
  { t: 'label', id: 'egg-moon' },
  { t: 'set', key: 'f_egg', value: 'moon' },
  { t: 'still', image: 's/egg-bowl-float' },
  { t: 'say', who: 'KIMORIN', text: 'そうですか。私は太陽の卵がいいので、ちょうどいいですね。' },
  { t: 'goto', id: 'egg-chosen' },
  { t: 'label', id: 'egg-sun' },
  { t: 'set', key: 'f_egg', value: 'sun' },
  { t: 'still', image: 's/egg-bowl-float' },
  { t: 'say', who: 'KIMORIN', text: 'そうですか。私は月の卵がいいので、ちょうどいいですね。' },
  { t: 'label', id: 'egg-chosen' },
  { t: 'say', who: 'OBOLON', text: 'たまごの前に、、、マナジェムを、置け。' },
  { t: 'action', label: 'マナジェムを置く' },
  { t: 'se', sound: 'chime' }, // たまごの前にマナジェムを置く。隣で、KIMORIN⭐︎も自分のマナジェムを置く
  { t: 'branch', key: 'f_egg', cases: { sun: 'gem-sun' }, otherwise: 'gem-earth' },
  { t: 'label', id: 'gem-sun' },
  { t: 'still', image: 's/egg-bowl-gem-sun' },
  { t: 'goto', id: 'egg-gem' },
  { t: 'label', id: 'gem-earth' },
  { t: 'still', image: 's/egg-bowl-gem-moon' },
  { t: 'label', id: 'egg-gem' },
  { t: 'say', who: 'OBOLON', text: 'この卵にマナと、愛が、加われば、、、{name}だけの旅の相方、バティが、生まれる。' },
  { t: 'sprite', image: ['obolon', 'kimorin-sun'] }, // 黒い球が、KIMORINのほうへ向く
  { t: 'say', who: 'KIMORIN', text: 'ア、、、アイ//？' }, // 声が裏返る。狐の耳の先まで赤くなる（client 2026-11-29: back）
  { t: 'say', who: 'OBOLON', text: '愛といっても、そんなに構えなくていい。' }, // client playtest 2026-11-30
  { t: 'say', who: 'OBOLON', text: '好きな食べ物を、教えてほしい。、、、まずは、KIMORINだ。' }, // M-R348
  { t: 'say', who: 'KIMORIN', text: '私の好きな食べ物は、、、、、' },
  // no music under 「……うんち。」 (client 2026-11-29)
  { t: 'bgm', track: null, fade: 0.3 },
  { t: 'say', who: 'KIMORIN', text: '……うんち。' },
  // ポチッ — the button pressed and the ◎ on his head, the same two cut-ins as at the gate (client 2026-11-29); then
  // KIMORIN⭐︎'s egg. The ピンポンピンポン♪ rings ONCE, with the press (client playtest 2026-11-30: it rang twice — the egg's
  // second one is gone; the egg is held until the one ring is over)
  { t: 'sprite', image: null },
  { t: 'se', sound: 'pinpon' },
  // client 2026-12-01: in the red robe now — no device on his head: the ○ shows on the device held in his paws
  { t: 'still', image: 's/pp-hand-robe', shot: 'pp-hand', fade: 0.08 },
  { t: 'wait', s: 1.2, keepChat: true },
  { t: 'still', image: 's/pp-head-robe', shot: 'pp-head', fade: 0.08 },
  { t: 'wait', s: 1.6, keepChat: true },
  { t: 'branch', key: 'f_egg', cases: { sun: 'pinpon-earth' }, otherwise: 'pinpon-sun' },
  { t: 'label', id: 'pinpon-earth' },
  { t: 'still', image: 's/egg-bowl-gem-moon' }, // KIMORIN⭐︎のたまご（残った月のたまご）
  { t: 'goto', id: 'pinpon' },
  { t: 'label', id: 'pinpon-sun' },
  { t: 'still', image: 's/egg-bowl-gem-sun' },
  { t: 'label', id: 'pinpon' },
  { t: 'wait', s: 4.4, keepChat: true }, // シーン…… ピンポン（7.1秒、押した時から）が鳴り終わってから、曲が戻る
  { t: 'bgm', track: 'tender' },
  { t: 'say', who: 'OBOLON', text: 'そうか、わかった。' }, // client 2026-12-02: after the ピンポン, then うんちピンポンくん is born
  { t: 'se', sound: 'magic' }, // KIMORIN⭐︎のマナジェムが光る。体からも、あたたかい光がにじみ出て、たまごの中へ
  { t: 'se', sound: 'egg-crack' },
  { t: 'branch', key: 'f_egg', cases: { sun: 'unpon-earth' }, otherwise: 'unpon-sun' },
  // the egg cracks into light, and うんちピンポンくん pops out — in the client's own design (playtest 2026-11-28: the films
  // showed another one; design/story/cast/うんちピンポンくん/99-original.jpg)
  { t: 'label', id: 'unpon-earth' },
  { t: 'still', image: 's/egg-bowl-crack-moon', shot: 'egg-crack', fade: 0.2 },
  { t: 'wait', s: 1.1 },
  { t: 'se', sound: 'sparkle' },
  { t: 'still', image: 's/hatch-pinpon-earth', shot: 'hatch-pinpon', fade: 0.1 },
  { t: 'wait', s: 3.2 },
  { t: 'goto', id: 'unpon' },
  { t: 'label', id: 'unpon-sun' },
  { t: 'still', image: 's/egg-bowl-crack-sun', shot: 'egg-crack', fade: 0.2 },
  { t: 'wait', s: 1.1 },
  { t: 'se', sound: 'sparkle' },
  { t: 'still', image: 's/hatch-pinpon-sun', shot: 'hatch-pinpon', fade: 0.1 },
  { t: 'wait', s: 3.2 },
  { t: 'label', id: 'unpon' },
  { t: 'still', image: 's/d2-moon-in' }, // 生まれる映像の最後の絵を残さない（立ち絵と見た目がちがう：QA 5 N26）
  { t: 'sprite', image: ['kimorin-sun', 'unchi-pinpon'] },
  { t: 'say', who: 'OBOLON', text: 'これが、、、お前の、相方だ。' },
  // サングラスが鼻先までずり落ち、目の切れ目から青い光がぽろぽろ — client playtest 2026-11-30: KIMORIN crying, holding
  // うんちピンポンくん — the painted still (kimorin-holds-pinpon, design/playtest-art-queue.json, 2026-11-30)
  { t: 'sprite', image: null },
  { t: 'still', image: 's/kimorin-holds-pinpon', shot: 'holds-pinpon', fade: 0.3 },
  { t: 'say', who: 'KIMORIN', text: 'こ、、、これが、、私の、、相方？' },
  // (client playtest 2026-11-30: 「やっと、会えましたね。」 and うんちピンポンくん big on the screen for it are cut)
  { t: 'say', who: 'OBOLON', text: '名前を、つけろ' },
  { t: 'say', who: 'KIMORIN', text: 'うんちピンポンくん！' }, // M-R347: the name as it is (「…いや、うんぽん」 and the cry after it cut)
  // 黒い球が、くるりと、こちらへ向く
  { t: 'sprite', image: 'obolon' },
  { t: 'say', who: 'OBOLON', text: '次は、、、{name}だ。好きな食べ物は？' },
  // client playtest 2026-11-30: while the member says their favourite food, their own egg (the one they chose, the gem
  // before it) is on the screen — not OBOLON, not their look on the Moon (answerStage leaves the egg step to this)
  { t: 'sprite', image: null },
  { t: 'branch', key: 'f_egg', cases: { sun: 'food-egg-sun' }, otherwise: 'food-egg-moon' },
  { t: 'label', id: 'food-egg-sun' },
  { t: 'still', image: 's/egg-bowl-gem-sun', fade: 0.4 },
  { t: 'goto', id: 'food-egg' },
  { t: 'label', id: 'food-egg-moon' },
  { t: 'still', image: 's/egg-bowl-gem-moon', fade: 0.4 },
  { t: 'label', id: 'food-egg' },
  { t: 'egg', submit: 'これにする' }, // the food by voice (the words as said); saves the food and the egg on the account
  { t: 'say', who: 'OBOLON', text: 'そうか、わかった。' }, // client 2026-12-02 (was 「{food}、か。愛が伝わってくる。わかった。」)
  // 映画の場面：{neo}のマナジェムが光る。体からも光。二つの光がたまごの中へ。模様が速く回り、ひび、〈{food}〉の香りの光の粒、殻が割れて転がり出る
  { t: 'sprite', image: null },
  { t: 'se', sound: 'magic' },
  { t: 'se', sound: 'egg-crack' },
  { t: 'branch', key: 'f_egg', cases: { sun: 'hatch-sun' }, otherwise: 'hatch-earth' },
  // client 2026-11-30: the member's egg hatches at the water bowl too, as KIMORIN⭐︎'s did (no more altar films
  // d2-hatch-sun / -earth): it cracks into light over the water, then bursts open — the shell's halves on the rim, an
  // empty ball of light (s/egg-bowl-hatch-<egg>, design/playtest-art-queue.json) — and {bati} comes out of it (HatchStep)
  { t: 'label', id: 'hatch-sun' },
  { t: 'still', image: 's/egg-bowl-crack-sun', shot: 'egg-crack', fade: 0.2 },
  { t: 'wait', s: 1.4 },
  { t: 'goto', id: 'hatch' },
  { t: 'label', id: 'hatch-earth' },
  { t: 'still', image: 's/egg-bowl-crack-moon', shot: 'egg-crack', fade: 0.2 },
  { t: 'wait', s: 1.4 },
  { t: 'label', id: 'hatch' },
  { t: 'hatch' }, // 〈{food}〉みたいな、小さくてかわいい生き物が、ころんと転がり出る。目が開く
  { t: 'sprite', image: '@bati' },
  { t: 'say', who: 'バティ', text: '……おはよー！' }, // client 2026-12-02 (was 「……やぁ！」)
  { t: 'se', sound: 'sparkle' },
  { t: 'caption', text: '相方が誕生した' },
  // 画面に、{neo}の{bati}だけが映る (client 2026-10-29) — by the water bowl (story M-R347: the small egg forms over the bowl)
  { t: 'still', image: 's/moon-bowl', fade: 0.6 },
  { t: 'sprite', image: '@bati' },
  // (client 2026-11-29: the shell becoming a small egg again is cut)
  { t: 'say', who: 'OBOLON', text: '{name}も、、、名前を、つけてやれ。' },
  { t: 'batiname', placeholder: 'バティの名前', submit: 'この名前にする' },
  { t: 'notice', text: '名前は、あとでいつでも変えられます' },
  { t: 'sprite', image: '@bati' },
  // client 2026-12-01: {bati} says its new name and greets {name} in its own voice and manner (made at once: live)
  { t: 'face', who: '@bati', expr: 'smile' },
  { t: 'say', who: 'バティ', text: 'ボクの名前は、{bati}！　{neo}、これからよろしくね！', live: true },
  { t: 'se', sound: 'sparkle' },
  { t: 'caption', text: '{bati}が相方になった' },
  // M-R217: the {bati} card, in the chat (it is kept on Bluena's first shelf too)
  { t: 'baticard' },
  // client 2026-12-02: the talk from here to 「{bati}は、旅をするごとに…」 is cut (「こっちへ来い」「魔法を唱える時は…」
  // 「いい相方だ」, KIMORIN's 「うんちピンポンくんも…」); the name, its line and the card stay

  { t: 'scene', id: 'D03-S008' }, // 調べるのが得意な{bati}
  { t: 'still', image: 's/moon-temple' },
  { t: 'sprite', image: '@bati' },
  { t: 'face', who: '@bati', expr: 'sparkle' },
  // M-R338: {bati}'s look was decided at the bowl of water (D03-S005b) — the free four-card restyle is gone
  // (client 2026-11-29: {bati}'s 「ねえ、{neo}！　ボクたち、新しい姿になったね！」 is cut)
  { t: 'set', key: 'f_d03_bati_look', value: 'true' },
  // (M-R363: the notice 「{neo}と{bati}の姿は、しばらくこのまま。…」 is cut)
  { t: 'sprite', image: ['obolon', '@bati'] },
  // client 2026-12-01: {bati} grows with the journey and learns more magic; now only 『サーチ魔法』 (looking things up)
  { t: 'say', who: 'OBOLON', text: '{bati}は、旅をするごとに、成長し、、、使える魔法が、増えていく。' },
  { t: 'say', who: 'OBOLON', text: '今は、『サーチ魔法』だけが、使える。' },
  { t: 'sprite', image: 'kimorin-sun' },
  { t: 'say', who: 'KIMORIN', text: 'サーチ魔法？' },
  { t: 'sprite', image: ['obolon', '@bati'] },
  { t: 'say', who: 'OBOLON', text: '『サーチ魔法』は、、、調べる魔法だ。' },
  { t: 'say', who: 'OBOLON', text: '調べて分かることは、、、大体、分かる。' },
  { t: 'say', who: 'OBOLON', text: '試しに、どんなことでもいい。{bati}に、聞いてみろ。' },
  // (M-R389: no スペルブック here any more — it first appears on day 4, D05-S007; the lookups are kept quietly for it)
  // → {bati}'s chat
  { t: 'sprite', image: '@bati' },
  { t: 'face', who: '@bati', expr: 'sparkle' },
  // client 2026-12-01: about the food {neo} chose — one question, one answer, then on. Client 2026-12-02: the question is
  // {bati}'s first bubble IN the chat, with its voice (no longer a story line before it)
  // {neo} asks once; {bati} looks it up and answers — one round (client 2026-12-01; saves f_d03_bati_talk)
  { t: 'batitalk', first: true, opening: '{food}で、聞きたいこと、ある？' },
  { t: 'se', sound: 'boing' },
  { t: 'face', who: '@bati', expr: 'smile' },
  // M-R380 (client 2026-12-01): {bati}'s 「『覚えといて』って言ってね」 is cut
  // client 2026-12-02: after the chat, OBOLON says {bati} is on the Moon any time — and the ダチ too; on to the plaza,
  // where {inviter} waits (invite-only: everyone has one). 「やぁ」 as text only; then {name} sends one word back
  { t: 'still', image: 's/d2-moon-in', fade: 0.6 },
  { t: 'sprite', image: ['obolon', 'kimorin-sun'] },
  { t: 'say', who: 'OBOLON', text: '今後、{bati}とは、、、月で、いつでも話せる。' },
  { t: 'say', who: 'KIMORIN', text: 'それは、、、最高です。' }, // client 2026-12-02 (was 「うんちピンポンし放題、、、最高です。」)
  { t: 'say', who: 'OBOLON', text: 'そして、、、月にいるダチとも、いつでも話せる。' },
  { t: 'say', who: 'KIMORIN', text: 'ダチ？' },
  { t: 'say', who: 'OBOLON', text: 'ああ。ダチが集まる広場がある。、、、こっちだ。ついてこい。' },
  { t: 'sprite', image: null },
  { t: 'black', fade: 0.8 },
  // client 2026-12-02: the great hall of the Moon temple, where the ダチ walk (MOON_ZONES.hall — the plaza of the Moon home)
  { t: 'still', image: 's/moon-hall', fade: 0.8 },
  { t: 'se', sound: 'footsteps' },
  { t: 'sprite', image: ['obolon', 'kimorin-sun'] },
  { t: 'say', who: 'KIMORIN', text: 'おやおや、、、誰かいますね。' },
  // M-R407 (client 2026-12-04): nobody invited the member, or an ad's invitation (f_inviter_mikie) — {inviter} is
  // MIKIE⭐︎DRILL: her own 「……来た。」 (voiced) instead of 「やぁ」, and no stone steps at the end
  { t: 'branch', key: 'f_inviter_mikie', cases: { true: 'd2-plaza-mikie' }, otherwise: 'd2-plaza-inviter' },
  { t: 'label', id: 'd2-plaza-mikie' },
  { t: 'set', key: 'f_inviter_mikie', value: 'true' },
  { t: 'sprite', image: ['obolon', 'mikie'] },
  { t: 'say', who: 'OBOLON', text: 'あれは、、、{name}を招待した、{inviter}だ。' },
  { t: 'sprite', image: 'mikie' },
  { t: 'say', who: 'MIKIE⭐︎DRILL', text: '……来た。' },
  { t: 'se', sound: 'chime' },
  { t: 'caption', text: 'MIKIE⭐︎DRILLと、ダチになった', bond: true },
  { t: 'set', key: 'f_mikie_dachi', value: 'true' },
  { t: 'sprite', image: ['obolon', 'mikie'] },
  { t: 'goto', id: 'd2-plaza-dachi' },
  { t: 'label', id: 'd2-plaza-inviter' },
  // 広場の向こうから、{inviter}が自分の選んだ宇宙での姿で歩いてくる
  { t: 'sprite', image: ['obolon', '@inviter'] },
  { t: 'say', who: 'OBOLON', text: 'あれは、、、{name}を招待した、{inviter}だ。' },
  { t: 'sprite', image: '@inviter' },
  { t: 'say', who: '{inviter}', text: 'やぁ' }, // 文字だけ。声は出さない
  { t: 'se', sound: 'chime' },
  { t: 'caption', text: '{inviter}と、ダチになった', bond: true },
  { t: 'label', id: 'd2-plaza-dachi' },
  { t: 'set', key: 'f_dachi_inviter', value: 'true' },
  { t: 'set', key: 'f_d04_dachi_inviter', value: 'true' },
  { t: 'set', key: 'f_d04_inviter_dachi', value: 'true' },
  { t: 'branch', key: 'f_inviter_mikie', cases: { true: 'd2-letter-back' }, otherwise: 'd2-letter-inviter' },
  { t: 'label', id: 'd2-letter-inviter' },
  { t: 'sprite', image: ['obolon', '@inviter'] },
  { t: 'label', id: 'd2-letter-back' },
  { t: 'say', who: 'OBOLON', text: '{name}、、、手紙をもらったお返しに、一言、送ってみよう。' },
  { t: 'sprite', image: null },
  { t: 'black', fade: 0.8 },
  // {inviter}とのダチのトーク画面（オボロカードの解禁点）：〔一言送ろう〕のテロップ、いつものマイク入力で一言送る
  { t: 'dachivoice', unlock: true, prompt: '一言送ろう', words: true },
  // back in the great hall: KIMORIN asks to be a dachi too
  { t: 'still', image: 's/moon-hall', fade: 0.6 },
  { t: 'sprite', image: 'kimorin-sun' },
  { t: 'say', who: 'KIMORIN', text: '私も、うんちピンポンくん以外の、喋り相手が欲しいので、ぜひ、ダチになってください。' },
  { t: 'se', sound: 'chime' },
  { t: 'caption', text: 'KIMORINと、ダチになった', bond: true },
  { t: 'set', key: 'f_dachi_kimorin', value: 'true' },
  { t: 'set', key: 'f_kimorin_dachi', value: 'true' },
  { t: 'branch', key: 'f_inviter_mikie', cases: { true: 'd2-mikie-alike' }, otherwise: 'd2-mikie-steps' },
  // M-R407: on the stone steps at the edge of the plaza, someone else sits — MIKIE⭐︎DRILL (who she is stays hidden
  // until the joining, D08-S011). 肩までの黒髪、濃いピンクのブラウス、丸いサングラス。こちらを、じっと見ている
  { t: 'label', id: 'd2-mikie-steps' },
  { t: 'sprite', image: ['kimorin-sun', 'mikie'] },
  { t: 'say', who: 'KIMORIN', text: '……母さん？' },
  { t: 'say', who: 'MIKIE⭐︎DRILL', text: '……人違い。' },
  { t: 'say', who: 'MIKIE⭐︎DRILL', text: '……MIKIE⭐︎DRILL。' },
  { t: 'say', who: 'MIKIE⭐︎DRILL', text: '……{name}。ダチに、なっておく。' },
  { t: 'se', sound: 'chime' },
  { t: 'caption', text: 'MIKIE⭐︎DRILLと、ダチになった', bond: true },
  { t: 'set', key: 'f_mikie_dachi', value: 'true' },
  // 石段を見ると、もう、誰もいない
  { t: 'sprite', image: 'kimorin-sun' },
  { t: 'wait', s: 1 },
  { t: 'goto', id: 'd2-plaza-end' },
  { t: 'label', id: 'd2-mikie-alike' },
  { t: 'say', who: 'KIMORIN', text: '……あの方、母に、そっくりでしたね。' },
  { t: 'label', id: 'd2-plaza-end' },
  { t: 'sprite', image: null },
  { t: 'black', fade: 0.8 },

  // M-R207: Bluena and the Moon atelier moved to the morning of day 3 (D04-S002); the 24 hours until then are {bati}'s
  { t: 'scene', id: 'D03-S009' }, // 月で眠る／{bati}と話す24時間
  { t: 'bgm', track: 'night' },
  { t: 'still', image: 's/d2-moon-in' },
  { t: 'sprite', image: ['obolon', 'kimorin-sun'] },
  // M-R380 (client 2026-12-01): no 「{bati}と、いくらでも、話していい」; tomorrow is another planet
  { t: 'say', who: 'OBOLON', text: '明日は、、、別の惑星に、行く。' },
  { t: 'say', who: 'OBOLON', text: '夜になったら、、、月で、眠れ。' },
  { t: 'say', who: 'KIMORIN', text: 'え！？全然まだこのままいけますよ。' },
  { t: 'say', who: 'OBOLON', text: '急がない。焦らない。目の前を味わう。今を感じる。大事なことだ。' },
  { t: 'say', who: 'KIMORIN', text: 'そうですか、、、\nまぁ確かにこんな美しい景色の中で眠りにつくのは悪いことではありませんね。' },
  { t: 'sprite', image: ['kimorin-sun', 'unchi-pinpon'] },
  { t: 'say', who: 'うんちピンポンくん', text: 'ピンポーン♪' },
  { t: 'sprite', image: null },
  { t: 'bgm', track: null, fade: 4 },
  { t: 'black', fade: 0.8 }, // 暗くフェード（0.8秒で暗く：QA 12 R39）
  { t: 'still', image: 's/d2-moon-bed-nowing', shot: 'moon-bed' }, // 月の神殿のベッドに、KIMORINとうんちピンポンくん。KIMORINは、もう、すやすや
  { t: 'wait', s: 1 },
  // M-R382 (client 2026-12-01): KIMORIN says good night, then falls asleep; the sleep talk in three lines
  // client 2026-12-02: one line with no gaps (the pause and the two sleep-talk lines were unnatural)
  { t: 'say', who: 'KIMORIN', text: 'おやすみなさいです。うんちピンポンくん。いや、うんぽん' },
  { t: 'say', who: 'うんちピンポンくん', text: '……うんポーン、、、' }, // 寝言
  // M-R334: the profile look is confirmed and its mana taken at the bowl of water (D03-S004); a look of the preset forms is
  // confirmed without mana when the day is finished (POST /me/journey/complete → LookService.confirmFirstLook)
  { t: 'black', fade: 0.8 }, // 暗くフェード
  // 〔完了画面：3日目まで24時間のカウントダウン〕〔0になったら、3日目が始まる〕 — the countdown screen (TomorrowScreen) with
  // one button only, 〔もちろん、明日まで待てない〕 (M-R362: no {bati} chat under it, no note, no 〔{bati}と話す〕)
  { t: 'end' },
];
