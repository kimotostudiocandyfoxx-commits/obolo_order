# -*- coding: utf-8 -*-
"""教室の未生成カットのドラフト（C01-C21）。M-R541。"""
from vid_build import *
M=('mikie',); C=('closed',)
CM=('closed','mikie')
LIFE="Dust motes float in the sunbeams and the curtains and leaves outside the window sway softly. "
S=[
('C01','s1-d08-sit',"The boy lets out a relieved breath and his shoulders drop; he glances sideways, while classmates behind him shift in their seats. "+LIFE,'push',C,None),
('C02','s1-d11-teacher-in',"The teacher steps in through the far door and walks to the lectern while students settle and turn to look; "+LIFE,'static',C,None),
('C03','s1-d12-teacher',"The teacher at the lectern opens a folder and speaks to the class; students in front shift and tilt their heads. "+LIFE,'push',C,'The teacher'),
('C04','s1-d17-teacher-turn',"The teacher raises his eyes, smiles slightly, and gestures with one hand as he announces something; students' hair and shoulders move slightly. ",'static',C,'The teacher'),
('C05','s1-d20-faces',"The students whisper and turn to each other; heads tilt and shoulders move in small waves across the rows. "+LIFE,'push',C,None),
('C06','s1-d12b-teacher-call',"The teacher extends his arm toward the door and nods; students look toward the door. "+LIFE,'static',C,'The teacher'),
('C07','s1-d22c-backs',"The woman stands beside the teacher at the front while the whole class watches her; students shift slightly and a few lean to see. "+LIFE,'push',CM,None),
('C08','s1-d24-calm2',"The teacher gestures toward the doorway with an open hand while speaking calmly; chalk dust drifts in the light. ",'static',C,'The teacher'),
('C09','s1-d21-doorway',"The woman stands in the doorway; light flares around her and students at the edge of frame turn their heads slowly. ",'push',M,None),
('C10','s1-d23-walk',"The woman walks forward down the classroom's aisle with a calm steady stride toward the teacher; students' heads turn slowly following her. ",'track',CM,None),
('C11','p1-01-door-i',"The classroom door slides open and a bright silhouette steps in from the glowing doorway; students at the front turn. "+LIFE,'static',C,None),
('C12','s1-d13-yui-pov-c',"The girl looks at the camera and shifts her chin on her hand with a soft teasing look; her ponytail and hair sway in the breeze from the window. ",'static',C,None),
('C13','p1-03-teacher',"The teacher at the front speaks and points with his pen toward the class; students shift in their seats. "+LIFE,'static',C,'The teacher'),
('C14','p1-03-gap-g3',"The woman sits at her desk beside the boy; her gatling arm rests on the desk; the boy glances at her, then back to the front. "+LIFE,'push',CM,None),
('C15','p1-03-sm-bust',"The boy and the woman sit side by side; the boy turns his head to look at her, then back; sunbeams drift. ",'push',CM,None),
('C16','p1-03-teacher-scold',"The teacher points toward the back of the room with a stern look; students look around. "+LIFE,'static',C,'The teacher'),
('C17','p1-03-souta-startled',"The boy flinches slightly in surprise and half-raises a hand, then lowers it; the woman beside him stays calm; "+LIFE,'static',CM,None),
('C18','p1-04-yui-stop',"The girl pauses with her chopsticks mid-air and glances toward the others; the woman beside her keeps eating calmly; steam rises from the lunch boxes. ",'static',CM,None),
('C19','p1-04-whisper',"Two girls whisper behind their hands and glance sideways; a boy beside them leans in; "+LIFE,'static',C,None),
('C20','p1-04-haze-side-c',"The boy looks down at his glowing phone; faint purple haze drifts above him; the woman beside him sits calmly. ",'static',CM,None),
('C21','s1-d16-meh',"The girl rests her chin on her hand with a bored look and then sighs; the boy in the foreground shifts slightly. "+LIFE,'static',C,None),
]
add(*[unit(u,i,4,e,camera=c,cast=ca,speaker=sp,draft=True) for u,i,e,c,ca,sp in S])
