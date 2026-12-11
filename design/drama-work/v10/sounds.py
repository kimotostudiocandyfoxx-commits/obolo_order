# SE / BGM for the drama animatic (ElevenLabs sound-generation + music). Outputs go to the private scratchpad only.
# usage: python3 sounds.py se [name,...]   |   python3 sounds.py bgm [name,...]   (no names = all missing)
import os, sys, concurrent.futures as cf
sys.path.insert(0, os.path.dirname(__file__)); import el
R = '/tmp/claude-0/s/988217262007/scratchpad/drama'
SE = {  # name: (prompt, seconds)
    'gasha': ('one heavy mechanical robotic footstep, metal clank on a school hallway floor, servo whir, dry, close', 0.9),
    'slam': ('a heavy steel desk dropped hard onto a classroom floor, deep boom with metallic rattle', 1.4),
    'zun': ('one deep heavy industrial drill impact, a low powerful thud with short metallic grind, cinematic', 1.2),
    'door': ('Japanese school classroom wooden sliding door opened briskly, single rattle slide, dry indoor', 1.4),
    'studiodoor': ('heavy soundproof studio door opening slowly, low creak and air seal release, large hall', 1.8),
    'heart': ('two slow deep human heartbeats, close and intimate, no music', 2.0),
    'chime': ('Japanese school bell chime over a speaker, classic four-note melody, slightly distant', 5.0),
    'squish': ('mayonnaise squeezed out of a plastic bottle, wet squelch, comedic, close', 0.9),
    'splash': ('soy sauce glugging out of a bottle and splashing onto food, quick and wet', 1.0),
    'ping': ('smartphone message notification ping, short and clean', 0.8),
    'trend': ('bright modern app notification chime, two rising tones, celebratory', 1.0),
    'notifs': ('many smartphone notification pings and buzzes overlapping faster and faster, a chaotic pile of alerts', 3.5),
    'news': ('several television news broadcasts overlapping, indistinct chatter, studio jingles and camera shutters, chaotic', 4.0),
    'shutter': ('burst of paparazzi camera shutters and flashes, crowd murmur', 2.0),
    'zawa': ('a classroom of Japanese teenagers murmuring in surprise, excited whispers, short', 2.2),
    'whisper': ('students whispering and giggling quietly in a classroom, mocking, close', 2.6),
    'whoosh': ('low eerie descending whoosh, subtle cinematic transition', 1.6),
    'drone': ('faint ominous low ambient drone, dark mist flowing over a city, no melody', 8.0),
    'glasses': ('sunglasses unfolded with a small click, soft swish', 0.8),
    'shine': ('soft magical sparkle shimmer, a gentle twinkle chime', 2.0),
    'rise': ('magical light streak rising up into the sky, airy shimmering whoosh ascending', 2.4),
    'appear': ('magical object materializing with a soft glowing chime and warm hum', 2.0),
    'vanish': ('mystical shimmer dissolving into particles, fading airy sparkle', 2.6),
    'pop': ('small clean UI pop sound for a graph appearing on screen', 0.6),
    'tvon': ('old television switched on, click and brief static then a live audience hall', 1.4),
    'tvoff': ('television switched off, click and short electronic power down', 1.0),
    'trash': ('a paper envelope tossed into a small plastic trash bin, light thump', 0.9),
    'doorclose': ('bedroom door closed gently, soft wooden thud and latch click', 1.2),
    'gasp': ('a studio audience gasping together in surprise', 1.6),
    'murmur': ('a TV studio audience murmuring and buzzing, confused', 2.4),
    'applause': ('a TV studio audience bursting into enthusiastic applause and cheers', 4.0),
    'hall': ('quiet large audition hall room tone, faint air and distant crew movement', 6.0),
}
BGM = {  # name: (prompt, ms)
    'demo': ("Lo-fi bedroom demo by a teenage beginner producer: soft electric piano chords, simple hopeful melody, dusty drum loop, slightly rough, warm, 80 bpm, instrumental, sounds like it is playing from earphones", 40000),
    'roof': ("Instrumental underscore for a Japanese anime drama rooftop scene at noon. Solo felt piano, soft sustained strings enter gently after 15 seconds, slow 66 bpm, D major, tender, bittersweet and quietly hopeful, minimal and sparse, no drums, no vocals, ends with a soft fade", 100000),
    'cafe': ("Instrumental underscore for a warm anime drama cafe scene. Gentle nylon acoustic guitar and soft celesta with light piano, 80 bpm, nostalgic and warm, intimate, quietly encouraging, no drums, no vocals, calm ending", 60000),
    'gate': ("Instrumental cinematic anime underscore for a mysterious, moving finale: a glowing envelope, an old gatekeeper, a magical gate. Low warm strings and soft harp arpeggios, a music box motif, slow 60 bpm, building gently to a luminous hopeful swell with soft wordless choir pads, then resolving softly. No drums, no vocals", 60000),
    'stage_rina': ("Bright upbeat K-pop girl idol audition stage backing track, 124 bpm, sparkling synths, punchy drums, bass, catchy and energetic, polished, instrumental only", 30000),
    'stage_n19': ("Hard-hitting K-pop boy group dance track, 130 bpm, heavy 808 bass, sharp snares, dark synth hook, confident and powerful, instrumental only", 25000),
    'intro': ("Ominous modern cinematic underscore for an opening montage about information overload: pulsing low synths, ticking clock pulse, rising tension, then thinning into a quiet foggy drone. No vocals", 40000),
}
def run(kind, names):
    tab = SE if kind == 'se' else BGM; d = f'{R}/{kind}'; os.makedirs(d, exist_ok=True)
    names = names or [k for k in tab if not os.path.exists(f'{d}/{k}.mp3')]
    def one(k):
        p, x = tab[k]; o = f'{d}/{k}.mp3'
        try:
            el.sfx(p, o, x, 0.5) if kind == 'se' else el.music(p, x, o); return k, 'ok'
        except Exception as e: return k, str(e)[:200]
    with cf.ThreadPoolExecutor(4) as ex:
        for k, r in ex.map(one, names): print(kind, k, r, flush=True)
if __name__ == '__main__':
    run(sys.argv[1], sys.argv[2].split(',') if len(sys.argv) > 2 else [])
