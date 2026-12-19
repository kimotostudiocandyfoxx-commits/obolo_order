import { loadTitleFont, titleFamily, titleWeight } from '@/components/frame/fonts';
import * as THREE from 'three';
import { canvasTex, toonRamp } from '@/components/meadow/look';
import { rng } from '@/lib/meadow/world';
import { planetTheme } from '@/lib/planet/current';

/**
 * THE SWAP POINT for the Jupiter "winged round frame" (client 2026-12-18: every Jupiter work is a ROUND WOODEN FRAME with small cute wings on
 * both sides; reference: a polished warm wood rim, a cream name plate, soft white feathery wings). The shared art kit
 * (components/frame/*, public/lab/frame/*) replaces this placeholder: keep the same factory signature and Showtime needs no other change.
 * Placeholder: a toon wood ring (painted grain), a thin inner lip, a paper mat, the round picture (a shader that fades with the frame),
 * a cream name plate with the title, and two soft white feather wings hinged at the ring's sides (Showtime flaps them by `wings[i].rotation.y`).
 * Draws: 6 (wings share one material; the plate its own canvas).
 */
export type WingedFrame = {
  group: THREE.Group;
  /** hinge groups, [left, right]: rotate `.rotation.y` to flap (0 = open flat) */
  wings: THREE.Object3D[];
  setImage(tex: THREE.Texture | null): void;
  setTitle(title: string): void;
  setAlpha(a: number): void;
};
/** the frame's outer radius as a multiple of the picture radius (layout: the ring's outer edge is what fills the screen) */
export const FRAME_OUTER = 1.16;


function woodTex() {
  return canvasTex(512, 64, (g) => {
    const gr = g.createLinearGradient(0, 0, 0, 64);
    gr.addColorStop(0, '#d9a066');
    gr.addColorStop(0.5, '#c4864c');
    gr.addColorStop(1, '#a86c3a');
    g.fillStyle = gr;
    g.fillRect(0, 0, 512, 64);
    const r = rng(21);
    for (let i = 0; i < 46; i++) {
      g.strokeStyle = r() < 0.5 ? `rgba(240,196,140,${0.25 + r() * 0.35})` : `rgba(120,70,34,${0.15 + r() * 0.25})`;
      g.lineWidth = 1 + r() * 2.5;
      const y = r() * 64;
      g.beginPath();
      g.moveTo(-10, y);
      for (let x = 0; x <= 520; x += 26) g.lineTo(x, y + Math.sin(x * 0.02 + i) * 3 + (r() - 0.5) * 2);
      g.stroke();
    }
    // a soft polished highlight band
    g.fillStyle = 'rgba(255,236,200,0.22)';
    g.fillRect(0, 10, 512, 7);
  }, true, true);
}

/** a soft white feather wing (the right wing; its root at the left middle): a rounded leading edge sweeping up to the tip, three scalloped
 *  feather tips along the trailing edge, cream shading underneath, a faint warm outline, two feather lines */
function wingTex() {
  return canvasTex(256, 256, (g) => {
    const shape = () => {
      g.beginPath();
      g.moveTo(18, 140);
      g.bezierCurveTo(30, 70, 120, 24, 228, 30); // the leading edge up to the tip
      g.bezierCurveTo(250, 34, 246, 70, 222, 84); // round the tip
      g.quadraticCurveTo(236, 120, 196, 128); // scallop 1
      g.quadraticCurveTo(206, 168, 158, 166); // scallop 2
      g.quadraticCurveTo(160, 206, 112, 196); // scallop 3
      g.quadraticCurveTo(96, 222, 62, 196);
      g.bezierCurveTo(40, 186, 16, 168, 18, 140);
      g.closePath();
    };
    g.save();
    g.translate(0, 6);
    shape();
    g.fillStyle = 'rgba(176,140,104,0.5)';
    g.fill();
    g.restore();
    shape();
    g.fillStyle = '#f1e8de';
    g.fill();
    g.save();
    shape();
    g.clip();
    const gr = g.createLinearGradient(0, 30, 0, 200);
    gr.addColorStop(0, '#ffffff');
    gr.addColorStop(0.6, '#fbf7f1');
    gr.addColorStop(1, '#e9dfd4');
    g.fillStyle = gr;
    g.fillRect(0, 0, 256, 256);
    g.strokeStyle = 'rgba(205,186,166,0.6)';
    g.lineWidth = 3;
    g.lineCap = 'round';
    for (const [x0, y0, cx, cy, x1, y1] of [[40, 150, 110, 120, 196, 120], [52, 168, 100, 150, 156, 160], [60, 182, 86, 176, 110, 190]]) {
      g.beginPath();
      g.moveTo(x0, y0);
      g.quadraticCurveTo(cx, cy, x1, y1);
      g.stroke();
    }
    g.restore();
    shape();
    g.strokeStyle = 'rgba(184,150,116,0.7)';
    g.lineWidth = 3;
    g.stroke();
  });
}

const sharedBy = new WeakMap<object, { wood: THREE.Texture; wing: THREE.Texture }>();

export function createWingedFrame(keep: <T extends { dispose(): void }>(x: T) => T, R: number): WingedFrame {
  let sh = sharedBy.get(keep);
  if (!sh) sharedBy.set(keep, (sh = { wood: keep(woodTex()), wing: keep(wingTex()) }));
  const { wood, wing } = sh;
  wood.repeat.set(5, 1);
  const g = new THREE.Group();
  const woodMat = keep(new THREE.MeshToonMaterial({ gradientMap: toonRamp(), map: wood, transparent: true }));
  const lipMat = keep(new THREE.MeshToonMaterial({ gradientMap: toonRamp(), color: new THREE.Color('#8f5a2e'), transparent: true }));
  const matMat = keep(new THREE.MeshBasicMaterial({ color: new THREE.Color('#fbf2df'), transparent: true }));
  const wingMat = keep(new THREE.MeshBasicMaterial({ map: wing, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, depthWrite: false }));
  const artMat = keep(new THREE.ShaderMaterial({
    transparent: true,
    uniforms: { map: { value: null }, uAlpha: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform sampler2D map; uniform float uAlpha; varying vec2 vUv;
void main(){
  vec3 a = texture2D(map, vUv).rgb;
  float d = length(vUv - 0.5) * 2.0;
  a = mix(a, a * vec3(0.9, 0.86, 0.82), smoothstep(0.84, 1.0, d));
  gl_FragColor = vec4(a, uAlpha);
  #include <colorspace_fragment>
}`,
  }));
  // the plate: a cream rounded label, title drawn on a canvas
  const plateCv = document.createElement('canvas');
  plateCv.width = 512;
  plateCv.height = 128;
  const plateTex = keep(new THREE.CanvasTexture(plateCv));
  plateTex.colorSpace = THREE.SRGBColorSpace;
  const plateMat = keep(new THREE.MeshBasicMaterial({ map: plateTex, transparent: true, alphaTest: 0.05 }));
  const art = new THREE.Mesh(keep(new THREE.CircleGeometry(R, 72)), artMat);
  const mat = new THREE.Mesh(keep(new THREE.RingGeometry(R * 0.98, R * 1.05, 72)), matMat);
  mat.position.z = -0.005;
  const ring = new THREE.Mesh(keep(new THREE.TorusGeometry(R * 1.08, R * 0.08, 10, 72)), woodMat);
  ring.scale.z = 0.8;
  const lip = new THREE.Mesh(keep(new THREE.TorusGeometry(R * 1.0, R * 0.018, 4, 72)), lipMat);
  lip.position.z = 0.02;
  const plate = new THREE.Mesh(keep(new THREE.PlaneGeometry(R * 1.05, R * 0.26)), plateMat);
  plate.position.set(0, -R * 1.02, R * 0.09);
  const wingH = R * 0.54;
  const wingGeo = keep(new THREE.PlaneGeometry(wingH, wingH, 4, 3));
  {
    // the root (texture's left middle, y ~ 140/256 from the top) at the hinge
    wingGeo.translate(wingH / 2 - wingH * 0.07, wingH * (0.5 - 140 / 256), 0);
    const p = wingGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) p.setZ(i, -0.12 * (p.getX(i) / wingH) ** 2);
    wingGeo.computeVertexNormals();
  }
  const wings = [-1, 1].map((s) => {
    const hinge = new THREE.Group();
    const w = new THREE.Mesh(wingGeo, wingMat);
    w.renderOrder = -1;
    hinge.add(w);
    hinge.scale.x = s;
    // on the rim at the upper sides, tilted up a little
    hinge.position.set(s * R * FRAME_OUTER * 0.9, R * 0.36, -0.05);
    hinge.rotation.z = s * 0.26;
    return hinge;
  });
  g.add(...wings, mat, art, ring, lip, plate);
  let title = '';
  // the plate: a cream pill with a thin soft-brown outline and a subtle inner edge (the client's chosen plate); as wide as the text needs (1 line up to 8 characters, else 2 balanced lines)
  const draw = () => {
    const c = plateCv.getContext('2d')!;
    c.clearRect(0, 0, 512, 128);
    const chars = [...title];
    const one = chars.length <= 8;
    const fam = titleFamily(planetTheme()), wt = titleWeight(planetTheme());
    let lines = [title], px = 54;
    if (!one) {
      const h = Math.ceil(chars.length / 2);
      lines = [chars.slice(0, h).join(''), chars.slice(h).join('')];
      px = 40;
    }
    c.font = `${wt} ${px}px ${fam}`;
    let tw = Math.max(...lines.map((l) => c.measureText(l).width));
    if (tw > 400) (px = Math.max(26, (px * 400) / tw)), (c.font = `${wt} ${px}px ${fam}`), (tw = Math.max(...lines.map((l) => c.measureText(l).width)));
    const w = Math.min(504, Math.max(200, tw + px * 1.7)), x0 = 256 - w / 2;
    const hh = one ? 104 : 120, y0 = 64 - hh / 2, rr = one ? hh / 2 : 40;
    c.fillStyle = '#c8a273';
    c.beginPath();
    c.roundRect(x0, y0, w, hh, rr);
    c.fill();
    const g2 = c.createLinearGradient(0, y0, 0, y0 + hh);
    g2.addColorStop(0, '#fffaf0');
    g2.addColorStop(1, '#f6ead0');
    c.fillStyle = g2;
    c.beginPath();
    c.roundRect(x0 + 4, y0 + 4, w - 8, hh - 8, rr - 3);
    c.fill();
    c.strokeStyle = 'rgba(255,255,255,.6)';
    c.lineWidth = 4;
    c.beginPath();
    c.roundRect(x0 + 8, y0 + 8, w - 16, hh - 16, rr - 7);
    c.stroke();
    c.fillStyle = '#4a3220';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    lines.forEach((l, n) => c.fillText(l, 256, 64 + (n - (lines.length - 1) / 2) * px * 1.12 + 2));
    plateTex.needsUpdate = true;
  };
  const loadedFor = new Set<string>();
  return {
    group: g,
    wings,
    setImage(tex) {
      artMat.uniforms.map.value = tex;
    },
    setTitle(t) {
      if (t === title) return;
      title = t;
      draw();
      // the exact characters of the title must be in the title face (all slices) before they are drawn: repaint when they arrive
      if (!loadedFor.has(t)) (loadedFor.add(t), void loadTitleFont(planetTheme(), t).then(() => title === t && draw()));
    },
    setAlpha(a) {
      for (const m of [woodMat, lipMat, matMat, wingMat, plateMat]) m.opacity = a;
      artMat.uniforms.uAlpha.value = a;
      const solid = a >= 0.999;
      woodMat.transparent = lipMat.transparent = !solid;
      woodMat.depthWrite = lipMat.depthWrite = solid;
    },
  };
}
