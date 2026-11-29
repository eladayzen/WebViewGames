// Every sprite, imported so Vite fingerprints it into dist/assets (assetsInlineLimit 0
// keeps them real .webp files). Decoded once at boot; the renderer waits on imagesReady().
const urls = import.meta.glob('../assets/*.webp', { eager: true, query: '?url', import: 'default' });

export const IMG = { donnie_run: [] };
const all = [];
for (const [path, url] of Object.entries(urls)) {
  const name = path.split('/').pop().replace('.webp', '');
  const img = new Image();
  img.src = url;
  all.push(img);
  const run = /^donnie_run(\d+)$/.exec(name);
  if (run) IMG.donnie_run[+run[1]] = img; else IMG[name] = img;
}
export const imagesReady = () => all.every((i) => i.complete && i.naturalWidth > 0);
