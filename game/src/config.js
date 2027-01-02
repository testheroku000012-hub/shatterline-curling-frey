// Shatterline sheet geometry, match rules, campaign ladder and shot menu.
export const VIEW = { width: 1280, height: 720 };
export const SHEET = { left: 86, right: 1194, top: 104, bottom: 616 };
export const HOUSE = { x: 948, y: 360, rings: [152, 108, 64, 27] };
export const HACK = { x: 162, y: 360 };
export const STONE_RADIUS = 17;
export const ENDS_IN_MATCH = 4;
export const STONES_PER_TEAM = 6;
export const TEAMS = [
  { id: "you", name: "YOU", stone: "#ffb02e", dark: "#8a5200", handle: "#ffe1a1" },
  { id: "rival", name: "PIP", stone: "#8b5cf6", dark: "#43257e", handle: "#ddd0ff" },
];

// Campaign ladder: beat one skip to face the next. Each rival searches
// more lines with the real physics and throws with a smaller error, and
// the later skips deliberately use the crack web as a weapon.
export const OPPONENTS = [
  {
    name: "PIP", title: "Rookie of the Rink", venue: "CLUB NIGHT",
    stone: "#8b5cf6", dark: "#43257e", handle: "#ddd0ff",
    error: 0.020, weightError: 0.070, angleStep: 0.032, crackPenalty: 0.16,
    blurb: "Big heart, loose weight. Learn the ice here.",
  },
  {
    name: "VEX", title: "The Fracture Club Captain", venue: "FRACTURE CLUB FINAL",
    stone: "#22c3aa", dark: "#0b5a4d", handle: "#c8fff4",
    error: 0.011, weightError: 0.040, angleStep: 0.020, crackPenalty: 0.07,
    blurb: "Freezes on your counter and guards the web she makes.",
  },
  {
    name: "ORIN", title: "Shatter Champion", venue: "SHATTERLINE ARENA",
    stone: "#ff5470", dark: "#7e1f33", handle: "#ffd3dc",
    error: 0.005, weightError: 0.020, angleStep: 0.012, crackPenalty: 0.025,
    blurb: "Reads every crack. One loose draw and the end is gone.",
  },
];

// Shot menu (keys 1-4). A preset sets weight and handle and, for a
// freeze, aims at the opponent's shot stone; mouse and wheel still
// fine-tune before the click that throws.
export const SHOT_TYPES = [
  { id: "draw", name: "DRAW", key: "1", power: 442, spin: 1,
    hint: "curl to the button" },
  { id: "guard", name: "GUARD", key: "2", power: 362, spin: 0,
    hint: "sit in front of the house" },
  { id: "takeout", name: "TAKEOUT", key: "3", power: 648, spin: 0,
    hint: "clear it — hard hits crack the ice" },
  { id: "freeze", name: "FREEZE", key: "4", power: 505, spin: 0,
    hint: "nestle against their shot stone" },
];

export const PHYSICS = {
  friction: 118,         // px/s^2 of drag on clean ice (draw weight ~450 reaches the button)
  sweptFriction: 64,     // sweeping polishes the path, so the stone runs farther
  curl: 15.5,            // lateral px/s^2 at full handle, fading as the stone slows
  sweptCurlShare: 0.42,  // sweeping straightens the line
  restitution: 0.92,     // stone-on-stone bounce
  crackImpact: 255,     // closing speed that fractures the sheet
  crackDrag: 72,         // extra drag while riding a crack unswept
  crackKick: 26,         // sideways shove a crack gives an unswept stone
  stopSpeed: 7,
};
export function clamp(value, low, high) {
  return value < low ? low : value > high ? high : value;
}
export function distance(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}
