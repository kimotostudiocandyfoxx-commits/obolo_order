/**
 * Client 2026-12-05 (水星の船, decided: sail-less, painted with the sea, the jacket as a round record): a member's own
 * ship scene for Mercury's song player — one picture per look, painted on Seedream 5.0 Flash (MERCURY_SHIP_MODEL) from
 * two references: a kept ship scene (first: a sail-less ship already sitting in the night sea, its DJ booth empty — a
 * Seedream Pro painting, design/cast/ship-sea) and the member's look (second, their mini character / chibi when made).
 * The whole scene is kept; the member is drawn into it as a small chibi DJing at the booth, lit by the ship's own lights
 * (a figure composited onto a ship looked pasted on: design/cast/ship-userfit). The sky above the ship stays open: the
 * song's jacket floats there as a spinning round record, laid on in the app.
 */
export const MERCURY_SHIP_PROMPT =
  'Edit the FIRST reference picture: keep EXACTLY the same scene - the same ship (design, shape, colours, ornaments, lights), the same night sea, splash, reflections, sky, aurora, moon and horizon, the same camera, position, size and framing - and change nothing else. ' +
  'The ONLY addition: the character of the SECOND reference picture, drawn as a cute deformed chibi mini character (big head, small body, about 2.5 heads tall) in the same anime illustration style as the scene, standing behind the DJ booth on the front deck, both hands on the turntables, happily DJing, lit by the ship’s own lights so it truly belongs in the scene (matching light, colour and shadows). ' +
  'The character keeps EXACTLY the face, hair, hood, ears, sunglasses, outfit and colours of the second reference. ' +
  'SCALE: the character is SMALL - its whole height including hood, hair and ears is at most one tenth of the picture height, like a small figure on this big ship - standing BEHIND the booth so only its upper body shows above it. ' +
  'Nothing is added to the open night sky above the ship (it stays empty sky: a glowing round record will float there later). No other people, no text, no letters, no logos.';

/**
 * Client 2026-12-05 (水星のホーム): a member's home mini — the empty mini of their player ship (FIRST reference) repainted
 * by FLUX.2 klein with their chibi (SECOND reference) DJing at its booth, the chibi big and cute, the boat only a little
 * bigger; on a plain light-grey background (cut afterwards by the background-removal model). The same words as the
 * residents' minis (scripts/planet-home/miniboat-queue.py MEMBER).
 */
export const MERCURY_MINI_PROMPT =
  'Draw THIS character (the SECOND reference picture: keep the face, hood, ears, sunglasses, outfit and colours exactly ' +
  '— the same species and the same face) as a cute chibi DJ standing BEHIND the DJ booth of THIS mini boat (the FIRST ' +
  'reference picture: keep the boat exactly the same shape, motifs, colours and lights), the character FACING THE VIEWER, ' +
  'looking at the camera, BOTH hands on the turntables; the booth in front of the character with its front panel facing ' +
  'the camera (client 2026-12-05: never DJing sideways along the boat). The character big and cute — about half the ' +
  'height of the whole picture — the boat only a little bigger than the character. Sharp clean edges, sharp details. ' +
  'The WHOLE boat centred with a clear margin on every side. Alone on a plain flat light-grey background (#C8C8C8): NO ' +
  'water, NO sea, NO waves, NO sky, NO reflection, NO shadow, NO glow on the background. No text, no letters, no logos.';

/**
 * Client 2026-12-05 (火星のホーム): a member's own UFO — the empty catalog UFO (FIRST reference) repainted by FLUX.2 klein
 * with their chibi (SECOND reference) performing on its stage, the chibi big and cute, the UFO only a little bigger; on a
 * plain light-grey background (cut afterwards by the background-removal model). The same words as the residents' UFOs
 * (scripts/planet-home/mars3-queue.py PERFORM).
 */
export const MARS_UFO_PROMPT =
  'Draw THIS character (the SECOND reference picture: keep the face, hood, ears, sunglasses, outfit and colours exactly ' +
  '— the same species and the same face) as a cute chibi performer STANDING ON THE TOP STAGE of THIS flying stage UFO (the ' +
  'FIRST reference picture: keep the UFO exactly the same shape, materials, colours and lights), facing the viewer, ' +
  'singing with one hand raised. The character big and cute — about half the height of the whole picture — the UFO only a ' +
  'little bigger than the character. Sharp clean edges, sharp details. The WHOLE UFO centred with a clear margin on every ' +
  'side. Alone on a plain flat light-grey background (#C8C8C8): NO sky, NO city, NO shadow, NO glow on the background. No ' +
  'text, no letters, no logos.';
