// Drone viewer (dev only, not part of the game build): http://127.0.0.1:8141/drones.html
import * as THREE from 'three';
import { makeDrone } from './combat.js';

const renderer = new THREE.WebGLRenderer({ antialias: true }); renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); document.body.prepend(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x8d86d6); scene.fog = new THREE.Fog(0xe9c3d8, 60, 260);
const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 600);
scene.add(new THREE.HemisphereLight(0xfff0e8, 0x8a6a7a, 1.05)); const sun = new THREE.DirectionalLight(0xffe0c0, 1.1); sun.position.set(-30, 50, 20); scene.add(sun);
// a sky gradient dome so it reads like the game
const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 24, 12), new THREE.ShaderMaterial({ side: THREE.BackSide, fog: false, uniforms: {}, vertexShader: 'varying float y; void main(){ y = normalize(position).y; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying float y; void main(){ vec3 lo = vec3(.98,.80,.72), mid = vec3(.93,.70,.84), hi = vec3(.42,.44,.85); vec3 c = y < .1 ? mix(lo, mid, smoothstep(-.3,.1,y)) : mix(mid, hi, smoothstep(.1,.7,y)); gl_FragColor = vec4(c,1.); }' })); scene.add(sky);

// the drones: a hero in the middle and four more around it, as the game sees them (flying away from the camera, +z is their nose, so the viewer looks along -z... rotated by PI like in game)
const drones = [];
const place = [[0, 0, 0, 0, 1.6], [-9, 1.5, -8, 0.35, 1], [9, -1, -10, -0.4, 1], [-16, 3.5, -22, 0.15, 1], [15, 3, -26, -0.2, 1]];
for (const [x, y, z, yaw, sc] of place) { const d = makeDrone(); d.scale.multiplyScalar(sc * 0.7); d.position.set(x, y, z); d.rotation.set(0, Math.PI + yaw, 0); d.userData.base = { x, y, z, yaw, ph: Math.random() * 6.28 }; scene.add(d); drones.push(d); }
const hero = drones[0];

// orbit camera around the hero
const st = { az: 0, el: 0.22, dist: 11, spin: true }, tgt = new THREE.Vector3(0, 0.3, 0);
const views = { behind: [0, 0.22], side: [Math.PI / 2, 0.05], front: [Math.PI, 0.15], top: [0, 1.4] };
const setView = (k) => { [st.az, st.el] = views[k]; st.spin = false; for (const b of document.querySelectorAll('#bar [data-v]')) b.classList.toggle('on', b.dataset.v === k); document.getElementById('spin').textContent = 'SPIN: OFF'; };
for (const b of document.querySelectorAll('#bar [data-v]')) b.addEventListener('click', () => setView(b.dataset.v));
const toggleSpin = () => { st.spin = !st.spin; document.getElementById('spin').textContent = 'SPIN: ' + (st.spin ? 'ON' : 'OFF'); };
let flash = 0, tele = 0;
const doFlash = () => { flash = 1; }, doTele = () => { tele = 0.55; };
document.getElementById('spin').addEventListener('click', toggleSpin); document.getElementById('flash').addEventListener('click', doFlash); document.getElementById('tele').addEventListener('click', doTele);
addEventListener('keydown', (e) => { const k = e.key.toLowerCase(); if (k === 'b') setView('behind'); if (k === 's') setView('side'); if (k === 'f') setView('front'); if (k === 't') setView('top'); if (k === ' ') toggleSpin(); if (k === 'h') doFlash(); if (k === 'g') doTele(); });
let drag = null; renderer.domElement.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY }; st.spin = false; }); addEventListener('pointerup', () => { drag = null; });
addEventListener('pointermove', (e) => { if (!drag) return; st.az -= (e.clientX - drag.x) * 0.008; st.el = Math.max(-0.2, Math.min(1.5, st.el + (e.clientY - drag.y) * 0.006)); drag = { x: e.clientX, y: e.clientY }; });
addEventListener('wheel', (e) => { st.dist = Math.max(4, Math.min(40, st.dist * (1 + Math.sign(e.deltaY) * 0.08))); });

const resize = () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }; addEventListener('resize', resize); resize();
let last = performance.now(), t = 0;
(function frame(now) {
  requestAnimationFrame(frame); const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt;
  if (st.spin) st.az += dt * 0.5;
  for (const d of drones) {
    const u = d.userData, b = u.base; for (const r of u.rotors) r.rotation.y += dt * 40;
    d.position.y = b.y + Math.sin(t * 1.3 + b.ph) * 0.35; d.rotation.z = Math.sin(t * 0.9 + b.ph) * 0.12; d.rotation.y = Math.PI + b.yaw + Math.sin(t * 0.6 + b.ph) * 0.12;
  }
  flash = Math.max(0, flash - dt * 2.2); tele = Math.max(0, tele - dt);
  const f = Math.max(flash, tele > 0 ? 0.7 : 0);
  for (const d of drones) d.userData.body.material.emissive.setRGB(0.08 + f * 0.9, 0.09 + f * 0.7, 0.16 + f * 0.4);
  const cx = tgt.x + Math.sin(st.az) * Math.cos(st.el) * st.dist, cy = tgt.y + Math.sin(st.el) * st.dist, cz = tgt.z + Math.cos(st.az) * Math.cos(st.el) * st.dist;
  // "behind" (az 0) is the camera on +z looking at the hero's tail... the drones' nose points -z in the world, so the game view is from +z
  camera.position.set(cx, cy, cz); camera.lookAt(tgt); renderer.render(scene, camera);
})(performance.now());
