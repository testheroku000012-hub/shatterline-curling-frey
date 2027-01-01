// Stone motion: drag, handle curl, crack grip and elastic collisions.
// The same stepper drives the live game and the AI skip's shot search.
import { HOUSE, PHYSICS, SHEET, STONE_RADIUS, clamp } from "./config.js";
import { crackGrip, fractureAt } from "./cracks.js";

export function makeStone(team, x, y) {
  return { team, x, y, vx: 0, vy: 0, spin: 0, moving: false, out: false, trail: [] };
}

export function speedOf(stone) {
  return Math.hypot(stone.vx, stone.vy);
}

export function stepStones(stones, cracks, dt, options) {
  const events = [];
  const sweeping = options.sweeping && options.active;
  for (const stone of stones) {
    if (!stone.moving || stone.out) continue;
    const speed = speedOf(stone);
    if (speed <= PHYSICS.stopSpeed) { stone.moving = false; stone.vx = 0; stone.vy = 0; continue; }
    const ux = stone.vx / speed, uy = stone.vy / speed;
    const grip = crackGrip(cracks, stone);
    const isSwept = sweeping && stone === options.active;
    let drag = isSwept ? PHYSICS.sweptFriction : PHYSICS.friction;
    if (grip > 0 && !isSwept) drag += PHYSICS.crackDrag * grip;
    const next = Math.max(0, speed - drag * dt);
    stone.vx = ux * next;
    stone.vy = uy * next;
    // Curl bends the line sideways; it bites hardest as the stone slows.
    const curlShare = isSwept ? PHYSICS.sweptCurlShare : 1;
    const curl = stone.spin * PHYSICS.curl * curlShare * clamp(240 / (speed + 90), 0.35, 1.5);
    stone.vx += -uy * curl * dt;
    stone.vy += ux * curl * dt;
    // An unswept stone riding a crack gets kicked off its line.
    if (grip > 0.25 && !isSwept) {
      const kick = PHYSICS.crackKick * grip * Math.sin(stone.x * 0.11 + stone.y * 0.07);
      stone.vx += -uy * kick * dt;
      stone.vy += ux * kick * dt;
      if (!stone.crackWarned) { stone.crackWarned = true; events.push({ kind: "crack-ride", stone }); }
    }
    stone.x += stone.vx * dt;
    stone.y += stone.vy * dt;
    if (stone === options.active && options.recordTrail) {
      stone.trail.push({ x: stone.x, y: stone.y, swept: isSwept });
      if (stone.trail.length > 260) stone.trail.shift();
    }
    if (stone.x < SHEET.left - 26 || stone.x > SHEET.right + 30 ||
        stone.y < SHEET.top - 24 || stone.y > SHEET.bottom + 24) {
      stone.out = true; stone.moving = false;
      events.push({ kind: "out", stone });
    }
  }
  collide(stones, cracks, events, options.random);
  return events;
}

function collide(stones, cracks, events, random) {
  for (let i = 0; i < stones.length; i++) {
    for (let j = i + 1; j < stones.length; j++) {
      const a = stones[i], b = stones[j];
      if (a.out || b.out) continue;
      const dx = b.x - a.x, dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const touching = STONE_RADIUS * 2;
      if (dist === 0 || dist >= touching) continue;
      const nx = dx / dist, ny = dy / dist;
      const overlap = (touching - dist) / 2;
      a.x -= nx * overlap; a.y -= ny * overlap;
      b.x += nx * overlap; b.y += ny * overlap;
      const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
      if (closing <= 0) continue;
      const impulse = closing * (1 + PHYSICS.restitution) / 2;
      a.vx -= impulse * nx; a.vy -= impulse * ny;
      b.vx += impulse * nx; b.vy += impulse * ny;
      a.moving = speedOf(a) > PHYSICS.stopSpeed;
      b.moving = speedOf(b) > PHYSICS.stopSpeed;
      events.push({ kind: "hit", a, b, closing });
      if (closing > PHYSICS.crackImpact && cracks) {
        const made = fractureAt(cracks, (a.x + b.x) / 2, (a.y + b.y) / 2,
          closing / PHYSICS.crackImpact, random || Math.random);
        events.push({ kind: "fracture", x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, segments: made.length });
      }
    }
  }
}

export function anyMoving(stones) {
  return stones.some((stone) => stone.moving && !stone.out);
}

// Curling scoring: only the team closest to the button counts, one point
// for each of its stones nearer than the other team's best.
export function scoreEnd(stones) {
  const inHouse = stones
    .filter((stone) => !stone.out)
    .map((stone) => ({ team: stone.team, d: Math.hypot(stone.x - HOUSE.x, stone.y - HOUSE.y) }))
    .filter((entry) => entry.d <= HOUSE.rings[0] + STONE_RADIUS)
    .sort((p, q) => p.d - q.d);
  if (inHouse.length === 0) return { team: -1, points: 0, shot: null };
  const winner = inHouse[0].team;
  let points = 0;
  for (const entry of inHouse) {
    if (entry.team !== winner) break;
    points++;
  }
  return { team: winner, points, shot: inHouse[0].d };
}

export function cloneStones(stones) {
  return stones.map((stone) => ({ ...stone, trail: [] }));
}
