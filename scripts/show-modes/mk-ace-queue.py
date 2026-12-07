#!/usr/bin/env python3
"""Queue for the ACE-Step placeholder beats (client 2026-12-07). Round 1 tries three prompt styles per mode:
  t = ACE-Step's own caption style (comma-separated genre / instrument / mood / production tags),
  d = a descriptive sentence with production words,
  p = tags + mix/master words and a section map.
Round 2 adds more tracks in the style that measured best per mode. Writes design/beats/ace-queue.json."""
import json, sys

MODES = {
    # id: (mode, bpm, key, genre tags, instruments, mood, description)
    'ageage': ('アゲアゲ', 145, 'F minor',
               'uplifting trance, hard trance, festival edm, hands up',
               'punchy four-on-the-floor kick, rolling offbeat bass, huge bright supersaw lead, sidechained pads, white noise risers, crash cymbals',
               'euphoric, energetic, explosive, joyful',
               'a peak-time festival trance anthem that hits hard from the first bar, with euphoric supersaw hooks and a big drop'),
    'rapper': ('ラッパー', 140, 'G minor',
               'trap, uk drill, dark trance, hip hop beat',
               'hard 808 sub bass with slides, rolling triplet hi-hats, sharp snare on beat three, dark trance pad, haunting plucked lead, deep reverb',
               'dark, menacing, confident, hypnotic',
               'a modern half-time trap and drill cypher beat for rappers, with dark trance pads floating over hard 808s'),
    'emo': ('エモ', 172, 'C# minor',
            'melodic drum and bass, emotional trance, liquid dnb, future bass',
            'fast breakbeat drums, rolling reese bass, emotional supersaw chords, sparkling piano arpeggio, airy pads',
            'emotional, bittersweet, nostalgic, soaring',
            'a fast emotional melodic drum and bass track with soaring trance chords and a bittersweet piano hook'),
    'chill': ('チル', 124, 'A minor',
              'melodic house, progressive trance, deep house',
              'warm four-on-the-floor kick, round sub bass, plucky arpeggios, lush evolving pads, soft shakers, gentle claps',
              'chill, dreamy, warm, smooth, sunset',
              'a smooth melodic progressive house groove for a sunset rooftop, warm and dreamy but still danceable'),
    'race': ('レース', 148, 'A minor',
             'psytrance, full on psytrance, driving techno',
             'tight punchy kick, galloping rolling bassline, acid 303 squelch, fast arpeggiated synths, laser zaps, snare rolls',
             'driving, fast, intense, adrenaline, futuristic',
             'a high speed driving psytrance track for a racing game, relentless rolling bass and acid lines with constant forward motion'),
    'jfly': ('木星・森の旅', 130, 'E major',
             'melodic trance, future bass, uplifting progressive',
             'bouncy kick, bright plucks, glossy supersaw chords, chopped synth vocal-like leads without words, sparkling bells, wind chimes',
             'bright, adventurous, magical, happy, airy',
             'a bright magical melodic trance and future bass track for flying through an enchanted forest, light and adventurous'),
    'jparty': ('木星・パーティー', 128, 'B minor',
               'festival house, big room, party trance, electro house',
               'big room kick, bouncy bass stabs, brass-like synth hits, hands-up supersaw lead, claps on two and four, party risers',
               'party, celebration, fun, bouncy, festive',
               'a fun festival party house and trance track for a celebration, bouncy and catchy with big hands-in-the-air moments'),
}

PROD = 'professional mixing and mastering, polished modern production, punchy, crisp highs, tight low end, wide stereo, high fidelity'
SECTIONS = 'short 2-bar intro, then main groove, build-up, drop, steady loopable groove'


def item(mid, style, n, rnd):
    mode, bpm, key, genre, inst, mood, desc = MODES[mid]
    if style == 't':
        prompt = f'{genre}, {inst}, {mood}, {bpm} bpm, instrumental'
    elif style == 'd':
        prompt = f'Instrumental, {desc}. {bpm} BPM in {key}. Instruments: {inst}. Mood: {mood}. {PROD}. No vocals.'
    else:
        prompt = f'{genre}, {inst}, {mood}, {bpm} bpm, {SECTIONS}, {PROD}, instrumental'
    return {'id': f'{mid}-{style}{n}', 'mode': mode, 'round': rnd, 'bpm': bpm, 'key': key, 'style': style, 'prompt': prompt}


def main():
    q = [item(m, s, 1, 1) for m in MODES for s in 'tdp']
    # round 2: filled in after measuring round 1 (best style per mode), see argv
    if len(sys.argv) > 1:
        best = json.loads(sys.argv[1])  # {"ageage": "p", ...} plus optional counts
        for m, s in best.items():
            for n in (2, 3):
                q.append(item(m, s, n, 2))
    json.dump(q, open('design/beats/ace-queue.json', 'w'), ensure_ascii=False, indent=1)
    print(len(q), 'items')


main()
