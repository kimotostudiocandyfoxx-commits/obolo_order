// stands in for 'three' in the QA bundle: the same module, but the newest full-size WebGLRenderer reports its last scene / camera (window.__feel) and lets the QA script look from above (window.__feelTop). Nothing in the planets knows about it.
export * from 'three-real';
import * as T from 'three-real';
export class WebGLRenderer extends T.WebGLRenderer {
  constructor(p) {
    super({ ...p, preserveDrawingBuffer: true });
    const render = this.render.bind(this);
    this.render = (scene, camera) => {
      const size = this.getSize(new T.Vector2());
      if (this.getRenderTarget() || size.x < 200 || !scene.isScene || !camera.isPerspectiveCamera) return render(scene, camera);
      const top = window.__feelTop;
      if (!top) { window.__feel = { THREE: T, scene, camera, renderer: this, w: size.x, h: size.y }; return render(scene, camera); }
      const far = scene.fog?.far, near = scene.fog?.near; if (scene.fog) { scene.fog.far = 1e6; scene.fog.near = 9e5; }
      const c = new T.PerspectiveCamera(top.fov ?? 40, size.x / size.y, 1, 4000); c.position.set(0, top.h, top.h * 0.24); c.lookAt(0, 0, 0); c.updateMatrixWorld();
      render(scene, c); if (scene.fog) { scene.fog.far = far; scene.fog.near = near; }
    };
  }
}
