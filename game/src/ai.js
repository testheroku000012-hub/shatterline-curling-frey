// The rival skip: it searches real shots with the game's own physics —
// draws, guards and take-outs — then plays the best line it finds, with a
// human-sized error so a good plan can still beat it.
import { HACK, HOUSE, STONE_RADIUS } from "./config.js";
import { anyMoving, cloneStones, makeStone, scoreEnd, stepStones } from "./physics.js";

function simulate(stones, cracks, team, angle, power, spin) {
  const trial = cloneStones(stones);
  const thrown = makeStone(team, HACK.x, HACK.y);
  thrown.vx = Math.cos(angle) * power;
  thrown.vy = Math.sin(angle) * power;
  thrown.spin = spin;
  thrown.moving = true;
  trial.push(thrown);
  const trialCracks = cracks.map((segment) => ({ ...segment }));
  let guard = 0;
  while (anyMoving(trial) && guard++ < 1400) {
    stepStones(trial, trialCracks, 1 / 60, { sweeping: false, active: thrown, random: () => 0.5 });
  }
  return { stones: trial, cracksMade: trialCracks.length - cracks.length };
}

function judgePosition(stones, team) {
  const result = scoreEnd(stones);
  let value = 0;
  if (result.team === team) value += 2 + result.points * 1.6;
  else if (result.team !== -1) value -= 2 + result.points * 1.6;
  for (const stone of stones) {
    if (stone.out) { if (stone.team === team) value -= 2.4; continue; }
    const d = Math.hypot(stone.x - HOUSE.x, stone.y - HOUSE.y);
    const closeness = Math.max(0, 1 - d / (HOUSE.rings[0] + 90));
    value += (stone.team === team ? 1 : -1) * closeness * 1.8;
    if (stone.team === team) value += 0.55; // keep the shooter in play
    // A guard in front of the house is worth a little on its own.
    if (stone.team === team && stone.x > HOUSE.x - 330 && stone.x < HOUSE.x - 170 &&
        Math.abs(stone.y - HOUSE.y) < 80) value += 0.35;
  }
  return value;
}

export function planAiShot(stones, cracks, team, stonesLeft, random) {
  const baseAngle = Math.atan2(HOUSE.y - HACK.y, HOUSE.x - HACK.x);
  let best = null;
  const angles = [];
  for (let a = -0.16; a <= 0.161; a += 0.02) angles.push(baseAngle + a);
  const powers = [315, 360, 395, 425, 450, 480, 515, 560, 615];
  for (const angle of angles) {
    for (const power of powers) {
      for (const spin of [-1, 0, 1]) {
        const outcome = simulate(stones, cracks, team, angle, power, spin);
        let value = judgePosition(outcome.stones, team) - outcome.cracksMade * 0.07;
        // Late in the end, protecting a lead beats chasing a second point.
        if (stonesLeft <= 2) value += 0.2;
        if (!best || value > best.value) best = { angle, power, spin, value };
      }
    }
  }
  const error = (random() - 0.5) * 0.014;
  const weightError = 1 + (random() - 0.5) * 0.045;
  const shot = { angle: best.angle + error, power: best.power * weightError, spin: best.spin };
  shot.call = nameTheCall(stones, team, shot);
  return shot;
}

export function nameTheCall(stones, team, shot) {
  if (shot.power > 560) return "TAKEOUT — and it may crack the sheet";
  if (shot.power < 410) return "GUARD";
  const shotStone = stones
    .filter((stone) => !stone.out && stone.team !== team)
    .sort((p, q) => Math.hypot(p.x - HOUSE.x, p.y - HOUSE.y) - Math.hypot(q.x - HOUSE.x, q.y - HOUSE.y))[0];
  if (shotStone && Math.hypot(shotStone.x - HOUSE.x, shotStone.y - HOUSE.y) < HOUSE.rings[1]) {
    return "DRAW AROUND";
  }
  return "DRAW TO THE BUTTON";
}

export { STONE_RADIUS };
