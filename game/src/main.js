// Shatterline v2 match flow: a three-skip campaign ladder, a shot menu
// (draw / guard / takeout / freeze), crack strategy with heal tracking,
// match statistics, last-shot replay and a house camera that pushes in
// as a stone arrives. Hard take-outs still fracture the sheet for the
// rest of the end; sweeping still polishes the web shut.
import {
  ENDS_IN_MATCH, HACK, HOUSE, OPPONENTS, SHOT_TYPES, STONES_PER_TEAM, TEAMS, clamp,
} from "./config.js";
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
  stage: 0,               // campaign ladder position
  end: 1,
  hammer: 1,
  turn: 0,
  stones: [],
  cracks: [],
  particles: [],
  active: null,
  shotStone: null,
  stonesLeft: [STONES_PER_TEAM, STONES_PER_TEAM],
  totals: [0, 0],
  endScores: [],
  aimAngle: 0,
  aimPower: SHOT_TYPES[0].power,
  aimSpin: SHOT_TYPES[0].spin,
  shotType: "draw",
  sweeping: false,
  mouseDown: false,
  keys: new Set(),
  callout: "YOUR STONE — pick a shot, then click to throw",
  banner: null,
  pauseUntil: 0,
  aiAt: 0,
  sweepSoundAt: 0,
  sprayAt: 0,
  frozen: false,
  showHelp: false,
  showCampaign: false,
  camera: { x: 640, y: 360, scale: 1 },
  stats: freshStats(),
  lastTrail: [],
  lastShotLabel: "",
  replay: { active: false, t: 0 },
};

function freshStats() {
  return {
    shots: [0, 0], takeoutHits: 0, cracksMade: 0, cracksHealed: 0,
    bestDraw: null, endsWon: [0, 0],
  };
}

function opponent() {
  return OPPONENTS[state.stage];
}

function applyOpponent() {
  const rival = opponent();
  TEAMS[1].name = rival.name;
  TEAMS[1].stone = rival.stone;
  TEAMS[1].dark = rival.dark;
  TEAMS[1].handle = rival.handle;
}

function resetMatch(stage = state.stage) {
  state.stage = clamp(stage, 0, OPPONENTS.length - 1);
  applyOpponent();
  state.end = 1;
  state.hammer = 1;
  state.totals = [0, 0];
  state.endScores = [];
  state.stats = freshStats();
  state.lastTrail = [];
  state.replay.active = false;
  startEnd();
  state.callout = `${opponent().venue} — ${opponent().name}, ${opponent().title}`;
}

function startEnd() {
  state.stones = [];
  state.cracks = [];
  state.particles = [];
  state.active = null;
  state.shotStone = null;
  state.stonesLeft = [STONES_PER_TEAM, STONES_PER_TEAM];
  state.turn = 1 - state.hammer;
  state.phase = "aim";
  state.banner = null;
  state.shotType = "draw";
  state.aimPower = SHOT_TYPES[0].power;
  state.aimSpin = SHOT_TYPES[0].spin;
  state.callout = state.turn === 0
    ? "YOUR STONE — 1 draw · 2 guard · 3 takeout · 4 freeze"
    : `${opponent().name} TO THROW`;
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

function selectShot(id) {
  const shot = SHOT_TYPES.find((entry) => entry.id === id);
  if (!shot) return;
  state.shotType = id;
  state.aimPower = shot.power;
  state.aimSpin = shot.spin;
  if (id === "freeze") {
    const target = state.stones
      .filter((stone) => !stone.out && stone.team === 1)
      .sort((p, q) => Math.hypot(p.x - HOUSE.x, p.y - HOUSE.y) -
                      Math.hypot(q.x - HOUSE.x, q.y - HOUSE.y))[0];
    if (target) {
      state.aimAngle = clamp(Math.atan2(target.y - HACK.y, target.x - HACK.x), -0.34, 0.34);
    }
  }
  if (id === "draw") state.aimAngle = clamp(state.aimAngle, -0.12, 0.12);
  state.callout = `${shot.name} — ${shot.hint}`;
  sounds.select();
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
  state.stats.shots[team]++;
  state.phase = "sliding";
  state.replay.active = false;
  state.callout = call || (power > 560 ? "TAKEOUT WEIGHT — watch the ice" : "STONE RUNNING");
  sounds.release();
}

function spawnShards(x, y, count, colour) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 40 + Math.random() * 190;
    state.particles.push({
      x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 30,
      life: 0.9 + Math.random() * 0.8, maxLife: 1.7,
      size: 1.5 + Math.random() * 3.2, colour,
    });
  }
  if (state.particles.length > 420) {
    state.particles.splice(0, state.particles.length - 420);
  }
}

function finishStone() {
  if (state.active && state.active.trail.length > 4) {
    state.lastTrail = state.active.trail.map((point) => ({ ...point }));
    state.lastShotLabel = state.callout;
  }
  const thrown = state.active;
  if (thrown && thrown.team === 0 && !thrown.out) {
    const d = Math.round(Math.hypot(thrown.x - HOUSE.x, thrown.y - HOUSE.y));
    if (state.stats.bestDraw === null || d < state.stats.bestDraw) {
      state.stats.bestDraw = d;
    }
  }
  state.active = null;
  state.sweeping = false;
  refreshShotStone();
  const result = scoreEnd(state.stones);
  if (result.team !== -1) {
    state.callout = `${TEAMS[result.team].name} HOLDS ${result.points} — P replay · shot stone ringed`;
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
    state.callout = `${opponent().name} IS READING THE CRACKS…`;
    state.aiAt = state.time + 1.0;
  }
}

function finishEnd(result) {
  const row = [0, 0];
  if (result.team !== -1) {
    row[result.team] = result.points;
    state.totals[result.team] += result.points;
    state.stats.endsWon[result.team]++;
    state.hammer = 1 - result.team;
  }
  if (state.end <= ENDS_IN_MATCH) state.endScores[state.end - 1] = row;
  sounds.score();
  if (result.team === 0) {
    sounds.cheer();
    spawnShards(HOUSE.x, HOUSE.y, 46, "#ffd678");
  }
  const matchDone = state.end >= ENDS_IN_MATCH && state.totals[0] !== state.totals[1];
  if (matchDone) {
    state.phase = "over";
    const winner = state.totals[0] > state.totals[1] ? 0 : 1;
    if (winner === 0 && state.stage < OPPONENTS.length - 1) {
      state.banner = {
        title: `YOU BEAT ${opponent().name}`,
        sub: `Final ${state.totals[0]} — ${state.totals[1]} · press N to face ${OPPONENTS[state.stage + 1].name}`,
      };
    } else if (winner === 0) {
      state.banner = {
        title: "SHATTER CHAMPION",
        sub: `Final ${state.totals[0]} — ${state.totals[1]} · the ladder is yours · R plays again`,
      };
    } else {
      state.banner = {
        title: `${opponent().name} TAKES THE MATCH`,
        sub: `Final ${state.totals[0]} — ${state.totals[1]} · press R for the rematch`,
      };
    }
    state.callout = "MATCH OVER — C campaign ladder";
    return;
  }
  state.banner = {
    title: result.team === -1 ? "BLANK END" : `${TEAMS[result.team].name} SCORES ${result.points}`,
    sub: `After end ${state.end}: YOU ${state.totals[0]} — ${state.totals[1]} ${opponent().name} · hammer to ${TEAMS[state.hammer].name}`,
  };
  state.phase = "pause";
  state.pauseUntil = state.time + 2.6;
  state.end++;
}

function updateCamera(dt) {
  let target = { x: 640, y: 360, scale: 1 };
  if (state.phase === "sliding" && state.active && !state.active.out &&
      state.active.x > 620) {
    const push = clamp((state.active.x - 620) / 330, 0, 1);
    target = {
      x: 640 + (HOUSE.x - 70 - 640) * push,
      y: 360 + (HOUSE.y - 360) * push,
      scale: 1 + 0.22 * push,
    };
  }
  const ease = clamp(dt * 3.2, 0, 1);
  state.camera.x += (target.x - state.camera.x) * ease;
  state.camera.y += (target.y - state.camera.y) * ease;
  state.camera.scale += (target.scale - state.camera.scale) * ease;
}

function updateParticles(dt) {
  for (const particle of state.particles) {
    particle.life -= dt;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vx *= 0.94;
    particle.vy = particle.vy * 0.94 + 46 * dt;
  }
  state.particles = state.particles.filter((particle) => particle.life > 0);
}

function update(dt) {
  state.time += dt;
  updateCamera(dt);
  updateParticles(dt);
  if (state.replay.active) {
    state.replay.t += dt / 2.4;
    if (state.replay.t >= 1) state.replay.active = false;
  }
  if (state.phase === "pause" && state.time >= state.pauseUntil) startEnd();
  if (state.phase === "aim" && state.turn === 1 && state.time >= state.aiAt) {
    const shot = planAiShot(state.stones, state.cracks, 1, state.stonesLeft[1], Math.random, {
      stage: state.stage,
      scoreDiff: state.totals[1] - state.totals[0],
    });
    throwStone(1, shot.angle, shot.power, shot.spin,
      `${opponent().name}: ${shot.call} — ${shot.reason}`);
  }
  if (state.phase !== "sliding") return;
  state.sweeping = state.turn === 0 && (state.keys.has(" ") || state.mouseDown);
  const steps = 3;
  for (let i = 0; i < steps; i++) {
    const events = stepStones(state.stones, state.cracks, dt / steps, {
      sweeping: state.sweeping, active: state.active, recordTrail: true, random: Math.random,
    });
    for (const event of events) {
      if (event.kind === "hit") {
        sounds.clack(event.closing);
        if (event.closing > 300) state.stats.takeoutHits++;
        spawnShards((event.a.x + event.b.x) / 2, (event.a.y + event.b.y) / 2,
          event.closing > 255 ? 10 : 4, "#dff6ff");
      }
      if (event.kind === "fracture") {
        sounds.fracture();
        state.stats.cracksMade += event.segments;
        spawnShards(event.x, event.y, 34, "#aef3ff");
        state.callout = "THE SHEET CRACKS — later stones must ride the web";
      }
      if (event.kind === "crack-ride") {
        sounds.crackRide();
        state.callout = "RIDING A CRACK — sweep to polish it shut";
      }
    }
  }
  if (state.sweeping && state.active && !state.active.out) {
    const healed = polishCracks(state.cracks, state.active.x + 26, state.active.y, dt);
    if (healed > 0) {
      state.stats.cracksHealed += healed;
      sounds.heal();
      state.callout = `CRACK HEALED (${state.stats.cracksHealed} this match) — clean ice ahead`;
    }
    if (state.time >= state.sweepSoundAt) { sounds.sweepTick(); state.sweepSoundAt = state.time + 0.16; }
    if (state.time >= state.sprayAt) {
      spawnShards(state.active.x + 24, state.active.y, 3, "#ffffff");
      state.sprayAt = state.time + 0.07;
    }
  }
  if (!anyMoving(state.stones)) finishStone();
}

// ---- input: shot menu, mouse aim/throw, wheel weight, Q/E handle,
// H help, C campaign, P replay, N next rival, R restart, M mute.
function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * canvas.width / rect.width,
    y: (event.clientY - rect.top) * canvas.height / rect.height,
  };
}
canvas.addEventListener("mousemove", (event) => {
  const point = canvasPoint(event);
  if (state.phase === "aim" && state.turn === 0 && point.y < 620) {
    state.aimAngle = clamp(Math.atan2(point.y - HACK.y, Math.max(60, point.x - HACK.x)), -0.34, 0.34);
  }
});
canvas.addEventListener("mousedown", (event) => {
  const point = canvasPoint(event);
  state.mouseDown = true;
  // Shot cards along the bottom bar select instead of throwing.
  if (point.y > 624 && point.y < 700 && point.x > 318 && point.x < 962) {
    const index = Math.floor((point.x - 318) / 161);
    if (SHOT_TYPES[index]) { selectShot(SHOT_TYPES[index].id); return; }
  }
  if (state.phase === "aim" && state.turn === 0 && !state.frozen &&
      !state.showHelp && !state.showCampaign) {
    throwStone(0, state.aimAngle, state.aimPower, state.aimSpin,
      `${SHOT_TYPES.find((entry) => entry.id === state.shotType).name} AWAY`);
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
  const shot = SHOT_TYPES.find((entry) => entry.key === key);
  if (shot && state.phase === "aim" && state.turn === 0) selectShot(shot.id);
  if (key === "h") state.showHelp = !state.showHelp;
  if (key === "c") state.showCampaign = !state.showCampaign;
  if (key === "p" && state.lastTrail.length > 4) {
    state.replay = { active: true, t: 0 };
    state.callout = `REPLAY — ${state.lastShotLabel}`;
  }
  if (key === "m") state.callout = toggleMute() ? "SOUND OFF" : "SOUND ON";
  if (key === "r") resetMatch(state.phase === "over" && state.totals[0] > state.totals[1] ? 0 : state.stage);
  if (key === "n" && state.phase === "over" && state.totals[0] > state.totals[1] &&
      state.stage < OPPONENTS.length - 1) {
    resetMatch(state.stage + 1);
  }
  if (key === "enter" && state.phase === "aim" && state.turn === 0 &&
      !state.showHelp && !state.showCampaign) {
    throwStone(0, state.aimAngle, state.aimPower, state.aimSpin);
  }
});
window.addEventListener("keyup", (event) => {
  state.keys.delete(event.key.toLowerCase());
});

// ---- staged scenes for screenshots: real renders of this same game code
function stageScene(name) {
  resetMatch(name === "campaign" ? 1 : 2);
  state.end = 3;
  state.totals = [5, 4];
  state.endScores = [[3, 0], [2, 4]];
  state.hammer = 0;
  state.stats = {
    shots: [14, 14], takeoutHits: 3, cracksMade: 41, cracksHealed: 9,
    bestDraw: 18, endsWon: [1, 1],
  };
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
    const stone = makeStone(0, 742, 386);
    stone.vx = 390; stone.vy = -30; stone.spin = 1; stone.moving = true;
    for (let i = 0; i < 52; i++) {
      stone.trail.push({ x: 330 + i * 7.9, y: 438 - i * 1.0, swept: i > 16 });
    }
    state.stones.push(stone);
    state.active = stone;
    state.turn = 0;
    state.phase = "sliding";
    state.sweeping = true;
    state.camera = { x: 768, y: 360, scale: 1.09 };
    let pseed = 777;
    const prand = () => { pseed = (pseed * 1103515245 + 12345) % 2147483648; return pseed / 2147483648; };
    for (let i = 0; i < 90; i++) {
      state.particles.push({
        x: 700 + prand() * 420, y: 190 + prand() * 340,
        vx: 0, vy: 0, life: 1, maxLife: 1,
        size: 1.4 + prand() * 3, colour: prand() > 0.5 ? "#aef3ff" : "#ffffff",
      });
    }
    state.callout = "TAKEOUT WEIGHT — sweep to polish the cracks shut";
  } else if (name === "aim") {
    state.turn = 0;
    state.phase = "aim";
    state.shotType = "freeze";
    state.aimAngle = 0.028;
    state.aimPower = 505;
    state.aimSpin = 0;
    state.callout = "FREEZE — nestle against their shot stone";
  } else if (name === "campaign") {
    state.turn = 0;
    state.phase = "aim";
    state.showCampaign = true;
    state.callout = "CAMPAIGN — beat VEX to reach the Shatter Champion";
  } else if (name === "score") {
    state.phase = "pause";
    state.totals = [8, 4];
    state.endScores = [[3, 0], [2, 4], [3, 0]];
    state.hammer = 1;
    state.banner = { title: "YOU SCORE 3", sub: "After end 3: YOU 8 — 4 ORIN · hammer to ORIN" };
    state.callout = "END 3 SCORED — cracks healed: 9";
    let pseed = 31337;
    const prand = () => { pseed = (pseed * 1103515245 + 12345) % 2147483648; return pseed / 2147483648; };
    for (let i = 0; i < 70; i++) {
      state.particles.push({
        x: HOUSE.x - 220 + prand() * 440, y: 170 + prand() * 380,
        vx: 0, vy: 0, life: 1, maxLife: 1,
        size: 1.4 + prand() * 3, colour: prand() > 0.45 ? "#ffd678" : "#ffffff",
      });
    }
  }
  state.frozen = true;
}

const scene = params.get("scene");
if (scene) stageScene(scene);
else resetMatch(0);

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
      const shot = planAiShot(state.stones, state.cracks, 0, state.stonesLeft[0], Math.random, { stage: 1 });
      throwStone(0, shot.angle, shot.power, shot.spin, "SELFTEST");
    }
    if (state.phase === "pause") state.pauseUntil = 0;
    if (state.phase === "aim" && state.turn === 1) state.aiAt = 0;
    update(1 / 30);
  }
  document.title = `SELFTEST DONE ${state.totals[0]}-${state.totals[1]} ends=${state.end} cracks=${state.cracks.length} healed=${state.stats.cracksHealed}`;
  console.log(document.title);
}
