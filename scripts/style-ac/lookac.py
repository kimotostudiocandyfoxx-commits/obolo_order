"""The AC look (client OK 2026-12-12, design/style-ac/LOOK_AC.md): the approved style frames and the exact prompts.
Every AC queue builder takes its refs and prompt text from here."""

REFS = ['design/style-ac/levelup/ref/loc-city.jpg', 'design/style-ac/levelup/ref/loc-classroom.jpg']
MODEL = 'openai:gpt-image@2.5-sunburst'

# ① scenes: backgrounds, home stages, story plates and stills, chat plates
SCENE = ("Painterly animated feature film look (like a moving oil/gouache painting: clearly visible brush strokes and canvas "
         "texture, simplified bold shapes, minimal line art, rich warm-cool painterly colour) COMBINED WITH blockbuster "
         "cinematography: wide-angle lens with strong perspective, dramatic camera angle, intense golden backlight with volumetric "
         "light shafts and floating dust, deep shadows with warm bounce light, atmospheric depth, painted lens flare, foreground "
         "elements framing the shot, the composition of a movie poster. Camera never lower than her knees and never looks up her "
         "skirt; tasteful, dignified framing.")
# ② characters, props, model sheets, icons
CALM = ("Painterly animated feature film look, exactly like the style reference frames: a moving oil/gouache painting with "
        "clearly visible brush strokes and canvas texture, simplified bold shapes, minimal line art, rich warm-cool painterly "
        "colour, warm golden key light with soft bounce. Clearly an illustration, never a photograph.")
END = 'No text, no labels, no letters, no numbers, no logos.'

# one restyle pass of an existing picture (the first ref): keep everything, change only the painting
REPAINT = ("The FIRST reference image is the picture to repaint: keep its composition, layout, every object and its position, "
           "the camera angle and the proportions exactly, and keep its colour scheme; repaint it completely in the look of the "
           "OTHER reference frames. Take only the painting style from them — no city, no classroom, no streets, no school "
           "furniture, no buildings or objects from them. ")
