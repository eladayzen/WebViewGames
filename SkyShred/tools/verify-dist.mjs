// Fails the build if anything licensed or unexpected would ship: no ui/ folder, no raster images at all (the game has none), no drones viewer, no licensed names.
import fs from 'node:fs'; import path from 'node:path';
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)).concat(path.join(d, e.name) + '/') : [path.join(d, e.name)]));
const files = walk('dist'), bad = files.filter((f) => /(^|\/)(ui|env)\/?$/.test(f) || /\.(png|jpe?g|webp|gif)$/i.test(f) || /drones\.html$/.test(f) || /head-donnie|title\.jpg|tf-\d/.test(f));
if (bad.length) { console.error('\nVERIFY-DIST FAILED: these must not ship:\n  ' + bad.join('\n  ')); process.exit(1); }
console.log(`verify-dist ok: ${files.filter((f) => !f.endsWith('/')).length} files, no ui/ folder, no raster images, no viewer page`);
