"""Persona v7 test set (client 2026-12-13: 'anyone in the world must fit'). 16 SYNTHETIC people: 6 from the earlier rounds
(design/style-ac/personas/people) + 10 new edge cases painted as fictional photos (never real people).
case = the edge-case group they test; cover = a head covering to KEEP (the member's choice), or None."""
PEOPLE = 'design/style-ac/personas/people'
C7 = 'design/style-ac/persona-system/concepts7'

P = {
 # earlier synthetic people
 'p1': dict(g='f', photo=f'{PEOPLE}/p1-teen-girl.jpg', case='long-straight', cover=None,
            desc='a Japanese girl of about 17: a soft round face, full cheeks, straight thick eyebrows, single-lidded slightly narrow eyes, a small low nose bridge, small lips, fair skin, long straight black hair past the shoulders with heavy blunt bangs down to the eyebrows'),
 'p2': dict(g='m', photo=f'{PEOPLE}/p2-teen-boy.jpg', case='short-curly-dark', cover=None,
            desc='a Black teenage boy, about 16, very dark brown skin, short tightly curled black hair'),
 'p3': dict(g='f', photo=f'{PEOPLE}/p3-woman-20s.jpg', case='bob', cover=None,
            desc='a Southeast Asian woman of about 28: a broad rounded face, a wide flat nose with a low bridge, full lips, warm brown eyes, thick dark eyebrows, warm tan-brown skin, a chin-length dark brown bob with a side part'),
 'p5': dict(g='f', photo=f'{PEOPLE}/p5-woman-40s.jpg', case='long-wavy-grey', cover=None,
            desc='a Latina woman of about 45: an oval face with defined cheekbones, olive skin with visible smile lines, dark brown eyes, a straight nose, a mature face, shoulder-length wavy dark hair with grey strands'),
 'p7': dict(g='f', photo=f'{PEOPLE}/p7-woman-70s.jpg', case='elderly-glasses', cover=None,
            desc='a Japanese woman of about 72: short white hair, thin round metal glasses (her own, keep them), gentle wrinkles'),
 'p8': dict(g='m', photo=f'{PEOPLE}/p8-nb-20s.jpg', case='undercut-dyed', cover=None,
            desc='a South Asian person in their 20s, brown skin, a short dark teal undercut, androgynous look'),
 # new edge cases
 'q1': dict(g='f', case='afro-very-dark', cover=None,
            desc='a West African woman of about 25 with very dark brown skin, high cheekbones, a broad nose, full lips, and a large voluminous natural black afro'),
 'q2': dict(g='f', case='very-long-fair-freckles', cover=None,
            desc='a Nordic woman of about 23 with very fair pale skin and many freckles across the nose and cheeks, light blue eyes, and very long straight platinum-blonde hair down to the waist'),
 'q3': dict(g='m', case='dreadlocks-moustache', cover=None,
            desc='a Black Caribbean man of about 32 with dark brown skin, a thin moustache, and long dreadlocks down to the middle of his back'),
 'q4': dict(g='f', case='hijab', cover='hijab',
            desc='a Middle Eastern woman of about 30 with light olive skin, dark brown eyes, thick defined eyebrows and light makeup, wearing a deep green hijab that covers all her hair and neck'),
 'q5': dict(g='m', case='turban-beard', cover='turban',
            desc='a Sikh man of about 40 with warm brown skin, a navy blue dastar (turban), and a full long black beard reaching his chest'),
 'q6': dict(g='m', case='bald-long-beard', cover=None,
            desc='a South Asian man of about 65 with warm brown skin, a completely bald head, deep wrinkles, and a long white beard reaching his chest'),
 'q7': dict(g='f', case='vitiligo-ponytail', cover=None,
            desc='a Latina woman of about 33 with medium brown skin and vitiligo: clear lighter patches around her eyes, mouth and on one cheek (keep them exactly), wavy brown hair pulled back in a high ponytail'),
 'q8': dict(g='m', case='dyed-fringe-teen', cover=None,
            desc='an East Asian boy of about 15 with fair skin and dyed bright pink hair, a long side-swept fringe covering his left eye'),
 'q9': dict(g='m', case='elderly-receding-cap', cover='cap',
            desc='a European man of about 72 with very fair ruddy skin, deep wrinkles, a receding hairline with short white hair at the sides, clean-shaven, wearing a grey wool flat cap'),
 'q10': dict(g='f', case='box-braids-makeup', cover=None,
             desc='a Black woman of about 24 with deep brown skin, bold winged eyeliner and dark lipstick, and long box braids down past her shoulders'),
}
for k, v in P.items():
    v.setdefault('photo', f'{C7}/out/photo/{k}.jpg')
    v.setdefault('face', f'design/style-ac/persona-system/concepts4/refs/{k}-face.jpg' if k.startswith('p') else f'{C7}/refs/{k}-face.jpg')
