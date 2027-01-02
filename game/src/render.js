// Rendering: floodlit arena with crowd tiers, glossy pebbled ice, a
// glowing fracture web, stones with specular shine, sweepers, shard
// particles, a house camera push-in, shot-menu cards, campaign ladder,
// help overlay, statistics strip and a per-end scoreboard.
import {
  HACK, HOUSE, OPPONENTS, SHEET, SHOT_TYPES, STONE_RADIUS, TEAMS, VIEW, clamp,
} from "./config.js";
import { distanceToSegment, iceIntegrity, liveCracks } from "./cracks.js";

let pebblePattern = null;
const FONT = "Trebuchet MS, Verdana, sans-serif";

function seeded(seed) {
  let value = seed;
  return () => {
    value = (value * 1103515245 + 12345) % 2147483648;
    return value / 2147483648;
  };
}

function makePebble(ctx) {
  const tile = document.createElement("canvas");
  tile.width = 140; tile.height = 140;
  const t = tile.getContext("2d");
  t.fillStyle = "#17455f";
  t.fillRect(0, 0, 140, 140);
  const rand = seeded(1234567);
  for (let i = 0; i < 1100; i++) {
    const x = rand() * 140, y = rand() * 140, r = 0.6 + rand() * 1.9;
    t.fillStyle = rand() > 0.5 ? "rgba(205,238,250,0.20)" : "rgba(6,24,36,0.28)";
    t.beginPath(); t.arc(x, y, r, 0, Math.PI * 2); t.fill();
  }
  pebblePattern = ctx.createPattern(tile, "repeat");
}

export function drawGame(ctx, state) {
  if (!pebblePattern) makePebble(ctx);
  drawBackdrop(ctx, state);
  // World layer under the house camera.
  ctx.save();
  ctx.translate(VIEW.width / 2, VIEW.height / 2);
  ctx.scale(state.camera.scale, state.camera.scale);
  ctx.translate(-state.camera.x, -state.camera.y);
  drawSheet(ctx, state);
  drawHouse(ctx, state);
  drawCracks(ctx, state);
  drawTrail(ctx, state);
  drawReplay(ctx, state);
  if (state.phase === "aim") drawAim(ctx, state);
  for (const stone of state.stones) if (!stone.out) drawStone(ctx, stone, state);
  if (state.phase === "sliding" && state.active && !state.active.out) {
    drawSweepers(ctx, state);
  }
  drawParticles(ctx, state);
  ctx.restore();
  drawFloodlightGlow(ctx);
  drawHud(ctx, state);
  if (state.banner) drawBanner(ctx, state);
  if (state.showCampaign) drawCampaign(ctx, state);
  if (state.showHelp) drawHelp(ctx, state);
}

function drawBackdrop(ctx, state) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  grad.addColorStop(0, "#050f18");
  grad.addColorStop(0.5, "#0a2436");
  grad.addColorStop(1, "#061824");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // Crowd tiers above and below the sheet, with light sticks.
  const rand = seeded(987654);
  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < 330; i++) {
      const x = rand() * VIEW.width;
      const y = row === 0 ? 84 + rand() * 14 : 626 + rand() * 84;
      const bob = Math.sin(state.time * 2.4 + x * 0.05) * 1.1;
      ctx.fillStyle = `rgba(${130 + rand() * 110},${155 + rand() * 80},${175 + rand() * 70},0.55)`;
      ctx.beginPath(); ctx.arc(x, y + bob, 3.1, 0, Math.PI * 2); ctx.fill();
      if (rand() > 0.93) {
        ctx.fillStyle = "rgba(174,243,255,0.9)";
        ctx.fillRect(x - 1, y - 9 + bob, 2.4, 7);
      }
    }
  }
  // Arena boards with the venue name.
  ctx.fillStyle = "#0e2c40";
  ctx.fillRect(0, 76, VIEW.width, 20);
  ctx.fillStyle = "rgba(174,243,255,0.75)";
  ctx.font = `900 13px ${FONT}`;
  ctx.textAlign = "center";
  const venue = OPPONENTS[state.stage].venue;
  ctx.fillText(`✦ ${venue} ✦ SHATTERLINE ✦ ${venue} ✦`, 640, 90);
  ctx.textAlign = "left";
}

function drawFloodlightGlow(ctx) {
  for (const [x, flip] of [[70, 1], [1210, -1]]) {
    const cone = ctx.createLinearGradient(x, 0, x + flip * 520, 430);
    cone.addColorStop(0, "rgba(220,245,255,0.16)");
    cone.addColorStop(1, "rgba(220,245,255,0)");
    ctx.fillStyle = cone;
    ctx.beginPath();
    ctx.moveTo(x, 6);
    ctx.lineTo(x + flip * 560, 470);
    ctx.lineTo(x + flip * 210, 520);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#eaf9ff";
    ctx.beginPath(); ctx.arc(x, 14, 7, 0, Math.PI * 2); ctx.fill();
  }
}

function drawSheet(ctx, state) {
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.6)";
  ctx.shadowBlur = 30;
  ctx.fillStyle = pebblePattern;
  roundRect(ctx, SHEET.left, SHEET.top, SHEET.right - SHEET.left, SHEET.bottom - SHEET.top, 26);
  ctx.fill();
  ctx.restore();
  const sheen = ctx.createLinearGradient(SHEET.left, SHEET.top, SHEET.right, SHEET.bottom);
  sheen.addColorStop(0, "rgba(175,228,250,0.20)");
  sheen.addColorStop(0.45, "rgba(175,228,250,0.03)");
  sheen.addColorStop(1, "rgba(8,34,52,0.22)");
  ctx.fillStyle = sheen;
  roundRect(ctx, SHEET.left, SHEET.top, SHEET.right - SHEET.left, SHEET.bottom - SHEET.top, 26);
  ctx.fill();
  // Polished lane streaks and twinkling ice sparkle.
  ctx.save();
  roundRect(ctx, SHEET.left, SHEET.top, SHEET.right - SHEET.left, SHEET.bottom - SHEET.top, 26);
  ctx.clip();
  ctx.strokeStyle = "rgba(220,245,255,0.07)";
  ctx.lineWidth = 9;
  for (let i = 0; i < 7; i++) {
    line(ctx, SHEET.left, SHEET.top + 44 + i * 72, SHEET.right, SHEET.top + 10 + i * 72);
  }
  const rand = seeded(24680);
  for (let i = 0; i < 130; i++) {
    const x = SHEET.left + rand() * (SHEET.right - SHEET.left);
    const y = SHEET.top + rand() * (SHEET.bottom - SHEET.top);
    const twinkle = 0.25 + 0.55 * Math.abs(Math.sin(state.time * 1.7 + i * 1.93));
    ctx.fillStyle = `rgba(235,250,255,${twinkle})`;
    ctx.fillRect(x, y, 2.2, 2.2);
  }
  ctx.restore();
  ctx.strokeStyle = "rgba(200,240,252,0.85)";
  ctx.lineWidth = 3;
  roundRect(ctx, SHEET.left, SHEET.top, SHEET.right - SHEET.left, SHEET.bottom - SHEET.top, 26);
  ctx.stroke();
  // Hog lines, centre line and the hack.
  ctx.strokeStyle = "rgba(220,245,255,0.42)";
  ctx.lineWidth = 2;
  line(ctx, 330, SHEET.top + 8, 330, SHEET.bottom - 8);
  line(ctx, HOUSE.x, SHEET.top + 8, HOUSE.x, SHEET.bottom - 8);
  line(ctx, SHEET.left + 14, HOUSE.y, SHEET.right - 14, HOUSE.y);
  ctx.fillStyle = "#e8f7fc";
  ctx.fillRect(HACK.x - 22, HACK.y - 5, 30, 10);
  ctx.fillStyle = "rgba(220,245,255,0.7)";
  ctx.font = `700 14px ${FONT}`;
  ctx.fillText("HOG LINE", 338, SHEET.top + 28);
  // Stones left this end, as pips inside the sheet's top-left corner.
  if (state.camera.scale < 1.03) {
  ctx.fillStyle = "rgba(5,20,32,0.55)";
  roundRect(ctx, SHEET.left + 14, SHEET.top + 12, 252, 52, 10); ctx.fill();
  ctx.fillStyle = "#bfe9f7";
  ctx.font = `700 11px ${FONT}`;
  ctx.fillText("STONES LEFT", SHEET.left + 26, SHEET.top + 28);
  for (let team = 0; team < 2; team++) {
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.arc(SHEET.left + 118 + team * 76 + i * 12, SHEET.top + 24, 4.6, 0, Math.PI * 2);
      ctx.fillStyle = i < state.stonesLeft[team] ? TEAMS[team].stone : "rgba(255,255,255,0.18)";
      ctx.fill();
    }
  }
  ctx.fillStyle = "#e8f7fc";
  ctx.font = `700 12px ${FONT}`;
  ctx.fillText(`YOU ${state.stonesLeft[0]} · ${TEAMS[1].name} ${state.stonesLeft[1]}`, SHEET.left + 26, SHEET.top + 50);
  }
  if (state.phase === "aim" && state.turn === 0) {
    ctx.fillStyle = "rgba(255,214,120,0.95)";
    ctx.font = `900 15px ${FONT}`;
    ctx.fillText("YOUR STONE", HACK.x - 40, HACK.y - 36);
    drawStone(ctx, { team: 0, x: HACK.x, y: HACK.y, spin: state.aimSpin }, state);
  }
}

function drawHouse(ctx, state) {
  const pulse = 0.5 + 0.5 * Math.sin(state.time * 2.2);
  ctx.save();
  ctx.beginPath();
  ctx.arc(HOUSE.x, HOUSE.y, HOUSE.rings[0] + 14 + pulse * 4, 0, Math.PI * 2);
  ctx.strokeStyle = `rgba(255,214,120,${0.16 + pulse * 0.12})`;
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.restore();
  const colours = ["#d63d50", "#f2f8fa", "#2b6cb0", "#f2f8fa"];
  for (let i = 0; i < HOUSE.rings.length; i++) {
    const grad = ctx.createRadialGradient(
      HOUSE.x - 40, HOUSE.y - 50, 20, HOUSE.x, HOUSE.y, HOUSE.rings[i]);
    grad.addColorStop(0, colours[i]);
    grad.addColorStop(1, i === 0 ? "#9e2436" : i === 2 ? "#1d4e7e" : "#cfdde2");
    ctx.beginPath();
    ctx.arc(HOUSE.x, HOUSE.y, HOUSE.rings[i], 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.globalAlpha = 0.94;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = "rgba(8,30,45,0.4)";
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(HOUSE.x, HOUSE.y, 7, 0, Math.PI * 2);
  ctx.fillStyle = "#12394f";
  ctx.fill();
  ctx.fillStyle = "rgba(255,214,120,0.95)";
  ctx.font = `900 13px ${FONT}`;
  ctx.textAlign = "center";
  ctx.fillText("BUTTON", HOUSE.x, HOUSE.y - HOUSE.rings[0] - 12);
  ctx.textAlign = "left";
}

function drawCracks(ctx, state) {
  const cracks = liveCracks(state.cracks);
  if (cracks.length === 0) return;
  ctx.save();
  roundRect(ctx, SHEET.left, SHEET.top, SHEET.right - SHEET.left, SHEET.bottom - SHEET.top, 26);
  ctx.clip();
  ctx.lineCap = "round";
  for (const pass of [{ width: 8, style: "rgba(90,220,255,0.22)" },
                      { width: 3.4, style: "rgba(190,245,255,0.9)" },
                      { width: 1.3, style: "rgba(255,255,255,0.98)" }]) {
    ctx.lineWidth = pass.width;
    ctx.strokeStyle = pass.style;
    for (const segment of cracks) {
      ctx.globalAlpha = clamp(segment.health, 0.15, 1);
      ctx.beginPath();
      ctx.moveTo(segment.x1, segment.y1);
      ctx.lineTo(segment.x2, segment.y2);
      ctx.stroke();
    }
  }
  // Fracture hearts glow where the web is densest.
  ctx.globalAlpha = 0.8;
  for (const segment of cracks) {
    ctx.fillStyle = "rgba(174,243,255,0.85)";
    ctx.beginPath();
    ctx.arc(segment.x1, segment.y1, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}

function drawTrail(ctx, state) {
  const stone = state.active;
  if (!stone || stone.trail.length < 2) return;
  ctx.save();
  ctx.lineCap = "round";
  for (let i = 1; i < stone.trail.length; i++) {
    const p = stone.trail[i - 1], q = stone.trail[i];
    ctx.strokeStyle = q.swept ? "rgba(120,240,255,0.85)" : "rgba(200,235,250,0.28)";
    ctx.lineWidth = q.swept ? 15 : 7;
    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke();
  }
  ctx.restore();
}

function drawReplay(ctx, state) {
  if (!state.replay.active || state.lastTrail.length < 2) return;
  const index = clamp(Math.floor(state.replay.t * (state.lastTrail.length - 1)),
    0, state.lastTrail.length - 1);
  ctx.save();
  ctx.setLineDash([4, 7]);
  ctx.strokeStyle = "rgba(255,214,120,0.8)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  state.lastTrail.forEach((point, i) => {
    if (i === 0) ctx.moveTo(point.x, point.y);
    else ctx.lineTo(point.x, point.y);
  });
  ctx.stroke();
  ctx.setLineDash([]);
  const point = state.lastTrail[index];
  ctx.globalAlpha = 0.75;
  drawStone(ctx, { team: 0, x: point.x, y: point.y, spin: 1 }, state);
  ctx.globalAlpha = 1;
  ctx.fillStyle = "#ffd678";
  ctx.font = `900 22px ${FONT}`;
  ctx.fillText("▶ REPLAY", clamp(point.x - 50, 120, 1060), Math.max(140, point.y - 44));
  ctx.restore();
}

function drawAim(ctx, state) {
  if (state.turn !== 0) return;
  const angle = state.aimAngle;
  const points = [];
  let x = HACK.x, y = HACK.y;
  let vx = Math.cos(angle) * state.aimPower, vy = Math.sin(angle) * state.aimPower;
  for (let i = 0; i < 220; i++) {
    const speed = Math.hypot(vx, vy);
    if (speed < 26) break;
    const ux = vx / speed, uy = vy / speed;
    const next = Math.max(0, speed - 118 / 30);
    const curl = state.aimSpin * 15.5 * clamp(240 / (speed + 90), 0.35, 1.5) / 30;
    vx = ux * next - uy * curl;
    vy = uy * next + ux * curl;
    x += vx / 30; y += vy / 30;
    points.push({ x, y });
    if (x > SHEET.right) break;
    if (state.stones.some((stone) => !stone.out &&
        Math.hypot(stone.x - x, stone.y - y) < STONE_RADIUS * 2)) break;
  }
  // How much live crack web does this line cross?
  let crossings = 0;
  for (const segment of liveCracks(state.cracks)) {
    if (points.some((point) => distanceToSegment(point.x, point.y, segment) < 26)) {
      crossings++;
    }
  }
  ctx.save();
  ctx.setLineDash([11, 9]);
  ctx.strokeStyle = crossings > 2 ? "rgba(255,150,120,0.95)" : "rgba(255,214,120,0.95)";
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(HACK.x, HACK.y);
  points.forEach((point, i) => { if (i % 3 === 0) ctx.lineTo(point.x, point.y); });
  ctx.stroke();
  ctx.setLineDash([]);
  const end = points[points.length - 1] || { x, y };
  ctx.beginPath(); ctx.arc(end.x, end.y, 13, 0, Math.PI * 2);
  ctx.strokeStyle = "#ffd678"; ctx.lineWidth = 3; ctx.stroke();
  ctx.beginPath(); ctx.arc(end.x, end.y, 3, 0, Math.PI * 2);
  ctx.fillStyle = "#ffd678"; ctx.fill();
  const shot = SHOT_TYPES.find((entry) => entry.id === state.shotType);
  ctx.font = `900 17px ${FONT}`;
  const labelX = clamp(end.x - 96, 130, 1010);
  const labelY = clamp(end.y - 58, 150, 580);
  ctx.fillStyle = "rgba(5,20,32,0.78)";
  roundRect(ctx, labelX - 10, labelY - 20, ctx.measureText(shot.name).width + 20, 28, 8);
  ctx.fill();
  ctx.fillStyle = "#ffe9b0";
  ctx.fillText(shot.name, labelX, labelY);
  if (crossings > 0) {
    const warn = `⚠ line crosses ${crossings} crack segments — sweep or re-aim`;
    ctx.font = `800 15px ${FONT}`;
    const warnX = clamp(end.x - 330, 380, 760);
    const warnY = SHEET.top + 92;
    ctx.fillStyle = "rgba(5,20,32,0.78)";
    roundRect(ctx, warnX - 12, warnY - 20, ctx.measureText(warn).width + 24, 29, 8);
    ctx.fill();
    ctx.fillStyle = "#ffb59d";
    ctx.fillText(warn, warnX, warnY);
  }
  if (state.aimPower > 600) {
    ctx.fillStyle = "#ffb59d";
    ctx.font = `900 16px ${FONT}`;
    ctx.fillText("HARD HIT WILL FRACTURE THE SHEET", 470, SHEET.top + 30);
  }
  ctx.restore();
}

export function drawStone(ctx, stone, state) {
  const team = TEAMS[stone.team];
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(stone.x + 5, stone.y + 8, STONE_RADIUS, STONE_RADIUS * 0.72, 0, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(0,0,0,0.45)";
  ctx.fill();
  const grad = ctx.createRadialGradient(stone.x - 6, stone.y - 7, 3, stone.x, stone.y, STONE_RADIUS + 2);
  grad.addColorStop(0, "#ffffff");
  grad.addColorStop(0.5, "#d3e2e9");
  grad.addColorStop(1, "#7e97a5");
  ctx.beginPath(); ctx.arc(stone.x, stone.y, STONE_RADIUS, 0, Math.PI * 2);
  ctx.fillStyle = grad; ctx.fill();
  ctx.strokeStyle = "rgba(10,35,50,0.6)"; ctx.lineWidth = 2; ctx.stroke();
  ctx.beginPath(); ctx.arc(stone.x, stone.y, STONE_RADIUS - 5.5, 0, Math.PI * 2);
  const cap = ctx.createRadialGradient(stone.x - 4, stone.y - 5, 2, stone.x, stone.y, STONE_RADIUS);
  cap.addColorStop(0, team.handle);
  cap.addColorStop(0.45, team.stone);
  cap.addColorStop(1, team.dark);
  ctx.fillStyle = cap; ctx.fill();
  ctx.strokeStyle = team.dark; ctx.lineWidth = 2; ctx.stroke();
  const turn = (stone.spin || 0) * 0.7 + (stone.x + stone.y) * 0.004;
  ctx.translate(stone.x, stone.y);
  ctx.rotate(turn);
  ctx.fillStyle = team.handle;
  roundRect(ctx, -9, -3.4, 18, 6.8, 3.4); ctx.fill();
  ctx.strokeStyle = team.dark; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.rotate(-turn);
  // Specular shine.
  ctx.beginPath();
  ctx.ellipse(-6, -8, 5.5, 3.2, -0.6, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  ctx.fill();
  ctx.restore();
  if (state && state.shotStone === stone) {
    const pulse = 0.5 + 0.5 * Math.sin(state.time * 4);
    ctx.beginPath();
    ctx.arc(stone.x, stone.y, STONE_RADIUS + 6 + pulse * 2, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(255,240,170,0.95)"; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.fillStyle = "#fff0aa";
    ctx.font = `900 12px ${FONT}`;
    ctx.textAlign = "center";
    ctx.fillText("SHOT", stone.x, stone.y - STONE_RADIUS - 13);
    ctx.textAlign = "left";
  }
}

function drawSweepers(ctx, state) {
  const stone = state.active;
  const speed = Math.hypot(stone.vx, stone.vy) || 1;
  const ux = stone.vx / speed, uy = stone.vy / speed;
  for (const side of [-1, 1]) {
    const bx = stone.x + ux * 36 - uy * side * 31;
    const by = stone.y + uy * 36 + ux * side * 31;
    const sway = state.sweeping ? Math.sin(state.time * 22 + side) * 9 : 0;
    ctx.save();
    ctx.strokeStyle = state.sweeping ? "#aef3ff" : "rgba(190,225,240,0.85)";
    ctx.lineWidth = 4;
    ctx.lineCap = "round";
    line(ctx, bx, by, stone.x + ux * 20 - uy * (side * 12 + sway), stone.y + uy * 20 + ux * (side * 12 + sway));
    // Brush head.
    ctx.fillStyle = state.sweeping ? "#aef3ff" : "#9fc9d8";
    ctx.beginPath();
    ctx.arc(stone.x + ux * 22 - uy * (side * 12 + sway),
      stone.y + uy * 22 + ux * (side * 12 + sway), 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath(); ctx.arc(bx, by - 14, 8.5, 0, Math.PI * 2);
    ctx.fillStyle = "#f2c79b"; ctx.fill();
    ctx.strokeStyle = TEAMS[stone.team].stone; ctx.lineWidth = 7;
    line(ctx, bx, by - 5, bx - ux * 8, by + 15);
    ctx.restore();
  }
  if (state.sweeping) {
    ctx.save();
    ctx.fillStyle = "#aef3ff";
    ctx.font = `900 36px ${FONT}`;
    ctx.textAlign = "center";
    ctx.shadowColor = "rgba(90,220,255,0.8)";
    ctx.shadowBlur = 16;
    ctx.fillText("SWEEP!", clamp(stone.x - 70, 190, 1020), Math.max(150, stone.y - 92));
    ctx.restore();
    ctx.textAlign = "left";
  }
}

function drawParticles(ctx, state) {
  ctx.save();
  for (const particle of state.particles) {
    ctx.globalAlpha = clamp(particle.life / (particle.maxLife || 1), 0, 1);
    ctx.fillStyle = particle.colour;
    ctx.beginPath();
    ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}

function drawHud(ctx, state) {
  ctx.fillStyle = "rgba(5,20,32,0.9)";
  ctx.fillRect(0, 0, VIEW.width, 76);
  ctx.fillStyle = "#ffd678";
  ctx.font = `900 33px ${FONT}`;
  ctx.fillText("SHATTERLINE", 24, 38);
  ctx.fillStyle = "#bfe9f7";
  ctx.font = `700 15px ${FONT}`;
  ctx.fillText("hard hits crack the ice", 26, 62);
  // Campaign pips.
  for (let i = 0; i < OPPONENTS.length; i++) {
    ctx.beginPath();
    ctx.arc(286 + i * 26, 28, 9, 0, Math.PI * 2);
    ctx.fillStyle = i < state.stage ? "#57e6c9"
      : i === state.stage ? OPPONENTS[i].stone : "rgba(255,255,255,0.18)";
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.6)"; ctx.lineWidth = 1.4; ctx.stroke();
  }
  ctx.fillStyle = "#8fc7da";
  ctx.font = `700 11px ${FONT}`;
  ctx.fillText("LADDER", 272, 56);
  const endLabel = state.end > 4 ? "EXTRA END" : `END ${state.end} OF 4`;
  ctx.fillStyle = "#ffffff";
  ctx.font = `900 29px ${FONT}`;
  ctx.textAlign = "center";
  ctx.fillText(`${endLabel}   YOU ${state.totals[0]} — ${state.totals[1]} ${TEAMS[1].name}`, 652, 36);
  ctx.font = `800 16px ${FONT}`;
  ctx.fillStyle = "#ffd678";
  ctx.fillText(`HAMMER: ${TEAMS[state.hammer].name}   ·   ${state.callout}`, 652, 62);
  ctx.textAlign = "left";
  drawScoreboard(ctx, state);
  drawIceMeter(ctx, state);
  drawShotMenu(ctx, state);
  drawStats(ctx, state);
}

function drawScoreboard(ctx, state) {
  const x = 1002, y = 8;
  ctx.fillStyle = "rgba(16,52,74,0.96)";
  roundRect(ctx, x, y, 262, 60, 10); ctx.fill();
  ctx.strokeStyle = "rgba(160,225,250,0.65)"; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.font = `800 14px ${FONT}`;
  ctx.fillStyle = "#bfe9f7";
  ctx.fillText("END", x + 12, y + 19);
  for (let e = 0; e < 4; e++) ctx.fillText(String(e + 1), x + 76 + e * 34, y + 19);
  ctx.fillText("TOT", x + 216, y + 19);
  ctx.font = `800 14px ${FONT}`;
  for (let team = 0; team < 2; team++) {
    const rowY = y + 37 + team * 17;
    ctx.fillStyle = TEAMS[team].stone;
    ctx.fillText(TEAMS[team].name, x + 12, rowY);
    ctx.fillStyle = "#ffffff";
    for (let e = 0; e < 4; e++) {
      const value = state.endScores[e] ? state.endScores[e][team] : "·";
      const current = e === state.end - 1 && state.phase !== "over";
      if (current) {
        ctx.fillStyle = "rgba(255,214,120,0.25)";
        roundRect(ctx, x + 70 + e * 34, rowY - 13, 24, 17, 4); ctx.fill();
        ctx.fillStyle = "#ffffff";
      }
      ctx.fillText(String(value), x + 76 + e * 34, rowY);
    }
    ctx.font = `900 16px ${FONT}`;
    ctx.fillText(String(state.totals[team]), x + 218, rowY);
    ctx.font = `800 14px ${FONT}`;
  }

}

function drawIceMeter(ctx, state) {
  const integrity = Math.round(iceIntegrity(state.cracks));
  const x = 24, y = 634;
  ctx.fillStyle = "rgba(5,20,32,0.82)";
  roundRect(ctx, x - 8, y - 20, 282, 78, 12); ctx.fill();
  ctx.fillStyle = "#bfe9f7";
  ctx.font = `800 15px ${FONT}`;
  ctx.fillText(`ICE INTEGRITY ${integrity}%`, x, y);
  ctx.fillStyle = "rgba(255,255,255,0.16)";
  roundRect(ctx, x, y + 7, 258, 12, 6); ctx.fill();
  ctx.fillStyle = integrity > 70 ? "#57e6c9" : integrity > 40 ? "#ffd678" : "#ff7a6b";
  if (integrity > 0) {
    roundRect(ctx, x, y + 7, Math.max(12, 258 * integrity / 100), 12, 6); ctx.fill();
  }
  ctx.fillStyle = "#8fc7da";
  ctx.font = `700 13px ${FONT}`;
  ctx.fillText(`${liveCracks(state.cracks).length} live crack segments · healed ${state.stats.cracksHealed}`, x, y + 40);
}

function drawShotMenu(ctx, state) {
  const x0 = 318, y = 626, w = 161, h = 72;
  for (let i = 0; i < SHOT_TYPES.length; i++) {
    const shot = SHOT_TYPES[i];
    const x = x0 + i * w;
    const selected = state.shotType === shot.id && state.phase === "aim" && state.turn === 0;
    ctx.fillStyle = selected ? "rgba(255,176,46,0.92)" : "rgba(5,20,32,0.86)";
    roundRect(ctx, x + 4, y, w - 8, h, 12); ctx.fill();
    ctx.strokeStyle = selected ? "#ffe1a1" : "rgba(160,225,250,0.45)";
    ctx.lineWidth = selected ? 2.5 : 1.4;
    roundRect(ctx, x + 4, y, w - 8, h, 12); ctx.stroke();
    ctx.fillStyle = selected ? "#3a2400" : "#ffffff";
    ctx.font = `900 18px ${FONT}`;
    ctx.textAlign = "center";
    ctx.fillText(`${shot.key} ${shot.name}`, x + w / 2, y + 26);
    ctx.font = `700 12px ${FONT}`;
    ctx.fillStyle = selected ? "#5a3c00" : "#9fd8e8";
    const lines = shot.id === "takeout"
      ? ["clear it — cracks", "the sheet"]
      : shot.id === "freeze"
        ? ["nestle on their", "shot stone"]
        : [shot.hint];
    lines.forEach((text, lineIndex) => {
      ctx.fillText(text, x + w / 2, y + 46 + lineIndex * 15);
    });
    ctx.textAlign = "left";
  }
  ctx.fillStyle = "rgba(232,247,252,0.92)";
  ctx.font = `700 13px ${FONT}`;
  ctx.textAlign = "center";
  if (state.phase === "aim" && state.turn === 0) {
    ctx.fillText(`mouse aims · wheel weight ${Math.round(state.aimPower)} · Q/E handle ${state.aimSpin < 0 ? "IN" : state.aimSpin > 0 ? "OUT" : "STRAIGHT"} · CLICK throws · H help · C ladder · P replay`,
      640, 714);
  } else if (state.phase === "sliding") {
    ctx.fillText(state.turn === 0
      ? "hold SPACE / mouse — sweep: farther, straighter, polish cracks shut"
      : `${TEAMS[1].name}'s stone running…`, 640, 714);
  } else {
    ctx.fillText("R restart · M mute · H help · C campaign ladder · hard take-outs fracture the ice", 640, 714);
  }
  ctx.textAlign = "left";
}

function drawStats(ctx, state) {
  const x = 978, y = 626;
  ctx.fillStyle = "rgba(5,20,32,0.86)";
  roundRect(ctx, x, y, 286, 72, 12); ctx.fill();
  ctx.strokeStyle = "rgba(160,225,250,0.4)"; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.fillStyle = "#ffd678";
  ctx.font = `900 13px ${FONT}`;
  ctx.fillText("MATCH STATS", x + 14, y + 20);
  ctx.fillStyle = "#e8f7fc";
  ctx.font = `700 13px ${FONT}`;
  const best = state.stats.bestDraw === null ? "—" : `${state.stats.bestDraw}px`;
  ctx.fillText(`shots ${state.stats.shots[0]}–${state.stats.shots[1]} · hard hits ${state.stats.takeoutHits}`, x + 14, y + 40);
  ctx.fillText(`cracks made ${state.stats.cracksMade} · healed ${state.stats.cracksHealed} · best draw ${best}`, x + 14, y + 59);
}

function drawBanner(ctx, state) {
  ctx.save();
  ctx.fillStyle = "rgba(5,20,32,0.82)";
  roundRect(ctx, 320, 282, 640, 140, 18); ctx.fill();
  ctx.strokeStyle = "#ffd678"; ctx.lineWidth = 3; ctx.stroke();
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffd678";
  ctx.font = `900 42px ${FONT}`;
  ctx.fillText(state.banner.title, 640, 342);
  ctx.fillStyle = "#e8f7fc";
  ctx.font = `700 19px ${FONT}`;
  ctx.fillText(state.banner.sub, 640, 382);
  ctx.restore();
  ctx.textAlign = "left";
}

function drawCampaign(ctx, state) {
  ctx.save();
  ctx.fillStyle = "rgba(4,16,26,0.88)";
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.fillStyle = "#ffd678";
  ctx.font = `900 44px ${FONT}`;
  ctx.textAlign = "center";
  ctx.fillText("THE SHATTERLINE LADDER", 640, 118);
  ctx.fillStyle = "#bfe9f7";
  ctx.font = `700 18px ${FONT}`;
  ctx.fillText("Three skips. Four ends each. The ice remembers every hard hit.", 640, 150);
  for (let i = 0; i < OPPONENTS.length; i++) {
    const rival = OPPONENTS[i];
    const x = 190 + i * 310, y = 196, w = 280, h = 330;
    const current = i === state.stage;
    const beaten = i < state.stage;
    ctx.fillStyle = current ? "rgba(255,214,120,0.16)" : "rgba(16,52,74,0.92)";
    roundRect(ctx, x, y, w, h, 18); ctx.fill();
    ctx.strokeStyle = current ? "#ffd678" : "rgba(160,225,250,0.45)";
    ctx.lineWidth = current ? 3.5 : 1.6;
    roundRect(ctx, x, y, w, h, 18); ctx.stroke();
    // Rival stone portrait.
    ctx.beginPath(); ctx.arc(x + w / 2, y + 82, 46, 0, Math.PI * 2);
    ctx.fillStyle = "#d3e2e9"; ctx.fill();
    ctx.beginPath(); ctx.arc(x + w / 2, y + 82, 34, 0, Math.PI * 2);
    ctx.fillStyle = rival.stone; ctx.fill();
    ctx.fillStyle = rival.handle;
    roundRect(ctx, x + w / 2 - 24, y + 74, 48, 16, 8); ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.font = `900 38px ${FONT}`;
    ctx.fillText(rival.name, x + w / 2, y + 178);
    ctx.fillStyle = "#ffd678";
    ctx.font = `800 16px ${FONT}`;
    ctx.fillText(rival.title, x + w / 2, y + 206);
    ctx.fillStyle = "#9fd8e8";
    ctx.font = `700 13px ${FONT}`;
    ctx.fillText(rival.venue, x + w / 2, y + 230);
    ctx.fillStyle = "#e8f7fc";
    ctx.font = `700 15px ${FONT}`;
    wrapText(ctx, rival.blurb, x + w / 2, y + 262, w - 44, 20);
    ctx.font = `900 17px ${FONT}`;
    ctx.fillStyle = beaten ? "#57e6c9" : current ? "#ffd678" : "#8fc7da";
    ctx.fillText(beaten ? "✓ BEATEN" : current ? "▶ YOU ARE HERE" : "LOCKED", x + w / 2, y + h - 24);
  }
  ctx.fillStyle = "#bfe9f7";
  ctx.font = `700 16px ${FONT}`;
  ctx.fillText("press C to close · win a match, then press N for the next skip", 640, 586);
  ctx.restore();
  ctx.textAlign = "left";
}

function drawHelp(ctx, state) {
  ctx.save();
  ctx.fillStyle = "rgba(4,16,26,0.9)";
  roundRect(ctx, 290, 120, 700, 470, 20); ctx.fill();
  ctx.strokeStyle = "#ffd678"; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = "#ffd678";
  ctx.font = `900 36px ${FONT}`;
  ctx.textAlign = "center";
  ctx.fillText("HOW SHATTERLINE WORKS", 640, 176);
  ctx.textAlign = "left";
  ctx.fillStyle = "#e8f7fc";
  ctx.font = `700 19px ${FONT}`;
  const lines = [
    "1–4  pick DRAW, GUARD, TAKEOUT or FREEZE",
    "Mouse aims (dashed line previews the curl),",
    "wheel / ↑↓ sets weight, Q/E sets the handle.",
    "CLICK throws. Hold SPACE while it runs to sweep:",
    "farther, straighter — and the brush polishes",
    "crack segments shut under your stone.",
    "",
    "Hard take-outs FRACTURE the sheet. The glowing",
    "web stays all end: unswept stones riding it are",
    "dragged and kicked off line. Heal it, route",
    "around it, or weaponise it against the rival.",
    "",
    "Closest stone to the button scores the end.",
    "P replay · C campaign ladder · R restart · M mute",
  ];
  lines.forEach((text, i) => ctx.fillText(text, 360, 224 + i * 27));
  ctx.restore();
}

function wrapText(ctx, text, cx, y, maxWidth, lineHeight) {
  const words = text.split(" ");
  let lineText = "";
  let row = 0;
  for (const word of words) {
    const trial = lineText ? `${lineText} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && lineText) {
      ctx.fillText(lineText, cx, y + row * lineHeight);
      row++;
      lineText = word;
    } else {
      lineText = trial;
    }
  }
  if (lineText) ctx.fillText(lineText, cx, y + row * lineHeight);
}

function line(ctx, x1, y1, x2, y2) {
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
