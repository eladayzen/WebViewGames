// One cheap full-screen pass for the city: speed blur at the screen edges (the world smears, the hero in the middle stays sharp), a soft glow from bright windows and signs,
// a vignette and a warm grade.  Rendered to a half-float target with MSAA, then one quad.  ?post=0 turns it off.
import * as THREE from 'three';

export class Post {
  constructor(renderer) {
    this.r = renderer; this.rt = null; this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.scene = new THREE.Scene();
    this.mat = new THREE.ShaderMaterial({
      uniforms: { tD: { value: null }, uBlur: { value: 0 }, uCenter: { value: new THREE.Vector2(0.5, 0.52) }, uPx: { value: new THREE.Vector2(1, 1) } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `varying vec2 vUv; uniform sampler2D tD; uniform float uBlur; uniform vec2 uCenter; uniform vec2 uPx;
        void main(){
          vec2 d = vUv - uCenter; float r = length(d * vec2(1.0, 0.62));
          float edge = smoothstep(0.16, 0.62, r);                              // nothing in the middle, full at the edges
          vec2 stepv = d * uBlur * edge * 0.022;
          vec3 c = vec3(0.0); float w = 0.0;
          for (int i = 0; i < 9; i++) { float k = float(i); float wk = 1.0 - k * 0.07; c += texture2D(tD, vUv - stepv * k).rgb * wk; w += wk; }
          c /= w;
          // glow: a few wide taps, bright parts only
          vec3 g = vec3(0.0);
          for (int i = 0; i < 8; i++) { float a = float(i) * 0.7854; vec2 o = vec2(cos(a), sin(a)) * uPx * 7.0; vec3 s = texture2D(tD, vUv + o).rgb; g += max(s - 0.82, 0.0); }
          c += g * 0.22; c = clamp(c, 0.0, 1.0);
          c = mix(c, c * c * (3.0 - 2.0 * c), 0.28);                            // a little contrast
          c *= vec3(1.03, 1.0, 0.97);                                           // warm
          c *= 1.0 - 0.36 * smoothstep(0.42, 0.98, r);                          // vignette
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`, depthTest: false, depthWrite: false });
    this.scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat));
  }
  resize(w, h, pr) {
    const W = Math.round(w * pr), H = Math.round(h * pr);
    if (this.rt) this.rt.dispose();
    this.rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4, depthBuffer: true });
    this.mat.uniforms.tD.value = this.rt.texture; this.mat.uniforms.uPx.value.set(1 / W, 1 / H);
  }
  /** blur: 0..1 (how fast he is going) */
  render(scene, camera, blur) {
    const r = this.r; this.mat.uniforms.uBlur.value = blur;
    r.setRenderTarget(this.rt); r.render(scene, camera); r.setRenderTarget(null); r.render(this.scene, this.cam);
  }
}
