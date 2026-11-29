// All tuning lives here. World units ("u"): the corridor is TRACK.WIDTH u from
// wall to wall and Donnie is PLAYER.H u tall. The camera maps CAMERA.VIEW_H u
// of world onto the screen height, so every number below is resolution-free.

export const TRACK = {
  WIDTH: 340,          // u, wall to wall (feet-to-feet distance of a flip)
  WALL: 70,            // u, drawn thickness of a wall band
  DS: 8,               // u between centreline samples
  ARC_R: 300,          // u, radius of a 90-degree bend (must be > WIDTH/2)
  AHEAD: 4200,         // u of track kept generated ahead of the player
};

export const PLAYER = {
  H: 85,               // u, body height (feet to top of head)
  W: 62,               // u, body width along the track (for hits)
  G: 4200,             // u/s^2, pull toward the wall you are falling to
  FLIP_V: 600,         // u/s, launch speed toward the other wall (flip lasts ~0.29 s)
  JUMP_V: 1350,        // u/s, launch away from the floor where there is no ceiling (apex ~217 u, ~0.64 s)
  BUFFER_S: 0.16,      // s, a flip pressed in the air is kept this long and fires on landing
  FALL_OUT: 260,       // u past a missing wall before the fall counts as a lost life
};

export const SPEED = {
  START: 900,          // u/s along the track (Elad 2026-11-11: faster, after the +30% pass)
  MAX: 1500,
  RAMP_S: 180,         // s from START to MAX
  UP_FACTOR: 0.72,     // running up a shaft is slower...
  DOWN_FACTOR: 1.15,   // ...and down one is faster
  EASE: 2.5,           // 1/s, how fast the speed follows those factors
};

export const CAMERA = {
  VIEW_H: 760,         // u of world on screen height at START speed
  VIEW_H_PER_SPEED: 0.45, // extra u of view per u/s above START (zoom out as it gets fast)
  LEAD_X: 0.22,        // look-ahead along a horizontal track, fraction of view width
  LEAD_Y: 0.30,        // look-ahead along a vertical track, fraction of view height
  FOLLOW: 6,           // 1/s
};

export const GEN = {
  // Seconds of run between two hazards, at the speed they will be met at.
  // Shrinks from START_GAP_S to MIN_GAP_S over RAMP_S of play.
  START_GAP_S: 0.3,
  MIN_GAP_S: 0.22,
  RAMP_S: 150,
  SAFE_RUNUP_S: 0.45,  // the other wall is solid for at least this long before a hazard
  GAP_S: [0.3, 0.6], // a gap in a tunnel wall lasts this long at speed
  PIT_FRAC: [0.30, 0.55], // a pit in an open street, as a fraction of one jump's length
};

// The obstacles are enemies standing on a wall (Elad: "enemies = obstacles").
// len: u along the wall; h: u up from the wall they block; hover: gap under a
// floating one. Hurt on foot, knocked out if met mid-flip / mid-jump.
export const ENEMY = {
  mouser: { len: 90, h: 80, hover: 0, drawH: 92 },
  foot:   { len: 70, h: 130, hover: 0, drawH: 140 },
  drone:  { len: 95, h: 75, hover: 30, drawH: 82 },
};

export const RUN = {
  LIVES: 3,
  COUNTDOWN_S: 3,
  RESULT_SECONDS: 8,
  SKIP_GUARD_S: 1.0,
  INVULN_S: 1.6,
  RESPAWN_FREEZE_S: 0.7,
  SCORE_PER_U: 0.01,   // distance score
  PIZZA: 25,
  KO: 100,
};

export const INPUT = {
  PRESS_AT_MIN: 0.60,  // board lean that counts as a tap, at sensitivity 0
  PRESS_AT_MAX: 0.15,  // ... and at sensitivity 100
  RELEASE_RATIO: 0.6,  // back under press x this re-arms the next tap
  COOLDOWN_MS: 200,
  FLIP_CODES: ['Space', 'ArrowUp', 'KeyW', 'ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD', 'ArrowDown', 'KeyS'],
};

// Tales of TMNT palette (style guide p.29) plus the ink line colour.
export const PAL = {
  ink: '#1a0f14',
  green: '#00ff1e', cyan: '#00c9ff', red: '#d60f0f', purple: '#662d91',
  orange: '#f15a24', pink: '#e800a6', yellow: '#ffd400',
  brick: '#8a3a2c', brickDark: '#5a2219', sewer: '#2b2f3a', sewerDark: '#1c1f28',
  skyTop: '#2a1846', skyBot: '#f15a24',
};
