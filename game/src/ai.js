// The rival skip: it searches real shots with the game's own physics —
// draws, guards, freezes and take-outs — then plays the best line it
// finds. Campaign rivals differ in how many lines they search, how much
// they fear cracking the sheet, and how human their throwing error is.
// The skip also reads the match: protecting a late lead values a blank
// or a clear-out, chasing a deficit values a second counter.
import { HACK, HOUSE, OPPONENTS, STONE_RADIUS } from "./config.js";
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
  return { stones: trial, thrown, cracksMade: trialCracks.length - cracks.length };
}

function judgePosition(stones, team, context) {
  const result = scoreEnd(stones);
  const late = context.stonesLeft <= 2;
  const protecting = context.scoreDiff > 0 && late;
  const chasing = context.scoreDiff < 0 && late;
  let value = 0;
  if (result.team === team) {
    value += 2 + result.points * (chasing ? 2.1 : 1.6);
  } else if (result.team !== -1) {
    value -= 2 + result.points * 1.6;
  } else if (protecting) {
    value += 0.9; // a blank end keeps a late lead safe
  }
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

// A freeze that stops touching the opponent's shot stone, in front of
// it, is nearly impossible to remove without cracking the sheet.
function freezeBonus(outcome, stones, team) {
  const target = stones
    .filter((stone) => !stone.out && stone.team !== team)
    .sort((p, q) => Math.hypot(p.x - HOUSE.x, p.y - HOUSE.y) -
                    Math.hypot(q.x - HOUSE.x, q.y - HOUSE.y))[0];
  if (!target) return 0;
  const thrown = outcome.thrown;
  if (thrown.out) return 0;
  const gap = Math.hypot(thrown.x - target.x, thrown.y - target.y);
  if (gap < STONE_RADIUS * 2 + 14 && thrown.x < target.x + 6) return 1.15;
  return 0;
}

export function planAiShot(stones, cracks, team, stonesLeft, random, options = {}) {
  const rival = OPPONENTS[options.stage ?? 1] || OPPONENTS[1];
  const context = {
    stonesLeft,
    scoreDiff: options.scoreDiff ?? 0,
  };
  const baseAngle = Math.atan2(HOUSE.y - HACK.y, HOUSE.x - HACK.x);
  let best = null;
  const powers = [315, 345, 375, 405, 432, 455, 482, 512, 545, 585, 630, 675];
  for (let a = -0.17; a <= 0.171; a += rival.angleStep) {
    for (const power of powers) {
      for (const spin of [-1, 0, 1]) {
        const outcome = simulate(stones, cracks, team, baseAngle + a, power, spin);
        let value = judgePosition(outcome.stones, team, context)
          - outcome.cracksMade * rival.crackPenalty
          + freezeBonus(outcome, stones, team);
        if (!best || value > best.value) {
          best = { angle: baseAngle + a, power, spin, value, cracksMade: outcome.cracksMade };
        }
      }
    }
  }
  const error = (random() - 0.5) * rival.error;
  const weightError = 1 + (random() - 0.5) * rival.weightError;
  const shot = { angle: best.angle + error, power: best.power * weightError, spin: best.spin };
  const call = nameTheCall(stones, team, shot, best.cracksMade);
  shot.call = call.text;
  shot.reason = call.reason;
  return shot;
}

export function nameTheCall(stones, team, shot, cracksMade = 0) {
  const shotStone = stones
    .filter((stone) => !stone.out && stone.team !== team)
    .sort((p, q) => Math.hypot(p.x - HOUSE.x, p.y - HOUSE.y) - Math.hypot(q.x - HOUSE.x, q.y - HOUSE.y))[0];
  const shotInHouse = shotStone &&
    Math.hypot(shotStone.x - HOUSE.x, shotStone.y - HOUSE.y) < HOUSE.rings[1];
  if (shot.power > 560) {
    return {
      text: "TAKEOUT",
      reason: cracksMade > 0
        ? "clearing your counter — and the ice will remember it"
        : "clearing your counter clean",
    };
  }
  if (shot.power < 410) {
    return { text: "GUARD", reason: "sitting in front, daring you to come around" };
  }
  if (shotInHouse && shot.power >= 470 && shot.power <= 560) {
    return { text: "FREEZE", reason: "nestling on your shot stone — remove that gently" };
  }
  if (shotInHouse) {
    return { text: "DRAW AROUND", reason: "curling past your guard to the button" };
  }
  return { text: "DRAW TO THE BUTTON", reason: "taking shot stone while the house is open" };
}

export { STONE_RADIUS };
