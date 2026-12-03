// Checks what a build ships, run by `npm run build`: the Tales art the page uses is all there (shipped since 3 Dec 2026, Elad), every
// file index.html and the CSS point at exists, and no dev-only page ships.
import fs from 'node:fs'; import path from 'node:path';
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const files = walk('dist').map((f) => f.slice(5)), have = new Set(files);
const need = ['ui/title.jpg', 'ui/head-donnie.png', 'ui/tf-1.jpg', 'ui/tf-2.jpg', 'ui/comic-donnie.webp', 'fonts/OFL-ChakraPetch.txt',
  'audio/action-theme.mp3', 'audio/tuberush-music.mp3', 'audio/tuberush-music2.mp3', 'audio/tuberush-music3.mp3'];
const css = files.filter((f) => f.endsWith('.css')).map((f) => fs.readFileSync('dist/' + f, 'utf8')).join('\n') + fs.readFileSync('dist/index.html', 'utf8');
const refs = [...css.matchAll(/(?:url\(|src="|href=")\/?((?:ui|assets|fonts|models)\/[^)"?#]+)/g)].map((m) => m[1]);
const missing = [...new Set([...need, ...refs])].filter((f) => !have.has(f)), bad = files.filter((f) => /drones\.html$/.test(f));
if (missing.length || bad.length) { console.error('\nVERIFY-DIST FAILED:\n  missing: ' + missing.join(', ') + '\n  must not ship: ' + bad.join(', ')); process.exit(1); }
console.log(`verify-dist ok: ${files.length} files, Tales art + 4 music tracks present, ${new Set(refs).size} page/CSS refs resolve, no viewer page`);
