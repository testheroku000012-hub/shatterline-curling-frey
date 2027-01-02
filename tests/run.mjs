// Node tests for Shatterline physics, scoring, cracks, AI and presets.
// Run: node tests/run.mjs
import assert from "node:assert/strict";
import { HOUSE, OPPONENTS, SHOT_TYPES } from "../game/src/config.js";
import { fractureAt, polishCracks, liveCracks, iceIntegrity } from "../game/src/cracks.js";
import { makeStone, scoreEnd, stepStones, anyMoving } from "../game/src/physics.js";
import { planAiShot, nameTheCall } from "../game/src/ai.js";

let passed = 0;
function check(name, fn) {
  fn();
  passed++;
  console.log(`ok ${passed} - ${name}`);
}

// Scoring: closest team counts, one per stone nearer than rival best.
check("scoring counts only the closest team", () => {
  const stones = [
    makeStone(0, HOUSE.x + 10, HOUSE.y),
    makeStone(0, HOUSE.x + 30, HOUSE.y),
    makeStone(1, HOUSE.x + 55, HOUSE.y),
    makeStone(0, HOUSE.x + 80, HOUSE.y),
  ];
  const result = scoreEnd(stones);
  assert.equal(result.team, 0);
  assert.equal(result.points, 2);
});
check("empty house scores nobody", () => {
  assert.equal(scoreEnd([makeStone(0, 300, 360)]).team, -1);
});
check("out stones never score", () => {
  const stone = makeStone(1, HOUSE.x, HOUSE.y);
  stone.out = true;
  assert.equal(scoreEnd([stone]).team, -1);
});

// Cracks: fracture makes a web, polishing heals it, integrity recovers.
check("fracture creates live crack segments", () => {
  const cracks = [];
  const made = fractureAt(cracks, HOUSE.x, HOUSE.y, 1.3, () => 0.42);
  assert.ok(made.length >= 8);
  assert.equal(liveCracks(cracks).length, cracks.length);
  assert.ok(iceIntegrity(cracks) < 100);
});
check("sweeping polish heals cracks shut", () => {
  const cracks = [];
  fractureAt(cracks, HOUSE.x, HOUSE.y, 1.0, () => 0.5);
  const before = liveCracks(cracks).length;
  for (let i = 0; i < 240; i++) polishCracks(cracks, HOUSE.x, HOUSE.y, 1 / 30);
  assert.ok(liveCracks(cracks).length < before);
});

// Physics: a draw-weight stone travels and stops; a hard hit fractures.
check("draw weight stone slides then stops in play", () => {
  const stone = makeStone(0, 162, 360);
  stone.vx = 442; stone.moving = true;
  const stones = [stone];
  let guard = 0;
  while (anyMoving(stones) && guard++ < 3000) {
    stepStones(stones, [], 1 / 60, { sweeping: false, active: stone, random: () => 0.5 });
  }
  assert.ok(stone.x > 700, `stone reached ${stone.x}`);
  assert.equal(stone.out, false);
});
check("hard takeout fractures the sheet", () => {
  const shooter = makeStone(0, 860, 360);
  shooter.vx = 640; shooter.moving = true;
  const target = makeStone(1, HOUSE.x, HOUSE.y);
  const stones = [shooter, target];
  const cracks = [];
  let fractured = false;
  let guard = 0;
  while (anyMoving(stones) && guard++ < 3000) {
    const events = stepStones(stones, cracks, 1 / 60,
      { sweeping: false, active: shooter, random: () => 0.5 });
    if (events.some((event) => event.kind === "fracture")) fractured = true;
  }
  assert.ok(fractured, "expected a fracture event");
  assert.ok(cracks.length > 0);
});
check("swept stone runs farther than unswept", () => {
  function run(sweeping) {
    const stone = makeStone(0, 162, 360);
    stone.vx = 442; stone.moving = true;
    const stones = [stone];
    let guard = 0;
    while (anyMoving(stones) && guard++ < 3000) {
      stepStones(stones, [], 1 / 60, { sweeping, active: stone, random: () => 0.5 });
    }
    return stone.x;
  }
  assert.ok(run(true) > run(false) + 60);
});

// AI: every campaign rival returns a legal, narrated shot.
for (let stage = 0; stage < OPPONENTS.length; stage++) {
  check(`AI stage ${stage} (${OPPONENTS[stage].name}) plans a legal shot`, () => {
    const stones = [makeStone(0, HOUSE.x - 12, HOUSE.y + 8)];
    const shot = planAiShot(stones, [], 1, 4, () => 0.5, { stage, scoreDiff: 0 });
    assert.ok(Number.isFinite(shot.angle));
    assert.ok(shot.power >= 280 && shot.power <= 760, `power ${shot.power}`);
    assert.ok([-1, 0, 1].includes(shot.spin));
    assert.ok(typeof shot.call === "string" && shot.call.length > 0);
    assert.ok(typeof shot.reason === "string" && shot.reason.length > 0);
  });
}
check("call naming covers takeout, guard and freeze", () => {
  assert.equal(nameTheCall([], 1, { power: 650 }).text, "TAKEOUT");
  assert.equal(nameTheCall([], 1, { power: 350 }).text, "GUARD");
  const stones = [makeStone(0, HOUSE.x, HOUSE.y)];
  assert.equal(nameTheCall(stones, 1, { power: 505 }).text, "FREEZE");
});

// Shot menu presets are distinct and ordered by intent.
check("shot presets exist with sane weights", () => {
  assert.deepEqual(SHOT_TYPES.map((shot) => shot.id),
    ["draw", "guard", "takeout", "freeze"]);
  const byId = Object.fromEntries(SHOT_TYPES.map((shot) => [shot.id, shot.power]));
  assert.ok(byId.guard < byId.draw);
  assert.ok(byId.draw < byId.freeze);
  assert.ok(byId.freeze < byId.takeout);
});
check("campaign ladder has three distinct rivals", () => {
  assert.equal(OPPONENTS.length, 3);
  assert.equal(new Set(OPPONENTS.map((rival) => rival.name)).size, 3);
  assert.ok(OPPONENTS[2].error < OPPONENTS[0].error);
});

console.log(`\n${passed} tests passed`);
