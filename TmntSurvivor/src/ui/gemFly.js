// THE FIRST FEW GEMS FLY INTO THE XP BAR.
//
// A tutorial without words (Elad, 3 Dec): the child sees a gem leave the
// turtle and land in the bar at the top, and learns that gems are what fill
// it. After TUTORIAL_GEMS of them the link is made and the flight stops --
// on every gem it would be noise over a horde.
//
// Plain DOM on purpose: the bar is HTML, the flight crosses from the canvas
// into it, and a fixed-position image animated by the Web Animations API
// needs no Pixi layer that knows where the HTML ended up.

export const TUTORIAL_GEMS = 6;

export function createGemFly(gemUrl) {
  let flown = 0;
  const track = document.getElementById('xp-track');
  const fill = document.getElementById('xp-fill');

  function fly(sx, sy) {
    if (flown >= TUTORIAL_GEMS) return;
    flown += 1;
    const r = track.getBoundingClientRect();
    // Aim at the tip of the fill -- where the new xp is about to show.
    const fillW = fill.getBoundingClientRect().width;
    const tx = r.left + Math.max(8, Math.min(r.width - 8, fillW));
    const ty = r.top + r.height / 2;
    const el = document.createElement('img');
    el.src = gemUrl;
    el.className = 'gem-fly';
    el.alt = '';
    document.body.appendChild(el);
    const dx = tx - sx, dy = ty - sy;
    // An arc: up and slightly sideways first, then into the bar.
    const anim = el.animate([
      { transform: `translate(${sx}px, ${sy}px) translate(-50%, -50%) scale(1)`, offset: 0 },
      { transform: `translate(${sx + dx * 0.25}px, ${sy + dy * 0.45 - 40}px) translate(-50%, -50%) scale(1.35)`, offset: 0.35 },
      { transform: `translate(${tx}px, ${ty}px) translate(-50%, -50%) scale(0.55)`, offset: 1 },
    ], { duration: 620, easing: 'cubic-bezier(.5,0,.75,.4)' });
    anim.onfinish = () => {
      el.remove();
      track.classList.remove('gem-hit');
      void track.offsetWidth;
      track.classList.add('gem-hit');
    };
  }

  return {
    fly,
    reset() { flown = 0; },
    get done() { return flown >= TUTORIAL_GEMS; },
  };
}
