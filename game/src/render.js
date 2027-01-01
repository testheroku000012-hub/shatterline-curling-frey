// Top-down rendering: dark pebbled sheet, glowing fracture web, house,
// stones with handles, two sweepers and a glossy brush trail, full HUD.
import { HACK, HOUSE, SHEET, STONE_RADIUS, TEAMS, VIEW, clamp } from "./config.js";
import { iceIntegrity, liveCracks } from "./cracks.js";

let pebblePattern = null;

function makePebble(ctx) {
  const tile = document.createElement("canvas");
  tile.width = 140; tile.height = 140;
  const t = tile.getContext("2d");
  t.fillStyle = "#12394f";
  t.fillRect(0, 0, 140, 140);
  let seed = 1234567;
  const rand = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  for (let i = 0; i < 900; i++) {
    const x = rand() * 140, y = rand() * 140, r = 0.6 + rand() * 1.7;
    t.fillStyle = rand() > 0.5 ? "rgba(190,230,245,0.16)" : "rgba(6,24,36,0.25)";
    t.beginPath(); t.arc(x, y, r, 0, Math.PI * 2); t.fill();
  }
  pebblePattern = ctx.createPattern(tile, "repeat");
}

export function drawGame(ctx, state) {
  if (!pebblePattern) makePebble(ctx);
  drawBackdrop(ctx);
  drawSheet(ctx, state);
  drawHouse(ctx);
  drawCracks(ctx, state);
  drawTrail(ctx, state);
  if (state.phase === "aim") drawAim(ctx, state);
  for (const stone of state.stones) if (!stone.out) drawStone(ctx, stone, state);
  if (state.phase === "sliding" && state.active && !state.active.out) {
    drawSweepers(ctx, state);
  }
  drawHud(ctx, state);
  if (state.banner) drawBanner(ctx, state);
}

function drawBackdrop(ctx) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  grad.addColorStop(0, "#07141d");
  grad.addColorStop(1, "#0a2436");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // Rink boards and a dim crowd band.
  ctx.fillStyle = "#0e2c40";
  ctx.fillRect(0, 78, VIEW.width, 18);
  ctx.fillRect(0, 624, VIEW.width, 18);
  let seed = 987654;
  const rand = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  for (let i = 0; i < 260; i++) {
    ctx.fillStyle = `rgba(${120 + rand() * 110},${150 + rand() * 80},${170 + rand() * 70},0.5)`;
    ctx.beginPath();
    ctx.arc(rand() * VIEW.width, 646 + rand() * 62, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawSheet(ctx, state) {
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.55)";
  ctx.shadowBlur = 26;
  ctx.fillStyle = pebblePattern;
  roundRect(ctx, SHEET.left, SHEET.top, SHEET.right - SHEET.left, SHEET.bottom - SHEET.top, 26);
  ctx.fill();
  ctx.restore();
  const sheen = ctx.createLinearGradient(SHEET.left, SHEET.top, SHEET.right, SHEET.bottom);
  sheen.addColorStop(0, "rgba(160,220,245,0.14)");
  sheen.addColorStop(0.5, "rgba(160,220,245,0.02)");
  sheen.addColorStop(1, "rgba(10,40,60,0.18)");
  ctx.fillStyle = sheen;
  roundRect(ctx, SHEET.left, SHEET.top, SHEET.right - SHEET.left, SHEET.bottom - SHEET.top, 26);
  ctx.fill();
  ctx.strokeStyle = "rgba(190,235,250,0.75)";
  ctx.lineWidth = 3;
  roundRect(ctx, SHEET.left, SHEET.top, SHEET.right - SHEET.left, SHEET.bottom - SHEET.top, 26);
  ctx.stroke();
  // Hog lines, centre line and the hack.
  ctx.strokeStyle = "rgba(220,245,255,0.4)";
  ctx.lineWidth = 2;
  line(ctx, 330, SHEET.top + 8, 330, SHEET.bottom - 8);
  line(ctx, HOUSE.x, SHEET.top + 8, HOUSE.x, SHEET.bottom - 8);
  line(ctx, SHEET.left + 14, HOUSE.y, SHEET.right - 14, HOUSE.y);
  ctx.fillStyle = "#d9f2fb";
  ctx.fillRect(HACK.x - 22, HACK.y - 5, 30, 10);
  ctx.fillStyle = "rgba(220,245,255,0.65)";
  ctx.font = "700 15px Trebuchet MS, Verdana, sans-serif";
  ctx.fillText("HOG LINE", 338, SHEET.top + 30);
  if (state.phase === "aim" && state.turn === 0) {
    ctx.fillStyle = "rgba(255,214,120,0.9)";
    ctx.fillText("YOUR STONE", HACK.x - 34, HACK.y - 34);
  }
}

function drawHouse(ctx) {
  const colours = ["#c93b4a", "#eef6f8", "#2b6cb0", "#eef6f8"];
  for (let i = 0; i < HOUSE.rings.length; i++) {
    ctx.beginPath();
    ctx.arc(HOUSE.x, HOUSE.y, HOUSE.rings[i], 0, Math.PI * 2);
    ctx.fillStyle = colours[i];
    ctx.globalAlpha = i === 1 || i === 3 ? 0.92 : 0.88;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = "rgba(8,30,45,0.35)";
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(HOUSE.x, HOUSE.y, 7, 0, Math.PI * 2);
  ctx.fillStyle = "#12394f";
  ctx.fill();
}

function drawCracks(ctx, state) {
  const cracks = liveCracks(state.cracks);
  if (cracks.length === 0) return;
  ctx.save();
  ctx.lineCap = "round";
  for (const pass of [{ width: 7, style: "rgba(90,220,255,0.20)" },
                      { width: 3, style: "rgba(190,245,255,0.85)" },
                      { width: 1.2, style: "rgba(255,255,255,0.95)" }]) {
    ctx.lineWidth = pass.width;
    ctx.strokeStyle = pass.style;
    ctx.beginPath();
    for (const segment of cracks) {
      ctx.globalAlpha = clamp(segment.health, 0.15, 1);
      ctx.moveTo(segment.x1, segment.y1);
      ctx.lineTo(segment.x2, segment.y2);
    }
    ctx.stroke();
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

function drawAim(ctx, state) {
  if (state.turn !== 0) return;
  const angle = state.aimAngle;
  ctx.save();
  ctx.setLineDash([10, 9]);
  ctx.strokeStyle = "rgba(255,214,120,0.95)";
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(HACK.x, HACK.y);
  // Preview the curl: integrate a ghost line with the chosen handle.
  let x = HACK.x, y = HACK.y;
  let vx = Math.cos(angle) * state.aimPower, vy = Math.sin(angle) * state.aimPower;
  for (let i = 0; i < 150; i++) {
    const speed = Math.hypot(vx, vy);
    if (speed < 30) break;
    const ux = vx / speed, uy = vy / speed;
    const next = Math.max(0, speed - 118 / 30);
    vx = ux * next - uy * state.aimSpin * 15.5 * clamp(240 / (speed + 90), 0.35, 1.5) / 30;
    vy = uy * next + ux * state.aimSpin * 15.5 * clamp(240 / (speed + 90), 0.35, 1.5) / 30;
    x += vx / 30; y += vy / 30;
    if (i % 3 === 0) ctx.lineTo(x, y);
    if (x > SHEET.right) break;
  }
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath(); ctx.arc(x, y, 12, 0, Math.PI * 2);
  ctx.strokeStyle = "#ffd678"; ctx.lineWidth = 3; ctx.stroke();
  ctx.restore();
}

export function drawStone(ctx, stone, state) {
  const team = TEAMS[stone.team];
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(stone.x + 4, stone.y + 7, STONE_RADIUS, STONE_RADIUS * 0.72, 0, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(0,0,0,0.4)";
  ctx.fill();
  const grad = ctx.createRadialGradient(stone.x - 6, stone.y - 7, 3, stone.x, stone.y, STONE_RADIUS + 2);
  grad.addColorStop(0, "#f4f8fa");
  grad.addColorStop(0.55, "#c7d5dc");
  grad.addColorStop(1, "#7e97a5");
  ctx.beginPath(); ctx.arc(stone.x, stone.y, STONE_RADIUS, 0, Math.PI * 2);
  ctx.fillStyle = grad; ctx.fill();
  ctx.strokeStyle = "rgba(10,35,50,0.55)"; ctx.lineWidth = 2; ctx.stroke();
  ctx.beginPath(); ctx.arc(stone.x, stone.y, STONE_RADIUS - 5.5, 0, Math.PI * 2);
  ctx.fillStyle = team.stone; ctx.fill();
  ctx.strokeStyle = team.dark; ctx.lineWidth = 2; ctx.stroke();
  // Handle, turned by the stone's handle spin.
  const turn = (stone.spin || 0) * 0.7 + (stone.x + stone.y) * 0.004;
  ctx.translate(stone.x, stone.y);
  ctx.rotate(turn);
  ctx.fillStyle = team.handle;
  roundRect(ctx, -9, -3.4, 18, 6.8, 3.4); ctx.fill();
  ctx.strokeStyle = team.dark; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.restore();
  if (state && state.shotStone === stone) {
    ctx.beginPath(); ctx.arc(stone.x, stone.y, STONE_RADIUS + 6, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(255,240,170,0.95)"; ctx.lineWidth = 2.5; ctx.stroke();
  }
}

function drawSweepers(ctx, state) {
  const stone = state.active;
  const speed = Math.hypot(stone.vx, stone.vy) || 1;
  const ux = stone.vx / speed, uy = stone.vy / speed;
  for (const side of [-1, 1]) {
    const bx = stone.x + ux * 34 - uy * side * 30;
    const by = stone.y + uy * 34 + ux * side * 30;
    const sway = state.sweeping ? Math.sin(state.time * 22 + side) * 9 : 0;
    ctx.save();
    ctx.strokeStyle = state.sweeping ? "#aef3ff" : "rgba(190,225,240,0.8)";
    ctx.lineWidth = 4;
    ctx.lineCap = "round";
    line(ctx, bx, by, stone.x + ux * 20 - uy * (side * 12 + sway), stone.y + uy * 20 + ux * (side * 12 + sway));
    ctx.beginPath(); ctx.arc(bx, by - 13, 8, 0, Math.PI * 2);
    ctx.fillStyle = "#f2c79b"; ctx.fill();
    ctx.strokeStyle = TEAMS[stone.team].stone; ctx.lineWidth = 6;
    line(ctx, bx, by - 5, bx - ux * 8, by + 14);
    ctx.restore();
  }
  if (state.sweeping) {
    ctx.fillStyle = "#aef3ff";
    ctx.font = "900 34px Trebuchet MS, Verdana, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("SWEEP!", clamp(stone.x, 180, 1100), Math.max(140, stone.y - 74));
    ctx.textAlign = "left";
  }
}

function drawHud(ctx, state) {
  ctx.fillStyle = "rgba(5,20,32,0.88)";
  ctx.fillRect(0, 0, VIEW.width, 78);
  ctx.fillStyle = "#ffd678";
  ctx.font = "900 34px Trebuchet MS, Verdana, sans-serif";
  ctx.fillText("SHATTERLINE", 26, 40);
  ctx.fillStyle = "#bfe9f7";
  ctx.font = "700 16px Trebuchet MS, Verdana, sans-serif";
  ctx.fillText("hard hits crack the ice", 28, 64);
  const endLabel = state.end > 4 ? `EXTRA END` : `END ${state.end} OF 4`;
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 30px Trebuchet MS, Verdana, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(`${endLabel}   YOU ${state.totals[0]} — ${state.totals[1]} RIVAL`, 660, 38);
  ctx.font = "800 18px Trebuchet MS, Verdana, sans-serif";
  ctx.fillStyle = "#ffd678";
  ctx.fillText(`HAMMER: ${TEAMS[state.hammer].name}   ·   ${state.callout}`, 660, 64);
  ctx.textAlign = "left";
  drawScoreboard(ctx, state);
  drawIceMeter(ctx, state);
  drawControls(ctx, state);
}

function drawScoreboard(ctx, state) {
  const x = 1006, y = 10;
  ctx.fillStyle = "rgba(16,52,74,0.95)";
  roundRect(ctx, x, y, 252, 58, 10); ctx.fill();
  ctx.strokeStyle = "rgba(160,225,250,0.6)"; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.font = "800 15px Trebuchet MS, Verdana, sans-serif";
  ctx.fillStyle = "#bfe9f7";
  ctx.fillText("END", x + 12, y + 20);
  for (let e = 0; e < 4; e++) ctx.fillText(String(e + 1), x + 74 + e * 34, y + 20);
  ctx.fillText("TOT", x + 212, y + 20);
  ctx.font = "800 14px Trebuchet MS, Verdana, sans-serif";
  for (let team = 0; team < 2; team++) {
    const rowY = y + 38 + team * 17;
    ctx.fillStyle = TEAMS[team].stone;
    ctx.fillText(TEAMS[team].name, x + 12, rowY);
    ctx.fillStyle = "#ffffff";
    for (let e = 0; e < 4; e++) {
      const value = state.endScores[e] ? state.endScores[e][team] : "·";
      ctx.fillText(String(value), x + 74 + e * 34, rowY);
    }
    ctx.fillText(String(state.totals[team]), x + 214, rowY);
  }
  // Stones left this end, as pips along the sheet's top edge.
  for (let team = 0; team < 2; team++) {
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.arc(150 + team * 170 + i * 24, 92, 7, 0, Math.PI * 2);
      ctx.fillStyle = i < state.stonesLeft[team] ? TEAMS[team].stone : "rgba(255,255,255,0.16)";
      ctx.fill();
      ctx.strokeStyle = "rgba(8,30,45,0.5)"; ctx.lineWidth = 1.2; ctx.stroke();
    }
  }
  ctx.fillStyle = "#bfe9f7";
  ctx.font = "700 11px Trebuchet MS, Verdana, sans-serif";
  ctx.fillText("STONES LEFT", 150, 84);
}

function drawIceMeter(ctx, state) {
  const integrity = Math.round(iceIntegrity(state.cracks));
  const x = 26, y = 632;
  ctx.fillStyle = "#bfe9f7";
  ctx.font = "800 15px Trebuchet MS, Verdana, sans-serif";
  ctx.fillText(`ICE INTEGRITY ${integrity}%`, x, y);
  ctx.fillStyle = "rgba(255,255,255,0.16)";
  roundRect(ctx, x, y + 7, 210, 12, 6); ctx.fill();
  ctx.fillStyle = integrity > 70 ? "#57e6c9" : integrity > 40 ? "#ffd678" : "#ff7a6b";
  roundRect(ctx, x, y + 7, 210 * integrity / 100, 12, 6); ctx.fill();
  ctx.fillStyle = "#8fc7da";
  ctx.font = "700 13px Trebuchet MS, Verdana, sans-serif";
  ctx.fillText(`${liveCracks(state.cracks).length} crack segments on the sheet`, x, y + 38);
}

function drawControls(ctx, state) {
  ctx.fillStyle = "rgba(5,20,32,0.82)";
  roundRect(ctx, 330, 626, 620, 66, 12); ctx.fill();
  ctx.fillStyle = "#e8f7fc";
  ctx.font = "700 16px Trebuchet MS, Verdana, sans-serif";
  ctx.textAlign = "center";
  if (state.phase === "aim" && state.turn === 0) {
    ctx.fillText("Mouse aims · wheel / ↑↓ weight · Q/E handle · CLICK throws", 640, 652);
    ctx.fillStyle = "#ffd678";
    ctx.fillText(`WEIGHT ${Math.round(state.aimPower)}   HANDLE ${state.aimSpin < 0 ? "IN-TURN" : state.aimSpin > 0 ? "OUT-TURN" : "STRAIGHT"}`, 640, 678);
  } else if (state.phase === "sliding") {
    ctx.fillText(state.turn === 0 ? "Hold SPACE / mouse — sweep: farther, straighter, polish cracks" : "Rival stone running…", 640, 652);
    ctx.fillStyle = "#ffd678";
    ctx.fillText(state.sweeping ? "SWEEPING — cracks healing under the brush" : "unswept cracks drag and kick the stone", 640, 678);
  } else {
    ctx.fillText("R restarts the match · M mutes · hard take-outs fracture the ice", 640, 652);
    ctx.fillStyle = "#ffd678";
    ctx.fillText(state.callout, 640, 678);
  }
  ctx.textAlign = "left";
}

function drawBanner(ctx, state) {
  ctx.save();
  ctx.fillStyle = "rgba(5,20,32,0.78)";
  roundRect(ctx, 340, 286, 600, 132, 18); ctx.fill();
  ctx.strokeStyle = "#ffd678"; ctx.lineWidth = 3; ctx.stroke();
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffd678";
  ctx.font = "900 40px Trebuchet MS, Verdana, sans-serif";
  ctx.fillText(state.banner.title, 640, 342);
  ctx.fillStyle = "#e8f7fc";
  ctx.font = "700 20px Trebuchet MS, Verdana, sans-serif";
  ctx.fillText(state.banner.sub, 640, 380);
  ctx.restore();
  ctx.textAlign = "left";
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
