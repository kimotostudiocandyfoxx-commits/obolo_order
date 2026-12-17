# -*- coding: utf-8 -*-
"""OP(MV)部分の動画化ドラフト。人物は抑え、世界（光・花びら・カメラ）を動かす。"""
from vid_build import *
M=('mikie',)
S=[
('O01','hw2-01-aerial',"Cherry petals drift across the frame; lantern lights flicker softly, mist moves over the valley, the red car sits still.",'pull',()),
('O02','hw2-02-car-n',"Petals fall and swirl past the gate; lantern light glows and shimmers on the wet stone, the red car stays parked.",'push',()),
('O03','hw2-04-tracking-n3-arm',"The woman walks forward with a confident steady stride, her coat hem swaying; petals blow past her.",'track',M),
('O04','hw2-05-hero-walk-n-arm',"The woman walks toward the camera under the gate with a steady stride; petals drift down, lantern light glows.",'static',M),
('O05','hw2-02-gate-n-arm',"The woman walks slowly forward out of the gate; petals swirl around her and the lanterns glow.",'push',M),
('O06','hw-08-neon-crane-arm',"The woman walks through the rainy neon alley, steam drifts, rain falls, neon reflections shimmer on the wet street.",'track',M),
('O07','hw2-07-hokkaido',"Snow blows across the road and sparkles in the headlight-like light rays; the mountains glow at dusk.",'push',()),
('O08','hw-09-neon-low-arm',"Low angle: the woman strides toward the camera, steam rises, neon reflections ripple on the wet pavement.",'static',M),
('O09','hw-13-drive',"The woman drives the open convertible along a coastal road at sunset; her hair and collar flutter in the wind, the sun flares.",'track',M),
('O10','hw-12-necklace-party',"Light glints and sparkles across the jewelled necklace as the fabric moves gently with breathing; golden confetti falls.",'push',()),
('O11','hw2-party-b-k-arm',"The woman walks down the red carpet; camera flashes pop softly in the crowd, confetti drifts down.",'track',M),
('O12','hw2-16-party-in-arm',"The woman walks forward through the dancing party crowd; stage lights sweep and confetti falls.",'static',M),
('O13','hw2-19-monday-a-k2',"The two sit on the red sofa: the man scrolls his phone and glances at the woman; she sits calm and still; glasses sparkle in the lights.",'push',('closed','mikie')),
('O14','hw2-14-leap-k',"The woman leaps forward through the air toward the camera, jacket flowing, petals swirling around her; the red car sits below.",'static',M),
('O15','hw-16-run-k',"The woman runs forward fast, her hair streaming, debris and dust flying up behind her; strong motion blur on the background.",'track',M),
('O16','hw2-26-run3',"The three run forward together with fast determined strides, hair flowing, petals blowing past.",'track',('closed','mikie')),
('O17','hw-19-gym-top-arm',"Top-down view: the dancers move in sync with small steps and the woman walks forward, light rays sweep across the floor.",'static',('closed','mikie')),
('O18','hw2-28-run4-k',"The group runs forward in sync toward the camera, splashes of water and sparkles flying up from the wet street.",'track',('closed','mikie')),
('O19','hw-24-line-arm',"Students strike a dance pose in two rows; the woman walks forward between them; sunbeams stream through the windows.",'static',('closed','mikie')),
('O20','hw-22-park-arm',"Children in yellow hats dance their steps in the playground and the woman strides forward; petals drift on the breeze.",'static',('closed','mikie')),
('O21','hw2-38-lead-arm',"The woman walks forward leading a huge crowd; sunlight flares over the city, petals fall.",'push',('closed','mikie')),
('O22','hw-26-pose-arm',"The students and men strain and brace their stance as the woman walks calmly forward; light rays pulse across the scene.",'static',('closed','mikie')),
('O23','hw-27-gate-arm',"The woman walks slowly away from the camera toward the open school gate; petals drift and sunbeams shine through the gate.",'track',M),
]
its=[]
for uid,img,ev,cam,cast in S:
    its.append(unit(uid,'design/mv-art/out/mikiemv/ac/op-%s.jpg'%img,4,ev,camera=cam,cast=cast,draft=True))
add(*its)
