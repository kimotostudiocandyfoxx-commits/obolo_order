#!/bin/bash
# Re-bake the runtime files of the 8 animals from the raw Tripo models (PROFILE-3D.md section 7b).
#   scripts/profileart/a3d-bake.sh <workdir> [animal...]      env: M3D_TOOLS (sharp, gltf-transform, meshoptimizer)
# step 0 (once): node scripts/profileart/a3d-unpack.mjs <workdir>/raw     (the Tripo GLBs kept in the ledger files)
# per animal: a3d-process (yaw -90, 11k triangles) -> a3d-masks (per-animal clean-up env below) -> a3d-looks -> <workdir>/out/<animal>.*  (then a3d-publish.mjs <workdir>/out <animal...>)
# A3D_SYM=1 (all animals): lens centres measured on the render (a3d-lenses.json, from scripts/profileart/a3d-lenses.mjs), mirror-symmetric sprite frame, seam-safe eligibility (PROFILE-3D.md section 7e).
# The ids are the models that shipped (after the re-rolls). All scripts are deterministic.
set -e
W=${1:?workdir}; shift; ALL="dog cat rabbit sheep wolf deer hamster koala"; A=${@:-$ALL}
declare -A RAW=([dog]=dogtripo [cat]=cattripo2 [rabbit]=rabbittripo2 [sheep]=sheeptripo2 [wolf]=wolftripo2 [deer]=deertripo2 [hamster]=hamstertripo [koala]=koalatripo [fox]=foxtripo)  # fox = story character: not in ALL, bake it by name (a3d-bake.sh <workdir> fox)
declare -A ENVS=(
 [wolf]="A3D_SYM=1 A3D_ISLAND=1 A3D_TAILZ=-0.1 A3D_BOOTY=0.21"
 [cat]="A3D_SYM=1 A3D_CHEEKFIT=1 A3D_ISLAND=1 A3D_MAROON=1 A3D_MAROONL0=0.42 A3D_MAROONL=0.76 A3D_MAROONC=0.045 A3D_MAROONH=38 A3D_MAROONR=1 A3D_MAROONHALO=4 A3D_MAROONWIN=10 A3D_MAROONFUR=1 A3D_MAROONBODY=0.6"
 [rabbit]="A3D_SYM=1 A3D_ISLAND=1 A3D_BALL=0.052 A3D_BALLK=1.15 A3D_MAROON=1 A3D_MAROONL0=0.3 A3D_MAROONL=0.62 A3D_MAROONC=0.05 A3D_MAROONH=65 A3D_MAROONR=1 A3D_MAROONHALO=4 A3D_MAROONWIN=10 A3D_MAROONFUR=1 A3D_MAROONBODY=0.6"
 [sheep]="A3D_SYM=1 A3D_STRIPEL=0.14 A3D_BALL=0.05"
 [hamster]="A3D_SYM=1 A3D_MAROON=1 A3D_MAROONL0=5 A3D_BACKPINK=1 A3D_MAROONFUR=0 A3D_MAROONWIN=8 A3D_MAROONHALO=0 A3D_CUTBOX=0.15,0.3,0.1,0.3,-0.15,0.06"
 [dog]="A3D_SYM=1 A3D_ISLAND=1 A3D_STRIPEL=0.06 A3D_STRIPED=0.06"
 [deer]="A3D_SYM=1 A3D_EARX=0.13"
 [koala]="A3D_SYM=1 A3D_ISLAND=1 A3D_STRIPEL=0.04 A3D_STRIPED=0.05"
 [fox]="A3D_SYM=1 A3D_CHEEKFIX=-0.1175,0.682,0.0007 A3D_MOUTHFIX=0.6757,0.000682 A3D_ISLAND=1 A3D_TAILZ=-0.1 A3D_TAILBLUE=0.045 A3D_MIRRORSIDE=-1 A3D_HEADTOP=1 A3D_STRIPEL=0.06 A3D_STRIPED=0.06 A3D_MAROON=1 A3D_MAROONL0=0.42 A3D_MAROONL=0.76 A3D_MAROONC=0.045 A3D_MAROONH=38 A3D_MAROONR=1 A3D_MAROONHALO=4 A3D_MAROONWIN=10 A3D_MAROONFUR=1 A3D_MAROONBODY=0.6")
# geometry fix before the masks: sheep = the stray third paw in one sleeve mouth (box x0,x1,y0,y1,z0,z1 + shrink), see a3d-fixpaw.mjs
declare -A PAW=()   # (superseded: the stray paw is part of the right sleeve that a3d-mirrorarm replaces; a3d-fixpaw.mjs is kept for reference)
# geometry fix AFTER the masks / looks: sheep = the crumpled right sleeve (+ stray third paw) replaced by the mirror of the left sleeve (box x0,x1,y0,y1,z0,z1 margin), see a3d-mirrorarm.mjs / PROFILE-3D.md section 7d
declare -A MIR=([sheep]="0.0,0.21,0.375,0.60,0.03,0.17 0.03")
# geometry fix LAST (cat): the cherry blossom beside the pearl clasp is removed from the mesh and the openings it covered are patched, see a3d-clasp.mjs / PROFILE-3D.md section 7f
declare -A CLASP=([cat]="1")
# geometry fix after the clasp (cat, dog): the Tripo tails (~700-1000 triangles in 7-11 small UV islands, a paddle on the dog's robe side, a lump + stub on the cat's robe back) are replaced by one smooth tube with a procedural fur / stripe paint, see a3d-tail.mjs / PROFILE-3D.md section 7h. The island ids are the ones of the shipped vertex order (guarded by a triangle count). Then: node scripts/profileart/rig/mkfits.mjs && node scripts/profileart/rig/build.mjs apps/web/public/animal3d cat,dog
declare -A TAIL=([cat]="1" [dog]="1")
# round 2 of the tails (PROFILE-3D.md section 7i): cat = slim root + evenly spaced brush-stroke spots + the torn robe back healed by a mirror graft (a3d-mirrorarm.mjs, run inside a3d-tail.mjs); dog = the ORIGINAL Tripo tail moved from the robe SIDE to the rump (round 3; TAIL_PROC=1 = the round-2 procedural tube),  the side (fur flaps removed, hole closed on the fitted wall) and grown from the rump. The pre-tail glb + masks are kept in <workdir>/pre/ so that a3d-tail.mjs can be re-run without the 4 minute mask bake.
# dog cheek: the white mark (the cheek fur patch of the normal / bold looks is repainted from the albedo around it), after the looks: a3d-dogcheek.mjs
declare -A CHEEK=([dog]="1")
# geometry fix after everything else: clean chunky off-white boot SOLES (a3d-soles.mjs, PROFILE-3D.md section 7g); the value is extra env for that script (empty = defaults). cat / dog / fox are added when their agents are done: SOLE[cat]="" ...
declare -A SOLE=([rabbit]="" [sheep]="" [wolf]="" [deer]="" [hamster]="" [koala]="" [fox]="" [cat]="" [dog]="")
# fox only, LAST (after the sole): seven more procedural tails = EIGHT (a3d-tails8.mjs, PROFILE-3D.md section 7k). OFF by default: the owner rejected 8 tails, ONE tail is final. Enable only for reference: A3D_TAILS8=1 ./a3d-bake.sh (rig/build.mjs binds them to the shared tail bones)
# fox only, LAST (after the sole / tails8): THREE thick fluffy tails = the Tripo tail + 2 copies of it (a3d-tails3.mjs, PROFILE-3D.md section 7l); A3D_FOXTAILS=4 for four, =1 for the single tail. rig/build.mjs copies the donor skin weights.
FOXTAILS=${A3D_FOXTAILS:-3}
declare -A TAILS8=()
[ "${A3D_TAILS8:-0}" = 1 ] && TAILS8=([fox]="1")
# after the bake: node scripts/profileart/a3d-publish.mjs, then re-rig the animals (soles take their skin weights from the boot wall):  RIG_SRC=<dir with the plain published GLBs> node scripts/profileart/rig/build.mjs <out> <animals>
mkdir -p $W/out $W/base
for a in $A; do
  node scripts/profileart/a3d-process.mjs $W/raw/${RAW[$a]}.raw.glb $W/base/$a.glb --yaw -90 > $W/base/$a.process.log
  if [ -n "${PAW[$a]}" ]; then node scripts/profileart/a3d-fixpaw.mjs $W/base/$a.glb $W/base/$a.paw.glb ${PAW[$a]} > $W/base/$a.paw.log && mv $W/base/$a.paw.glb $W/base/$a.glb; fi
  cp $W/base/$a.glb $W/out/$a.glb
  env ${ENVS[$a]} node scripts/profileart/a3d-masks.mjs $a $W/out/$a.glb $W/out > $W/out/$a.masks.log
  env ${ENVS[$a]} node scripts/profileart/a3d-looks.mjs $a $W/out/$a.glb $W/out > $W/out/$a.looks.log
  if [ -n "${CHEEK[$a]}" ]; then node scripts/profileart/a3d-dogcheek.mjs $W/out > $W/out/$a.cheek.log; fi
  # the graft comes LAST: masks / albedo clean-up / looks are baked on the plain model (the mirrored copies would change the atlas statistics), the graft only moves geometry + UV into already baked texels
  if [ -n "${MIR[$a]}" ]; then node scripts/profileart/a3d-mirrorarm.mjs $W/out/$a.glb $W/out/$a.mir.glb ${MIR[$a]} > $W/out/$a.mir.log && mv $W/out/$a.mir.glb $W/out/$a.glb; fi
  if [ -n "${CLASP[$a]}" ]; then node scripts/profileart/a3d-clasp.mjs $W/out/$a.glb $W/out/$a.clasp.glb > $W/out/$a.clasp.log && mv $W/out/$a.clasp.glb $W/out/$a.glb; fi
  if [ -n "${TAIL[$a]}" ]; then mkdir -p $W/pre && cp $W/out/$a.glb $W/out/$a.mask?.png $W/pre/ && node scripts/profileart/a3d-tail.mjs $a $W/out/$a.glb $W/out $W/out/$a.tail.glb $W/out > $W/out/$a.tail.log && mv $W/out/$a.tail.glb $W/out/$a.glb; fi
  if [ "${SOLE[$a]+x}" ]; then env A3D_SOLE_MASKS=$W/out ${SOLE[$a]} node scripts/profileart/a3d-soles.mjs $W/out/$a.glb $W/out/$a.sole.glb $a > $W/out/$a.sole.log && mv $W/out/$a.sole.glb $W/out/$a.glb; fi
  if [ -n "${TAILS8[$a]}" ]; then node scripts/profileart/a3d-tails8.mjs $W/out/$a.glb $W/out $W/out/$a.t8.glb $W/out > $W/out/$a.tails8.log && mv $W/out/$a.t8.glb $W/out/$a.glb; fi
  if [ "$a" = fox ] && [ "$FOXTAILS" != 1 ]; then node scripts/profileart/a3d-tails3.mjs $W/out/$a.glb $W/out/$a.t3.glb $FOXTAILS > $W/out/$a.tails3.log && mv $W/out/$a.t3.glb $W/out/$a.glb; fi
  echo "$a done"
done
