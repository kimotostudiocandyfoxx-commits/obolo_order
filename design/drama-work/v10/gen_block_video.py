# M-R517 production video, one block at a time (stills approved first). Each AC still -> a Seedance 2.5 1080p clip that starts on that
# exact frame: design/mv-art/video/v1-<still>.mp4. build.py plays it when run with VIDPREFIX=v1.
# Mouths: MIKIE and MISAKO never move their mouths; everyone else moves the mouth only while speaking.
# Usage: python3 gen_block_video.py <block>
import json, sys
Q = '/home/user/obolo_order/design/mv-video-queue.json'; A = 'design/mv-art/out/mikiemv/ac/'
STY = ("Painterly animated feature film: a moving oil/gouache painting; keep the brush strokes, canvas texture and colours of the first frame. Every face, "
       "costume and object keeps exactly its first-frame design; faces never change. No new characters, no text, no cuts, no white-out flashes. ")
SILENT = "Nobody speaks: every mouth stays closed. "
BLOCKS = {
 # block 1: the opening until Souta wakes. Jaw-dropping: bold, fast, dynamic camera.
 '1': {
  's0-08-phone': ("Fast dramatic push-in from the sleeping boy to the glowing smartphone under his hand; the screen pulses brighter with each incoming "
                  "notification, blue light ripples over the blanket and his face, tiny glowing particles rise from the screen. " + SILENT, 5),
  'intro-a': ("Fast dolly forward past the man's shoulder toward the window; the robotic arm glides across the desk and taps the laptop; outside, the "
              "black smoke coils and streams between the skyscrapers like living serpents; city lights twinkle. " + SILENT, 5),
  'intro-b': ("Handheld tracking shot following behind the two police officers leading the hooded man to the car; red and blue police lights sweep "
              "across the wet street; press cameras on both sides fire quick camera flashes; rain falls hard. " + SILENT, 5),
  'intro-c': ("The couple under the umbrella hurries forward toward the camera; photographers on both sides lunge in, cameras firing quick flashes "
              "that glint on the wet floor and the rain; fast push-in with a slight handheld shake. " + SILENT, 5),
  'p1-00-living': ("Slow but dramatic orbit around the coffee table; the man and the woman stare silently at their glowing phones, never looking at "
                   "each other; thin dark smoke seeps up from the phones and drifts through the dim room; the TV is dark. " + SILENT, 5),
  'p1-00-train': ("Smooth lateral tracking shot along the row of passengers; city lights streak past the train windows; their phone screens glow on "
                  "their still faces; thin dark smoke rises from each phone and gathers under the ceiling; the carriage sways gently. " + SILENT, 5),
  'p1-00-crossing': ("Breathtaking crane shot rising up and back high above the street: the river of umbrellas flows forward, everyone looking at "
                     "their phones; rain streaks through the street lights; dark smoke streams along above the crowd like a current. " + SILENT, 5),
  'p1-00-smoke': ("A wall of black smoke surges straight toward the camera and swallows the whole frame, swirling and billowing, faint blue light "
                  "glowing inside it. ", 5),
  'p1-00-river': ("Sweeping aerial drone flight forward over the town at dusk: plumes of black smoke rise from every house and merge into a vast "
                  "dark river that flows along the canal toward the camera; lights flicker on in the windows; birds scatter. ", 5),
  's0-07-sleep': ("Slow descending crane toward the sleeping boy; his chest rises and falls; the phone glow in his hand fades out; the light through "
                  "the window turns from night blue toward the first pale light of dawn. " + SILENT, 5),
  's0-09-eyes': ("Sudden snap zoom into his face as his eyes fly wide open in shock; a jolt of the camera; dust sparkles in the sunlight. " + SILENT, 5),
  'p1-01-wake': ("Immediately: the boy jerks fully upright on the bed in panic, the blanket flying off, and shouts with his mouth wide open "
                 "(he says a single short word); fast camera whip and shake; dust bursts in the sunbeams. ", 5),
 },
}
if __name__ == '__main__':
    blk = sys.argv[1]; q = json.load(open(Q)); ids = []
    for c, (pr, sec) in BLOCKS[blk].items():
        it = dict(id=f'v1-{c}', model='bytedance:seedance@2.5', image=f'{A}{c}.jpg', prompt=STY + pr, duration=sec, always=False,
                  frameSize=[1920, 1080], resolution='1080p')
        q['items'] = [x for x in q['items'] if x['id'] != it['id']] + [it]; ids.append(it['id'])
    q['redo'] = ids
    open(Q, 'w').write(json.dumps(q, ensure_ascii=False, indent=1) + '\n'); print(len(ids), 'clips queued')
