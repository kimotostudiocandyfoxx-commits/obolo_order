// Chat 3D spike: ONE WebGL context for every chat avatar (iOS Safari allows only a handful of live contexts and loses the oldest silently; one detached canvas never competes with the rest of the app's contexts more than once).
//  - snapshot(avatar, preset, px) renders into a viewport of the shared canvas and copies it into a 2D canvas / ImageBitmap (message lists, chat lists, call ring thumbnails: rendered once, cached)
//  - renderTiles(tiles) draws SEVERAL live avatars into one visible canvas with scissor viewports (a call room: 1 context, 1 canvas, N draws)
//  - context loss: three.js re-creates GL state on restore; the renderer reports lost / restored and the owner re-renders what is on screen (cached bitmaps are unaffected)
import * as THREE from 'three';
import type { Avatar } from './avatar';

export type Preset = { y: number; span: number; fov: number };
/** camera presets: look-at height and the vertical extent (model units, 1 = full figure) kept in frame; the chibi's head centre is at y = 0.77 */
export const PRESETS: Record<'full' | 'bust' | 'head', Preset> = { full: { y: 0.5, span: 1.08, fov: 18 }, bust: { y: 0.7, span: 0.62, fov: 16 }, head: { y: 0.775, span: 0.36, fov: 14 } };
export type Tile = { avatar: Avatar; x: number; y: number; w: number; h: number; preset: keyof typeof PRESETS; bg?: string };
export type RenderInfo = { draws: number; triangles: number; textures: number; geometries: number; programs: number; /** rough GPU texture memory in MB: albedo/masks with mips + mouth atlas; counted from the textures three.js holds */ gpuMB: number };

export class SharedRenderer {
  readonly canvas: HTMLCanvasElement; readonly renderer: THREE.WebGLRenderer; readonly scene = new THREE.Scene(); readonly cam = new THREE.PerspectiveCamera(16, 1, 0.1, 30);
  lost = false; lostCount = 0; restoredCount = 0; onRestore: (() => void) | null = null;
  private maxW: number; private maxH: number;
  constructor(maxW = 512, maxH = 512, o: { canvas?: HTMLCanvasElement; antialias?: boolean } = {}) {
    this.maxW = maxW; this.maxH = maxH; this.canvas = o.canvas ?? document.createElement('canvas');
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: o.antialias ?? true, alpha: true, premultipliedAlpha: true, powerPreference: 'low-power', preserveDrawingBuffer: false });
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace; this.renderer.setPixelRatio(1); this.renderer.setSize(maxW, maxH, false); this.renderer.setClearColor(0x000000, 0); this.renderer.autoClear = false; this.renderer.info.autoReset = false;
    this.canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; this.lostCount++; });
    this.canvas.addEventListener('webglcontextrestored', () => { this.lost = false; this.restoredCount++; this.onRestore?.(); });
  }
  resize(w: number, h: number) { this.maxW = w; this.maxH = h; this.renderer.setSize(w, h, false); }
  private frame(a: Avatar, p: Preset, aspect: number) {
    const c = this.cam; c.fov = p.fov; c.aspect = aspect; c.updateProjectionMatrix();
    // `span` is kept in frame along the SHORTER side of the tile (a portrait phone tile is narrower than tall, so the width decides)
    const d = (p.span / Math.min(1, aspect)) / 2 / Math.tan((p.fov * Math.PI) / 360); const cx = p === PRESETS.full || !a.cal ? 0 : a.cal.centre[0]; // centre the FACE (the models' faces sit up to 0.05 off the bounding-box centre)
    c.position.set(cx, p.y, d); c.lookAt(cx, p.y, 0); c.updateMatrixWorld();
  }
  private drawOne(a: Avatar, x: number, y: number, w: number, h: number, preset: keyof typeof PRESETS, bg?: string) {
    const r = this.renderer; r.setViewport(x, y, w, h); r.setScissor(x, y, w, h); r.setScissorTest(true);
    if (bg) { r.setClearColor(new THREE.Color(bg), 1); r.clear(true, true, false); r.setClearColor(0x000000, 0); } else r.clear(true, true, false);
    this.frame(a, PRESETS[preset], w / h); this.scene.add(a.root); r.render(this.scene, this.cam); this.scene.remove(a.root);
  }
  /** renders one avatar at px x px (square) into the bottom-left of the shared canvas and returns a copy as a 2D canvas */
  snapshot(a: Avatar, preset: keyof typeof PRESETS, px: number, bg?: string): HTMLCanvasElement {
    const w = Math.min(px, this.maxW), h = Math.min(px, this.maxH); this.renderer.info.reset(); this.drawOne(a, 0, 0, w, h, preset, bg);
    const out = document.createElement('canvas'); out.width = w; out.height = h; out.getContext('2d')!.drawImage(this.canvas, 0, this.canvas.height - h, w, h, 0, 0, w, h); return out;
  }
  /** one-time per avatar / colour: renders the closed mouth small and reads the skin colour just below the ω, so the shader can erase the baked ω with exactly the surrounding tone (the human recolour and the animals' shading make a computed flat colour visibly off).
   *  Costs one readPixels (a GPU sync): do it at avatar creation, not per frame. */
  measureFill(a: Avatar): [number, number, number] | null {
    const cal = a.cal; if (!cal) return null; const px = 192, r = this.renderer; a.freeze('closed'); a.setFill([1, 1, 1]); this.drawOne(a, 0, 0, px, px, 'head');
    const gl = r.getContext(); const acc = [0, 0, 0]; let n = 0; const pt = new THREE.Vector3(), buf = new Uint8Array(4);
    for (const [dx, dy] of [[0, -2.2], [-0.5, -2.2], [0.5, -2.2], [0, -2.8], [-0.4, -3.2], [0.4, -3.2]]) {
      pt.set(cal.centre[0] + dx * cal.hw, cal.centre[1] + dy * cal.hh, cal.centre[2]); const nd = a.toWorld(pt).project(this.cam);
      const x = Math.round((nd.x * 0.5 + 0.5) * px), y = Math.round((nd.y * 0.5 + 0.5) * px); gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, buf); acc[0] += buf[0]; acc[1] += buf[1]; acc[2] += buf[2]; n++;
    }
    const c: [number, number, number] = [acc[0] / n / 255, acc[1] / n / 255, acc[2] / n / 255]; a.setFill(c); return c;
  }
  /** draws all tiles into the shared canvas (tile coordinates: top-left origin, canvas pixels) */
  renderTiles(tiles: Tile[]) { this.renderer.info.reset(); for (const t of tiles) this.drawOne(t.avatar, t.x, this.canvas.height - t.y - t.h, t.w, t.h, t.preset, t.bg); }
  info(): RenderInfo {
    const i = this.renderer.info; const tex = i.memory.textures;
    // textures held: per profile species albedo 1024 + 3 masks 512 (RGBA8, mips +33 %) + the mouth atlas 1080 x 240; counted as measured by the owner of the scene (see Chat3dLab), this is the generic estimate per texture object
    return { draws: i.render.calls, triangles: i.render.triangles, textures: tex, geometries: i.memory.geometries, programs: i.programs?.length ?? 0, gpuMB: 0 };
  }
  /** test hook: loses and restores the GL context through WEBGL_lose_context */
  loseContextFor(ms: number) { const ext = this.renderer.getContext().getExtension('WEBGL_lose_context'); if (!ext) return false; ext.loseContext(); setTimeout(() => ext.restoreContext(), ms); return true; }
  dispose() { this.renderer.dispose(); }
}
/** GPU memory estimate for the textures a species set holds (bytes): albedo 1024^2, three masks 512^2, mouth atlas 1080 x 240, RGBA8, mipmaps x 4/3 (no mips on the atlas) */
export const gpuBytesPerSpecies = (kind: 'animal' | 'human') => Math.round((1024 * 1024 * 4 + 3 * 512 * 512 * 4) * (4 / 3) + (kind === 'human' ? 2 * 512 * 512 * 4 * (4 / 3) : 0));
export const MOUTH_ATLAS_BYTES = 1080 * 240 * 4;
