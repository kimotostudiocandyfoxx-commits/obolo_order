import type { Step } from './script';

/**
 * DAY 1 【地球の本部】 — the story of 2026-10-15 (review/DAY1.md, story 3b44a0b; M-R44〜M-R61).
 * From the invitation to MONBAN's 「わかった、それではまた明日会おう。」. The invitation carries the inviter's
 * own words (M-R354: no more — the note is read on day 2, as a letter with the mana gem). OBOLON asks the name (no age, no "shall I talk"),
 * talks until 「oboloとは、、、」 and MONBAN stops him; MONBAN offers the ticket ［切符を受け取る／受け取らない］
 * (受け取らない stops the day at the choice). The riddles, the gem and the letter moved to day 2.
 * The client's Day-1 motions are kept where they match the story: 1–4 invitation, 5–6 HQ, 7/9 MONBAN,
 * 10 the invitation floats, 11 the gate opens, 12–13 the temple and OBOLON, 14–17/19 the universe,
 * 27–28 MONBAN steps in.
 * Saved: name, choice1 (day 7 quotes it), f_d01_ticket.
 */
export const DAY1: Step[] = [
  { t: 'scene', id: 'D01-S000' },
  // D01-S000 招待信号: the opening film (M-R90/M-R93) was taken out by the client (2026-11-28); the seal gate (sound /
  // voice / birth year) still opens day 1, then straight to the invitation.
  // BGM (client, 2026-10-04): opening → MONBAN's theme from MONBAN → OBOLON's theme from OBOLON.
  { t: 'bgm', track: 'opening' },
  { t: 'motes', count: 36 }, // 金色の光の粒（演出）
  // no 「1日目」 after the film (client 2026-10-29)
  { t: 'scene', id: 'D01-S001' },
  // D01-S001 招待状 (production 2026-10-19/20: the client's motions with their painted words taken out; words set in code)
  { t: 'video', motion: '1-c' }, // 光の粒がらせんを描いて集まり、封筒になる
  { t: 'caption', text: '招待信号を受信しました' },
  { t: 'action', label: '封を開く' },
  // Seedance clips (2026-10-20): each starts and ends on the pictures around it
  { t: 'se', sound: 'magic' },
  { t: 'video', motion: 'd1-open' }, // 封印が光って回り、封筒が開いて、白紙の招待状が出てくる
  { t: 'se', sound: 'chime' }, // 文字がにじみ出る
  { t: 'invitation', fromMotion: true }, // 招待状の文字（M-R354: 「招待者　{inviter}」だけ。招待者のひとことは2日目の手紙で）
  { t: 'action', label: '本部へ向かう' },

  { t: 'scene', id: 'D01-S003' },

  // D01-S003 本部とMONBAN
  { t: 'se', sound: 'magic' }, // 文字が光って浮かび、消える
  { t: 'video', motion: 'd1-fold' }, // 白紙になった招待状が、折り鶴に折りたたまれる
  { t: 'se', sound: 'whoosh' }, // the crane takes off (client 2026-11-22: the way to the gate wanted sound)
  { t: 'video', motion: '5-f' }, // 鶴が星空を飛ぶ
  // the client's own music (2026-11-28) from just before the crane reaches HQ until just before the Earth temple: it
  // replaces the end of the opening theme and MONBAN's theme on day 1 (day 2 keeps MONBAN's theme). It comes in 2 s into
  // the arrival (client playtest 2026-11-28: 「2秒遅く」), the picture is not held back for it
  { t: 'se', sound: 'portal' },
  { t: 'se', sound: 'whoosh' },
  { t: 'video', motion: 'd1-arrive', bgmAt: { track: 'hq2', at: 2 } }, // client 2026-12-02: the new HQ music (bgm-hq2) // 金の雲を抜けて都へ降り、門の光に飛びこむ
  { t: 'loop', motion: 'd1-gate-loop' },
  { t: 'caption', text: '本部に到着しました' },
  { t: 'action', label: '中に入る' },
  { t: 'motes', count: 0 },
  { t: 'se', sound: 'veil' }, // the gate's veil of light (M-R180: no doors), a low soft tone, never loud
  // 門へ進みながら、門が閉まる → 門の前に黒い煙が湧いて、MONBANが現れる; the telop shows over his arrival and goes (QA 6 N18: it stayed in the chat)
  // day 1: the client's HQ music keeps playing through MONBAN (2026-11-28; MONBAN's own theme used to start here)
  { t: 'video', motion: 'd1-monban', captions: [{ text: 'MONBANが現れた', from: 7, to: 9.8 }] },
  // client playtest 2026-11-30: the seam jumped — a little slower, each pass crossfading into the next, every other one mirrored
  { t: 'loop', motion: '9-l', mode: 'mirror-xfade', rate: 0.85 }, // no camera shake here: it looked cheap (client 2026-10-22)
  { t: 'cam', move: 'in', focus: '50% 30%' }, // 喋るMONBANに寄る
  { t: 'say', who: 'MONBAN', text: '誰だお前…。\nここは秘密結社だ…。' },
  { t: 'say', who: 'MONBAN', text: 'この先はObolo Orderしか入れない…帰れ…。' },
  { t: 'cam', move: 'out' },
  { t: 'action', label: '招待状を見せる' },
  { t: 'video', motion: 10 }, // 招待状が、MONBANの両手の上に光りながら浮かぶ
  { t: 'cam', move: 'in', focus: '50% 30%' },
  { t: 'say', who: 'MONBAN', text: 'なるほど…。\n{inviter}から…招待されたのか…。' },
  { t: 'cam', move: 'out' },
  { t: 'bgvideo', motion: 11 }, // 門の光の幕がほどける（M-R180）— その間に「門をくぐり…」（client 2026-10-20）
  { t: 'say', who: 'MONBAN', text: '門をくぐり、地球の神殿に行け…。' },
  { t: 'action', label: '門をくぐり、地球の神殿に向かう' },
  { t: 'se', sound: 'footsteps' }, // through the gate to the temple (client 2026-11-22)

  { t: 'scene', id: 'D01-S006' },

  // D01-S006 OBOLON
  // the HQ music fades slowly while we walk in, gone before OBOLON's light falls (client 2026-10-20 / 2026-11-28)
  { t: 'bgm', track: null, fade: 6 },
  { t: 'video', motion: 12, captions: [{ text: '地球の神殿に着いた', from: 6, to: 10 }] }, // 門をくぐり、神殿の中へ → 光の柱
  { t: 'bgm', track: 'obolon' },
  { t: 'loop', motion: 13 },
  { t: 'caption', text: 'OBOLONが現れた' },
  { t: 'say', who: 'OBOLON', text: '俺の名前はOBOLON、双子座だ。' },
  { t: 'say', who: 'OBOLON', text: 'お前のことは、なんて呼べばいい？' },
  // M-R350 (client 2026-11-29): a 呼び名, with a reading (カタカナ) when it has kanji — shown as written, voiced by the reading
  // client playtest 2026-11-30: the placeholder 「呼び名orニックネーム」, no 「本名じゃなくてOK」 note
  { t: 'name', placeholder: '呼び名orニックネーム', submit: '名乗る' },
  // OBOLON's voice of the next line is made at once (a short 間 while it is); not ready in 5 s → the line is skipped
  // (words and voice) and OBOLON goes on with 「、、、いい名前だ。」 (StoryPlayer nameVoiceNow, POST /voice/lines/now)
  { t: 'say', who: 'OBOLON', text: '{name}、、、か。', needsVoice: true },
  { t: 'say', who: 'OBOLON', text: '、、、いい名前だ。' },
  { t: 'say', who: 'OBOLON', text: 'ここは、宇宙秘密結社だ。' },
  { t: 'say', who: 'OBOLON', text: '{name}は、宇宙に、行ってみたいと思うか？' },
  // client 2026-12-02: three buttons here, no mic (the mic and its permission come at the next voice answer)
  { t: 'choice', key: 'choice1', options: [{ label: '行きたい' }, { label: '行きたくない' }, { label: 'まだわからない' }] },
  { t: 'say', who: 'OBOLON', text: 'そうか。' },
  { t: 'say', who: 'OBOLON', text: '実はな、{name}は、、、' },
  { t: 'say', who: 'OBOLON', text: '、、、もう宇宙にいる。' },
  // the universe plays behind the words: OBOLON talks as the Earth comes up, and on through the
  // galaxy (a tap goes on while the motions keep playing — client 2026-10-20)
  { t: 'bgvideo', motion: 14, then: [15], rate: 1.1 }, // 天井が夜空になり、地球が浮かぶ
  { t: 'say', who: 'OBOLON', text: 'この星、地球は\n宇宙の中にある。' },
  { t: 'bgvideo', motion: 16, rate: 1.1 }, // 宇宙へ引いていく
  { t: 'say', who: 'OBOLON', text: '地球も、俺も、{name}も。\n想像しうる全てが\n宇宙、そこで生まれる。' },
  { t: 'bgvideo', motion: 17, then: [19], rate: 1.1 },
  // M-R200: 「何かの偶然、何かの欲望…」 cut from the script
  { t: 'say', who: 'OBOLON', text: '“Obolo Order”\nそれは、新しい何かを、生み出す者達' },
  { t: 'say', who: 'OBOLON', text: '楽しむ心が、万物を創る。' },
  { t: 'say', who: 'OBOLON', text: '創るだけじゃない。' },
  { t: 'say', who: 'OBOLON', text: 'そう、\nobolo…とはなんなのか' },
  { t: 'say', who: 'OBOLON', text: 'わかりやすく、言う。' },
  // client 2026-11-29: the universe at 1.1× (above); after 「oboloとは、、、」 the film plays to its end by itself, then the
  // dark (a short fade, also when tapped on early) and MONBAN
  { t: 'say', who: 'OBOLON', text: 'oboloとは、、、', afterVideo: true },
  // 黒い球の後ろに、日食のような金の光の輪 → 暗転
  { t: 'bgm', track: 'monban' },
  { t: 'black', fade: 0.8 },
  { t: 'say', who: 'MONBAN', text: 'おい待て、そこまでだ。' },
  { t: 'video', motion: '27-c' }, // 光が戻る。金の光の輪を背負ったMONBANが、OBOLONの前に立っている
  { t: 'loop', motion: '28-l' },
  { t: 'say', who: 'MONBAN', text: 'OBOLON、それは喋りすぎだ。' },

  { t: 'scene', id: 'D01-S012' },

  // D01-S012 宇宙へ行ってみるか？
  { t: 'cam', move: 'in', focus: '50% 30%' },
  // the client's lines (2026-10-20)
  { t: 'say', who: 'MONBAN', text: 'それより先はObolo Orderしか知ることができない。' },
  { t: 'say', who: 'MONBAN', text: 'ただ、お前はObolo Orderに招待されてここに来た。' },
  { t: 'say', who: 'MONBAN', text: 'だから知る権利がある。' },
  { t: 'say', who: 'MONBAN', text: 'もし宇宙やこの秘密結社に興味があるなら、' },
  { t: 'say', who: 'MONBAN', text: '明日、お前に宇宙行きの切符を送るが' },
  { t: 'say', who: 'MONBAN', text: '宇宙へ行ってみるか？' },
  { t: 'label', id: 'ticket' },
  { t: 'choice', key: 'f_d01_ticket', options: [{ label: '切符を受け取る', goto: 'take' }, { label: '受け取らない' }] },
  { t: 'say', who: 'MONBAN', text: '……そうか…。気が変わったら、また来い…。' },
  { t: 'pause', resume: 'ticket' }, // 今日はここで終わる。次に開くと、この選択から
  { t: 'label', id: 'take' },
  { t: 'say', who: 'MONBAN', text: 'わかった、それではまた明日会おう。' },
  { t: 'cam', move: 'out' },
  { t: 'se', sound: 'veil' }, // 大広間の光が、すっと落ちる。遠くで、門の光の幕が張られる低い鈴の音（M-R180: no doors, a veil of light）
  { t: 'motes', count: 60 }, // 金と黒の都が、光の粒になってほどけ、真っ暗な宇宙に戻る
  { t: 'black' },
  { t: 'end' },
];
