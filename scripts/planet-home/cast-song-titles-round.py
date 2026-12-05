"""Client 2026-12-05: the voice round for the cast's further song titles (design/story-voices-round56-cast-song-titles.json),
each title read in that character's story voice like their first song's stitle.mp3. Characters with no story voice yet
(クロコパトラ, オニモンク, MIKIE⭐︎DRILL) are left out. Also writes design/cast/cast-songs/speakers.json (cast key → speaker)."""
import json

SPEAKERS = {
    "sapon": "サーぽん", "gari": "ガリみ♡", "ebi": "えびすけ", "uni": "ウニまる", "ika": "いかチョロ", "shari": "しゃりお",
    "kani": "かにぶぅ", "brother": "たこ焼きブラザー", "sister": "たこ焼きシスター", "kaiser": "大根カイザー", "freezy": "フリージー",
    "hipokin": "ヒポキン", "bossg": "ボスG", "longg": "ロングG", "hatg": "ハットG", "monban": "MONBAN", "kimorin": "KIMORIN",
}
songs = json.load(open("design/cast-songs-more.json", encoding="utf-8"))["songs"]
lines = [{"who": SPEAKERS[k], "text": s["title"]} for k, ss in songs.items() if k in SPEAKERS for s in ss]
json.dump(
    {
        "note": "依頼主 2026-12-05：住人・キモリンの新しい曲（2曲目・3曲目）の曲名を、その人の声で読み上げる（1曲目の stitle.mp3 と同じ扱い）。クロコパトラ・オニモンク・MIKIE⭐︎DRILL は物語の声がまだないので入れていない。Actions の「Story voices」を only=design/story-voices-round56-cast-song-titles.json で回す。できた声は apps/web/scripts/cast-title-voices.ts で public/planets/cast/<key>/stitle-<n>.mp3 に写す。",
        "lines": lines,
    },
    open("design/story-voices-round56-cast-song-titles.json", "w", encoding="utf-8"),
    ensure_ascii=False,
    indent=1,
)
json.dump(SPEAKERS, open("design/cast/cast-songs/speakers.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print(len(lines), "titles")
