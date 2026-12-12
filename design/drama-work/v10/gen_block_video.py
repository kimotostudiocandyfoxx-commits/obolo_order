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

GEAR = ("Mikie keeps her gear exactly: right forearm a gatling gauntlet, left forearm a chrome J-hook, never human hands, right lower leg a silver "
        "spiral drill, left leg a navy sock and white sneaker; round black sunglasses stay on; her mouth stays closed the whole time. ")
TALK = lambda who: f"Only {who} talks: {who}'s mouth moves naturally with short speech; every other mouth stays closed. "
BLOCKS['2'] = {  # late for school -> classroom -> the transfer student arrives (until the OP)
 's1-d02-gate': ("Fast tracking shot from behind: the boy sprints through the school gate, his bag swinging, cherry petals whirling in his wake, "
                 "the camera racing after him. " + SILENT, 5),
 's1-d03-shoes': ("In a hurry he yanks his indoor shoes out of the shoe locker and drops his outdoor shoes in, quick hands, slight handheld shake. " + SILENT, 5),
 's1-d04-feet': ("Low fast tracking shot chasing his running feet down the glossy corridor, sunlight flashing on the floor, reflections streaking. " + SILENT, 5),
 's1-d05-doorhand': ("His hand slams the classroom sliding door open to the right in one quick move; dust sparkles in the light. " + SILENT, 5),
 's1-d06-peek': ("He leans in through the door gap, catching his breath, his eyes darting around the room to check for the teacher. " + SILENT, 5),
 's1-d08-sit': ("He drops into his seat and slumps back with relief, exhaling; classmates around glance at him. " + TALK('the boy in the centre'), 5),
 's1-d09-girl-k': ("The ponytail girl leans over and points at him with a teasing grin; he turns toward her, annoyed. " + TALK('the ponytail girl'), 5),
 's1-d13-yui-pov-c': ("Over his shoulder: she rests her cheek on her hand and keeps smirking at him; soft breeze in her hair; slow push-in. " + SILENT, 5),
 's1-d11-teacher-in': ("The teacher slides the front door open and walks briskly toward the lectern; the students straighten up in their seats. " + TALK('the teacher'), 5),
 's1-d12-teacher': ("The teacher leans on the lectern and talks seriously to the class; slow push-in toward him. " + TALK('the teacher'), 5),
 's1-d17-teacher-turn': ("The teacher turns his head toward the class and announces something with a sly grin. " + TALK('the teacher'), 5),
 's1-d20-faces': ("The students turn to each other in excitement, whispering and murmuring; the girl in front looks around wide-eyed; quick camera drift. ", 5),
 's1-d15-dream': ("Chin on his hand, the boy gazes up dreamily with a hopeful little smile, talking to himself. " + TALK('the boy'), 5),
 's1-d16-meh': ("The ponytail girl rolls her eyes and says something dismissive, unimpressed. " + TALK('the ponytail girl'), 5),
 's1-d12b-teacher-call': ("The teacher turns toward the door and waves the newcomer in. " + TALK('the teacher'), 5),
 'p1-01-door-i': ("The door at the back slides open and a backlit silhouette steps into the classroom; heads turn toward the door one after another; "
                  "light floods in. " + SILENT, 5),
 's1-d19-drill': ("Heavy impact: the silver spiral drill leg slams down onto the wooden floor, the boards crack, splinters and dust burst up into "
                  "the sunbeams, the camera shakes with the impact. " + SILENT, 5),
 's1-d21-doorway': ("She stands in the doorway, then takes one slow, confident step forward; her hair stirs, the metal of her gear gleams; slow low "
                    "push-in. " + GEAR, 5),
 's1-d23-walk': ("She walks across the front of the classroom toward the teacher with steady steps, the drill clunking; the students' heads "
                 "follow her; the teacher stares. " + GEAR, 5),
 's1-d24-calm2': ("The teacher, keeping calm, gestures toward the newcomer. " + TALK('the teacher'), 5),
 's1-d25-glasses-b': ("Extreme close-up of the round sunglasses: the reflected classroom shifts slightly as she turns her head a little; very slow "
                      "push-in; her mouth is not in frame and nothing else moves. ", 5),
 's1-d22c-backs': ("Slow push-in between the rows of students seen from behind; at the front she stands still beside the teacher, the light "
                   "glinting on her gear; the students sit frozen. " + SILENT + GEAR, 5),
}
if __name__ == '__main__':
    blk = sys.argv[1]; q = json.load(open(Q)); ids = []
    for c, (pr, sec) in BLOCKS[blk].items():
        it = dict(id=f'v1-{c}', model='bytedance:seedance@2.5', image=f'{A}{c}.jpg', prompt=STY + pr, duration=sec, always=False,
                  frameSize=[1920, 1080], resolution='1080p')
        q['items'] = [x for x in q['items'] if x['id'] != it['id']] + [it]; ids.append(it['id'])
    q['redo'] = ids
    open(Q, 'w').write(json.dumps(q, ensure_ascii=False, indent=1) + '\n'); print(len(ids), 'clips queued')
