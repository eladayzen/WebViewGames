// LOSSLESS GLB PASS (3 Dec): drop vertex attributes the game never reads, then index the mesh by merging BYTE-IDENTICAL vertices
// (no tolerance), and verify every triangle corner of every kept attribute against the original before writing. Refuses on any
// difference. See ADAPTIVE_QUALITY.md at the repo root.
//
// The glTF Transform packages are NOT project dependencies (this runs once, by hand). Install them in a scratch folder:
//   mkdir /tmp/gt && cd /tmp/gt && npm i @gltf-transform/core@4 @gltf-transform/functions@4 @gltf-transform/extensions@4
//   NODE_PATH=/tmp/gt/node_modules node --preserve-symlinks tools/optimize-glb.mjs in.glb out.glb
// (or copy this file into that folder and run it there.) Check that DROP below really is unused by YOUR game's materials first.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { weld, prune, dedup } from '@gltf-transform/functions';
import fs from 'node:fs';

const DROP = ['TEXCOORD_1', 'TEXCOORD_2', 'COLOR_0'];
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);

// Every corner of every triangle, as raw element arrays per kept attribute.
function corners(doc, keep) {
  const out = [];
  for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) {
    const idx = p.getIndices();
    const n = idx ? idx.getCount() : p.getAttribute('POSITION').getCount();
    for (let c = 0; c < n; c++) {
      const v = idx ? idx.getScalar(c) : c;
      const row = [];
      for (const s of keep) { const a = p.getAttribute(s); if (a) row.push(s + ':' + a.getElement(v, []).join(',')); }
      out.push(row.join('|'));
    }
  }
  return out;
}

for (const [src, dst] of [[process.argv[2], process.argv[3]]]) {
  const before = await io.read(src);
  const keepSem = before.getRoot().listMeshes().flatMap((m) => m.listPrimitives().flatMap((p) => p.listSemantics())).filter((s) => !DROP.includes(s));
  const keep = [...new Set(keepSem)];
  const ref = corners(before, keep);

  const doc = await io.read(src);
  for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) for (const s of DROP) { const a = p.getAttribute(s); if (a) { p.setAttribute(s, null); } }
  await doc.transform(dedup(), weld(), prune({ keepAttributes: true, keepLeaves: true, keepExtras: true }));
  const got = corners(doc, keep);

  if (got.length !== ref.length) throw new Error(`${src}: corner count ${got.length} != ${ref.length}`);
  for (let i = 0; i < ref.length; i++) if (got[i] !== ref[i]) throw new Error(`${src}: corner ${i} differs`);
  // nothing else may change: skins, animations, node names
  const sig = (d) => JSON.stringify({ n: d.getRoot().listNodes().map((x) => x.getName()), a: d.getRoot().listAnimations().map((x) => [x.getName(), x.listChannels().length]), s: d.getRoot().listSkins().map((x) => x.listJoints().length) });
  if (sig(before) !== sig(doc)) throw new Error(`${src}: scene graph changed`);

  await io.write(dst, doc);
  const vb = before.getRoot().listMeshes()[0].listPrimitives()[0].getAttribute('POSITION').getCount();
  const va = doc.getRoot().listMeshes()[0].listPrimitives()[0].getAttribute('POSITION').getCount();
  console.log(`${src.split('/').pop()}: ${Math.round(fs.statSync(src).size / 1024)}k -> ${Math.round(fs.statSync(dst).size / 1024)}k, vertices ${vb} -> ${va}, ${ref.length} corners identical`);
}
