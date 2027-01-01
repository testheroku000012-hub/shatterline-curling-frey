// Shatterline sheet geometry and match rules, in canvas pixels.
export const VIEW = { width: 1280, height: 720 };
export const SHEET = { left: 86, right: 1194, top: 104, bottom: 616 };
export const HOUSE = { x: 948, y: 360, rings: [152, 108, 64, 27] };
export const HACK = { x: 162, y: 360 };
export const STONE_RADIUS = 17;
export const ENDS_IN_MATCH = 4;
export const STONES_PER_TEAM = 6;
export const TEAMS = [
  { id: "you", name: "YOU", stone: "#ffb02e", dark: "#8a5200", handle: "#ffe1a1" },
  { id: "rival", name: "RIVAL", stone: "#8b5cf6", dark: "#43257e", handle: "#ddd0ff" },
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
