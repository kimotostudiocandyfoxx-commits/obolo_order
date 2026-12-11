# Rooftop pilot moving shots: each AC still -> a Kling 4.0 clip starting on that exact frame (design/mv-art/video/ac-<img>.mp4).
# build.py plays ac-<img>.mp4 instead of the still when it exists. Usage: python3 gen_roof_video.py [cut ...]
import json, sys
Q = '/home/user/obolo_order/design/mv-video-queue.json'; A = 'design/mv-art/out/mikiemv/ac/'
import os
MODEL = os.environ.get('MODEL', 'klingai:kling-video@4.0'); PREFIX = os.environ.get('PREFIX', 'ac')   # e.g. MODEL=bytedance:seedance@2.5 PREFIX=sd25 RES=1080p
RES = os.environ.get('RES')
STY = ("Painterly animated feature film: a moving oil/gouache painting; keep the brush strokes, canvas texture and colours of the first frame. Every face, costume "
       "and mechanical part keeps exactly its first-frame design: her right forearm stays a gatling gauntlet, her left forearm stays a chrome J-hook, never human hands; "
       "faces never change. Calm, cinematic motion. No new people, no text, no cuts, no flashes. ")
M = {  # cut: (motion, seconds)
 '13c-glasses-off': ("From the first moment she slowly lifts the round sunglasses up off her face with the chrome hook, eyes still closed, wind lifting her hair; sun flare through the lenses.", 5),
 '13b-eyes-k': ("Slow gentle push-in on her face. A soft breeze lifts strands of her hair, golden light shafts and dust drift behind her, her eyes stay OPEN the whole time with NO blinking and never close, her calm resolute gaze holding on the camera from start to end. Her mouth stays closed.", 5),
 'r01c-profile-sit': ("She keeps looking up at the sky, still; wind moves her hair and skirt, the sunglasses swing gently from her hook; clouds drift slowly; very slow camera drift to the right.", 5),
 'r11-souta-smile': ("The boy's small wry smile grows a little as he looks at her; his hair moves in the breeze; slight rack focus onto him; the gatling gauntlet in the near foreground stays perfectly still, blurred, and keeps exactly its multi-barrel shape (no hook, no new parts appear on it).", 5),
 'r02c-lens': ("The sunglasses sway very slightly on the hook, sunlight glints travel across the chrome and the lenses; her smile deepens a little; shallow focus.", 5),
 'r08-souta-cu': ("Immediately: the boy's eyes widen and he leans back a little in surprise; his hair moves; the tilted camera holds.", 5),
 'r03-hook-b': ("The chrome hook holds the dangling sunglasses out to the boy, the glasses sway; he looks at them warily and slowly raises his hand toward them; her hair moves in the wind in the foreground.", 5),
 '13-glasses-crop-g': ("Immediately: his fingers lift the sunglasses off the tip of the hook and draw them away; the sun star flares through the lenses; dust drifts.", 5),
 '14-city-fog': ("The black mist slowly flows and coils through the streets like a living river, tendrils curling around the houses; slight handheld drift as if looking through the sunglasses.", 5),
 '15-souta-shock': ("He recoils with a gasp, raising his hands; black mist swirls across the sky behind him and in the reflection of his lenses; slight camera shake.", 5),
 'r04b-ots-mist': ("She stands still at the fence seen from behind; wind blows her hair, blazer and skirt; beyond, the black mist river slowly flows through the town; light shafts shift; slow push-in toward her back.", 10),
 'r05-backwide': ("Very slow crane forward over the rooftop toward the two small figures at the fence; the black mist river slowly flows through the town; big clouds drift; the figures stay nearly still, only hair and clothes moving.", 5),
 '03-souta-up': ("He finishes lowering the sunglasses from his eyes and looks toward her, searching; breeze in his hair; light returns warmly on his face.", 5),
 'r07b-two': ("The boy, holding the sunglasses, looks at her and his expression softens, moved; she stays still facing him, seen from behind, hair and skirt moving in the wind; slow arc of the camera to the right; golden light shafts.", 10),
 'r06b-glasses-back': ("Immediately: his hand hangs the sunglasses on the hook tip and lets go; the sunglasses swing and catch the sun.", 5),
 'r06c-glasses-on': ("The sunglasses already sit on her face; she lowers the chrome hook slowly to her side, a cool confident smile; wind moves her hair and skirt; the sun flare pulses softly behind her; camera holds, slightly low.", 5),
 '16-envelope-g': ("She keeps the silver envelope pressed to his chest with the hook; he takes it in both hands, looking down at it in surprise; the silver catches the sun.", 5),
 '17-leave': ("She walks away from the camera toward the stair hut door with steady steps, her long shadow following; the boy's shoulder and the envelope stay in the blurred foreground; light shafts.", 5),
 '18-souta-envelope-c': ("He looks down at the silver envelope in his hands; wind ruffles his hair and tie; a quiet resolve grows on his face; clouds drift; slow push-in.", 5),
}
cuts = sys.argv[1:] or list(M)
q = json.load(open(Q)); ids = []
for c in cuts:
    pr, sec = M[c]
    size = dict(resolution=RES) if RES else dict(width=1280, height=720)
    it = dict(id=f'{PREFIX}-p1-05-{c}', model=MODEL, image=f'{A}p1-05-{c}.jpg', prompt=STY + pr, duration=sec, always=False,
              frameSize=[1920, 1080] if RES == '1080p' else [1280, 720], **size)
    q['items'] = [x for x in q['items'] if x['id'] != it['id']] + [it]; ids.append(it['id'])
q['redo'] = ids
open(Q, 'w').write(json.dumps(q, ensure_ascii=False, indent=1) + '\n'); print(len(ids), 'clips queued')
