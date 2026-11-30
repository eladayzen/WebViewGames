// THE ROOM MARKER (Direction 2, 30 Nov): the sewer doors are gone. One round time-gate per room on the progress map, drawn four ways so the
// road reads at a glance with no words:
//
//   todo  a dim ring            here  a yellow ring with a lit core
//   done  a cyan ring, ticked   boss  a bigger magenta ring with a hazard star
//
// Inline SVG, 40 x 52 like the doors were, so everything that lays them out is unchanged. (The name `doorIcon` stays for the callers.)
const INK = '#0b0f1a', STEEL = '#1b2433', DIM = '#35405a', CYAN = '#35e0ff', YEL = '#ffd400', MAG = '#e800a6';

export function doorIcon(state = 'todo') {
  const svg = (body) => `<svg class="gate ${state}" viewBox="0 0 40 52" aria-hidden="true">${body}</svg>`;
  const base = (r, stroke, fill = STEEL) => `<circle cx="20" cy="33" r="${r + 2.5}" fill="${INK}"/><circle cx="20" cy="33" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="4"/>`;
  if (state === 'done') return svg(base(14, CYAN) + `<path d="M13 33l5 5 9-11" fill="none" stroke="${CYAN}" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>`);
  if (state === 'here') return svg(`<circle cx="20" cy="33" r="19" fill="${YEL}" opacity=".25"/>` + base(14, YEL) + `<circle cx="20" cy="33" r="5" fill="${YEL}"/>`);
  if (state === 'boss') return svg(base(16, MAG, '#2a1030') + `<path d="M20 22l3 7 8 .6-6 5 2 8-7-4.4-7 4.4 2-8-6-5 8-.6z" fill="${MAG}" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"/>`);
  return svg(base(14, DIM) + `<circle cx="20" cy="33" r="3" fill="${DIM}"/>`);
}
