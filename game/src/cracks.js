// The fracture web: hard take-outs crack the sheet, and the cracks stay
// for the rest of the end. A stone riding a crack unswept is dragged and
// kicked sideways; sweeping polishes crack segments shut under the brush.
import { PHYSICS, clamp } from "./config.js";

let nextCrackId = 1;

export function fractureAt(cracks, x, y, strength, random) {
  const arms = 4 + Math.floor(random() * 2);
  const made = [];
  for (let i = 0; i < arms; i++) {
    const angle = (i / arms) * Math.PI * 2 + random() * 0.7;
    let px = x, py = y, heading = angle;
    const joints = 2 + Math.floor(random() * 2);
    for (let j = 0; j < joints; j++) {
      const length = (26 + random() * 46) * clamp(strength, 0.7, 1.6);
      const qx = px + Math.cos(heading) * length;
      const qy = py + Math.sin(heading) * length;
      const segment = { id: nextCrackId++, x1: px, y1: py, x2: qx, y2: qy, health: 1 };
      cracks.push(segment);
      made.push(segment);
      px = qx; py = qy;
      heading += (random() - 0.5) * 0.9;
    }
  }
  return made;
}

export function distanceToSegment(px, py, segment) {
  const dx = segment.x2 - segment.x1;
  const dy = segment.y2 - segment.y1;
  const span = dx * dx + dy * dy || 1;
  const t = clamp(((px - segment.x1) * dx + (py - segment.y1) * dy) / span, 0, 1);
  return Math.hypot(px - (segment.x1 + dx * t), py - (segment.y1 + dy * t));
}

// How much broken ice is under this stone right now, 0 (clean) to 1 (web).
export function crackGrip(cracks, stone) {
  let grip = 0;
  for (const segment of cracks) {
    if (segment.health <= 0) continue;
    const d = distanceToSegment(stone.x, stone.y, segment);
    if (d < 30) grip = Math.max(grip, (1 - d / 30) * segment.health);
  }
  return grip;
}

// Sweeping heals the web: segments near the brush lose health and vanish.
export function polishCracks(cracks, x, y, dt) {
  let healed = 0;
  for (const segment of cracks) {
    if (segment.health <= 0) continue;
    if (distanceToSegment(x, y, segment) < 58) {
      segment.health -= dt * 0.85;
      if (segment.health <= 0) healed++;
    }
  }
  return healed;
}

export function liveCracks(cracks) {
  return cracks.filter((segment) => segment.health > 0);
}

export function iceIntegrity(cracks) {
  const live = liveCracks(cracks).length;
  return clamp(100 - live * 0.55, 8, 100);
}

export { PHYSICS };
