// Shatterline match flow: alternating stones, hammer, four ends, extra
// end on a tie. Hard take-outs fracture the sheet for the rest of the end.
import { ENDS_IN_MATCH, HACK, HOUSE, STONES_PER_TEAM, TEAMS, clamp } from "./config.js";
import { fractureAt, polishCracks } from "./cracks.js";
import { anyMoving, makeStone, scoreEnd, stepStones } from "./physics.js";
import { planAiShot } from "./ai.js";
import { drawGame } from "./render.js";
import { sounds, toggleMute } from "./audio.js";

const canvas = document.getElementById("sheet");
const ctx = canvas.getContext("2d");
const params = new URLSearchParams(location.search);

const state = {
  time: 0,
  phase: "aim",           // aim | sliding | pause | over
  end: 1,
  hammer: 1,
  turn: 0,
  stones: [],
  cracks: [],
  active: null,
  shotStone: null,
  stonesLeft: [STONES_PER_TEAM, STONES_PER_TEAM],
  totals: [0, 0],
  endScores: [],
  aimAngle: 0,
  aimPower: 438,
  aimSpin: 1,
  sweeping: false,
  mouseDown: false,
  keys: new Set(),
  callout: "YOUR STONE — draw, guard, or crack it open",
  banner: null,
  pauseUntil: 0,
  aiAt: 0,
  sweepSoundAt: 0,
  frozen: false,
};

function resetMatch() {
  state.end = 1;
  state.hammer = 1;
  state.totals = [0, 0];
  state.endScores = [];
  startEnd();
}

function startEnd() {
  state.stones = [];
  state.cracks = [];
  state.active = null;
  state.shotStone = null;
  state.stonesLeft = [STONES_PER_TEAM, STONES_PER_TEAM];
  state.turn = 1 - state.hammer;
  state.phase = "aim";
  state.banner = null;
  state.callout = state.turn === 0 ? "YOUR STONE — draw, guard, or crack it open" : "RIVAL TO THROW";
  if (state.turn === 1) state.aiAt = state.time + 0.9;
  refreshShotStone();
}

function refreshShotStone() {
  const result = scoreEnd(state.stones);
  state.shotStone = null;
  if (result.team === -1) return;
  let best = null, bestD = Infinity;
  for (const stone of state.stones) {
    if (stone.out) continue;
    const d = Math.hypot(stone.x - HOUSE.x, stone.y - HOUSE.y);
    if (d < bestD) { bestD = d; best = stone; }
  }
  state.shotStone = best;
}

function throwStone(team, angle, power, spin, call) {
  const stone = makeStone(team, HACK.x, HACK.y);
  stone.vx = Math.cos(angle) * power;
  stone.vy = Math.sin(angle) * power;
  stone.spin = spin;
  stone.moving = true;
  state.stones.push(stone);
  state.active = stone;
  state.stonesLeft[team]--;
  state.phase = "sliding";
  state.callout = call || (power > 560 ? "TAKEOUT WEIGHT — watch the ice" : "STONE RUNNING");
  sounds.release();
}

function finishStone() {
  state.active = null;
  state.sweeping = false;
  refreshShotStone();
  const result = scoreEnd(state.stones);
  if (result.team !== -1) {
    state.callout = `${TEAMS[result.team].name} HOLDS ${result.points} — shot stone ringed`;
  } else {
    state.callout = "HOUSE EMPTY — first counter takes the end";
  }
  if (state.stonesLeft[0] === 0 && state.stonesLeft[1] === 0) {
    finishEnd(result);
    return;
  }
  state.turn = state.stonesLeft[1 - state.turn] > 0 ? 1 - state.turn : state.turn;
  state.phase = "aim";
  if (state.turn === 1) {
    state.callout = "RIVAL SKIP IS READING THE CRACKS…";
    state.aiAt = state.time + 1.0;
  }
}

function finishEnd(result) {
  const row = [0, 0];
  if (result.team !== -1) {
    row[result.team] = result.points;
    state.totals[result.team] += result.points;
    state.hammer = 1 - result.team;
  }
  if (state.end <= ENDS_IN_MATCH) state.endScores[state.end - 1] = row;
  sounds.score();
  const matchDone = state.end >= ENDS_IN_MATCH && state.totals[0] !== state.totals[1];
  if (matchDone) {
    state.phase = "over";
    const winner = state.totals[0] > state.totals[1] ? 0 : 1;
    state.banner = {
      title: winner === 0 ? "YOU TAKE THE MATCH" : "RIVAL TAKES THE MATCH",
      sub: `Final ${state.totals[0]} — ${state.totals[1]} · press R to play again`,
    };
    state.callout = "MATCH OVER";
    return;
  }
  state.banner = {
    title: result.team === -1 ? "BLANK END" : `${TEAMS[result.team].name} SCORES ${result.points}`,
    sub: `After end ${state.end}: YOU ${state.totals[0]} — ${state.totals[1]} RIVAL · hammer to ${TEAMS[state.hammer].name}`,
  };
  state.phase = "pause";
  state.pauseUntil = state.time + 2.6;
  state.end++;
}

function update(dt) {
  state.time += dt;
  if (state.phase === "pause" && state.time >= state.pauseUntil) startEnd();
  if (state.phase === "aim" && state.turn === 1 && state.time >= state.aiAt) {
    const shot = planAiShot(state.stones, state.cracks, 1, state.stonesLeft[1], Math.random);
    throwStone(1, shot.angle, shot.power, shot.spin, `AI SKIP: ${shot.call}`);
  }
  if (state.phase !== "sliding") return;
  state.sweeping = state.turn === 0 && (state.keys.has(" ") || state.mouseDown);
  const steps = 3;
  for (let i = 0; i < steps; i++) {
    const events = stepStones(state.stones, state.cracks, dt / steps, {
      sweeping: state.sweeping, active: state.active, recordTrail: true, random: Math.random,
    });
    for (const event of events) {
      if (event.kind === "hit") sounds.clack(event.closing);
      if (event.kind === "fracture") {
        sounds.fracture();
        state.callout = "THE SHEET CRACKS — later stones must ride the web";
      }
      if (event.kind === "crack-ride") {
        sounds.crackRide();
        state.callout = "RIDING A CRACK — sweep to polish it shut";
      }
    }
  }
  if (state.sweeping && state.active && !state.active.out) {
    polishCracks(state.cracks, state.active.x + 26, state.active.y, dt);
    if (state.time >= state.sweepSoundAt) { sounds.sweepTick(); state.sweepSoundAt = state.time + 0.16; }
  }
  if (!anyMoving(state.stones)) finishStone();
}

// ---- input: mouse aims and throws, wheel/arrows set weight, Q/E handle
function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * canvas.width / rect.width,
    y: (event.clientY - rect.top) * canvas.height / rect.height,
  };
}
canvas.addEventListener("mousemove", (event) => {
  const point = canvasPoint(event);
  if (state.phase === "aim" && state.turn === 0) {
    state.aimAngle = clamp(Math.atan2(point.y - HACK.y, Math.max(60, point.x - HACK.x)), -0.34, 0.34);
  }
});
canvas.addEventListener("mousedown", () => {
  state.mouseDown = true;
  if (state.phase === "aim" && state.turn === 0 && !state.frozen) {
    throwStone(0, state.aimAngle, state.aimPower, state.aimSpin);
  }
});
window.addEventListener("mouseup", () => { state.mouseDown = false; });
canvas.addEventListener("wheel", (event) => {
  event.preventDefault();
  state.aimPower = clamp(state.aimPower - Math.sign(event.deltaY) * 14, 300, 720);
}, { passive: false });
window.addEventListener("keydown", (event) => {
  const key = event.key.toLowerCase();
  state.keys.add(key === " " ? " " : key);
  if (key === "arrowup") state.aimPower = clamp(state.aimPower + 12, 300, 720);
  if (key === "arrowdown") state.aimPower = clamp(state.aimPower - 12, 300, 720);
  if (key === "arrowleft") state.aimAngle = clamp(state.aimAngle - 0.006, -0.34, 0.34);
  if (key === "arrowright") state.aimAngle = clamp(state.aimAngle + 0.006, -0.34, 0.34);
  if (key === "q") state.aimSpin = clamp(state.aimSpin - 1, -1, 1);
  if (key === "e") state.aimSpin = clamp(state.aimSpin + 1, -1, 1);
  if (key === "m") state.callout = toggleMute() ? "SOUND OFF" : "SOUND ON";
  if (key === "r") resetMatch();
  if (key === "enter" && state.phase === "aim" && state.turn === 0) {
    throwStone(0, state.aimAngle, state.aimPower, state.aimSpin);
  }
});
window.addEventListener("keyup", (event) => {
  state.keys.delete(event.key.toLowerCase());
});

// ---- staged scenes for screenshots: real renders of this same game code
function stageScene(name) {
  resetMatch();
  state.end = 3;
  state.totals = [5, 4];
  state.endScores = [[3, 0], [2, 4]];
  state.hammer = 0;
  const placed = [
    [0, 932, 338], [1, 984, 386], [0, 1008, 318], [1, 892, 414],
    [0, 824, 300], [1, 1036, 428], [0, 720, 452], [1, 668, 268],
  ];
  state.stones = placed.map(([team, x, y]) => makeStone(team, x, y));
  let seed = 424242;
  const rand = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  fractureAt(state.cracks, 958, 368, 1.35, rand);
  fractureAt(state.cracks, 832, 312, 1.0, rand);
  state.stonesLeft = [2, 2];
  refreshShotStone();
  if (name === "cover") {
    const stone = makeStone(0, 612, 392);
    stone.vx = 330; stone.vy = -26; stone.spin = 1; stone.moving = true;
    for (let i = 0; i < 46; i++) {
      stone.trail.push({ x: 300 + i * 6.8, y: 430 - i * 0.85, swept: i > 14 });
    }
    state.stones.push(stone);
    state.active = stone;
    state.turn = 0;
    state.phase = "sliding";
    state.sweeping = true;
    state.callout = "TAKEOUT WEIGHT — sweep to polish the cracks";
  } else if (name === "aim") {
    state.turn = 0;
    state.phase = "aim";
    state.aimAngle = -0.035;
    state.aimPower = 618;
    state.aimSpin = 1;
    state.callout = "YOUR STONE — crack the guard open";
  } else if (name === "score") {
    state.phase = "pause";
    state.totals = [8, 4];
    state.endScores = [[3, 0], [2, 4], [3, 0]];
    state.banner = { title: "YOU SCORE 3", sub: "After end 3: YOU 8 — 4 RIVAL · hammer to RIVAL" };
    state.callout = "END 3 SCORED";
  }
  state.frozen = true;
}

const scene = params.get("scene");
if (scene) stageScene(scene);
else resetMatch();

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.033, (now - last) / 1000);
  last = now;
  if (!state.frozen) update(dt);
  else state.time += dt;
  drawGame(ctx, state);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Headless self-test hook: ?selftest=1 plays a full match fast and reports.
if (params.get("selftest")) {
  let guard = 0;
  while (state.phase !== "over" && guard++ < 200000) {
    if (state.phase === "aim" && state.turn === 0) {
      const shot = planAiShot(state.stones, state.cracks, 0, state.stonesLeft[0], Math.random);
      throwStone(0, shot.angle, shot.power, shot.spin, "SELFTEST");
    }
    if (state.phase === "pause") state.pauseUntil = 0;
    if (state.phase === "aim" && state.turn === 1) state.aiAt = 0;
    update(1 / 30);
  }
  document.title = `SELFTEST DONE ${state.totals[0]}-${state.totals[1]} ends=${state.end} cracks=${state.cracks.length}`;
  console.log(document.title);
}
