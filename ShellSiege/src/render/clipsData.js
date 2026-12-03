// THE ANIMATION FILE, FETCHED ONCE. The player's rig, the allies and the ghost all read models/clips.json; each used to fetch and parse
// its own copy (three requests and three parses of ~0.5 MB). Now the first asker starts the fetch and the rest share the same result.
// Null when the file is missing or unreadable, so every caller keeps its own fallback (bind pose).
const cache = new Map();
export function clipsData(url = 'models/clips.json') {
  if (!cache.has(url)) cache.set(url, fetch(url).then((r) => (r.ok ? r.json() : null)).catch(() => null));
  return cache.get(url);
}
