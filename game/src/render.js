// Canvas art and HUD: grass, kerbs, asphalt, skid marks, three distinct car
// silhouettes, the race HUD (position, lap, clock, speed, minimap), the car
// select menu and the results table. No images — everything is drawn.

import { CARS, KMH_PER_PX, LAPS, ROAD_HALF, TRACK_NAME, VIEW } from './config.js';
import { formatTime, standings } from './game.js';
import { cellHash, clamp, makeRng } from './random.js';
import { nearest, pointAt, track } from './track.js';

// Scenery placed once, kept clear of the asphalt.
const DECOR = (() => {
  const rng = makeRng(20261203);
  const items = [];
  let guard = 0;
  while (items.length < 240 && guard++ < 4000) {
    const x = 60 + rng() * 2480;
    const y = 60 + rng() * 1540;
    if (nearest(x, y, null).dist < ROAD_HALF + 62) continue;
    items.push({ x, y, r: 13 + rng() * 20, kind: rng() < 0.78 ? 'tree' : 'rock', tone: rng() });
  }
  return items;
})();

export function cardRect(i) {
  return { x: 90 + i * 380, y: 392, w: 340, h: 218 };
}
export function startRect() {
  return { x: VIEW.w / 2 - 170, y: 632, w: 340, h: 56 };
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

function trackPath(ctx) {
  const { samples } = track;
  ctx.beginPath();
  for (let i = 0; i < samples.length; i += 2) {
    const a = samples[i];
    if (i === 0) ctx.moveTo(a.x, a.y);
    else ctx.lineTo(a.x, a.y);
  }
  ctx.closePath();
}

function drawWorld(ctx, game) {
  const cam = game.camera;
  const shakeX = cam.shake ? (Math.random() - 0.5) * cam.shake : 0;
  const shakeY = cam.shake ? (Math.random() - 0.5) * cam.shake : 0;
  ctx.save();
  ctx.translate(VIEW.w / 2 - cam.x + shakeX, VIEW.h / 2 - cam.y + shakeY);

  const left = cam.x - VIEW.w / 2 - 80;
  const top = cam.y - VIEW.h / 2 - 80;
  ctx.fillStyle = '#4a7c3a';
  ctx.fillRect(left, top, VIEW.w + 160, VIEW.h + 160);
  // Mown stripes and speckle, stable in world space.
  for (let band = Math.floor(left / 180); band * 180 < left + VIEW.w + 160; band++) {
    if (band % 2 === 0) continue;
    ctx.fillStyle = 'rgba(255,255,240,0.05)';
    ctx.fillRect(band * 180, top, 180, VIEW.h + 160);
  }
  ctx.fillStyle = 'rgba(20,50,16,0.35)';
  const cell = 46;
  for (let ix = Math.floor(left / cell); ix * cell < left + VIEW.w + 160; ix++) {
    for (let iy = Math.floor(top / cell); iy * cell < top + VIEW.h + 160; iy++) {
      const h = cellHash(ix, iy);
      if (h < 0.55) continue;
      ctx.fillRect(ix * cell + h * 30, iy * cell + (h * 97) % 30, 5, 5);
    }
  }

  // Road: pale verge, red-white kerb ring, asphalt, edge lines, centre dashes.
  ctx.lineJoin = 'round';
  trackPath(ctx);
  ctx.strokeStyle = '#cbbf9d';
  ctx.lineWidth = ROAD_HALF * 2 + 30;
  ctx.stroke();
  trackPath(ctx);
  ctx.strokeStyle = '#b8433a';
  ctx.lineWidth = ROAD_HALF * 2 + 14;
  ctx.stroke();
  trackPath(ctx);
  ctx.strokeStyle = '#f2ede0';
  ctx.lineWidth = ROAD_HALF * 2 + 14;
  ctx.setLineDash([46, 46]);
  ctx.stroke();
  ctx.setLineDash([]);
  trackPath(ctx);
  ctx.strokeStyle = '#3c4048';
  ctx.lineWidth = ROAD_HALF * 2;
  ctx.stroke();
  trackPath(ctx);
  ctx.strokeStyle = 'rgba(255,255,255,0.20)';
  ctx.lineWidth = ROAD_HALF * 2 - 26;
  ctx.stroke();
  trackPath(ctx);
  ctx.strokeStyle = 'rgba(255,220,120,0.55)';
  ctx.lineWidth = 4;
  ctx.setLineDash([30, 42]);
  ctx.stroke();
  ctx.setLineDash([]);

  drawStartLine(ctx);
  drawDecor(ctx, left, top);

  // Skid marks left on the road.
  ctx.fillStyle = 'rgba(18,18,22,0.5)';
  for (const s of game.skids) {
    ctx.globalAlpha = clamp(s.life / 14, 0, 1) * 0.8;
    ctx.beginPath();
    ctx.arc(s.x, s.y, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  for (const car of game.cars) drawCar(ctx, car);

  for (const p of game.particles) {
    const a = clamp(p.life / p.maxLife, 0, 1);
    ctx.fillStyle = p.kind === 'smoke'
      ? `rgba(230,230,235,${0.35 * a})`
      : `rgba(176,148,102,${0.45 * a})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * (1.6 - a * 0.6), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawStartLine(ctx) {
  const p = pointAt(0);
  const cols = 10;
  const rows = 2;
  const cellW = (ROAD_HALF * 2) / cols;
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows; r++) {
      ctx.fillStyle = (c + r) % 2 === 0 ? '#f5f5f5' : '#191b1f';
      const along = (r - 0.5) * 15;
      const across = -ROAD_HALF + c * cellW;
      const x = p.x + p.tx * along + p.nx * across;
      const y = p.y + p.ty * along + p.ny * across;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.atan2(p.ty, p.tx));
      ctx.fillRect(0, 0, 15, cellW);
      ctx.restore();
    }
  }
  // Direction arrow just past the line.
  const a = pointAt(150);
  ctx.save();
  ctx.translate(a.x, a.y);
  ctx.rotate(Math.atan2(a.ty, a.tx));
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.beginPath();
  ctx.moveTo(26, 0);
  ctx.lineTo(-16, -20);
  ctx.lineTo(-6, 0);
  ctx.lineTo(-16, 20);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawDecor(ctx, left, top) {
  for (const d of DECOR) {
    if (d.x < left - 60 || d.x > left + VIEW.w + 220
      || d.y < top - 60 || d.y > top + VIEW.h + 220) continue;
    if (d.kind === 'tree') {
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath();
      ctx.ellipse(d.x + 6, d.y + 8, d.r, d.r * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = d.tone < 0.5 ? '#2e5d2a' : '#386b30';
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,220,0.14)';
      ctx.beginPath();
      ctx.arc(d.x - d.r * 0.32, d.y - d.r * 0.32, d.r * 0.55, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#8b8d90';
      ctx.beginPath();
      ctx.ellipse(d.x, d.y, d.r * 0.8, d.r * 0.55, d.tone * 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ctx.beginPath();
      ctx.ellipse(d.x - 4, d.y - 4, d.r * 0.4, d.r * 0.26, d.tone * 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// One car, top-down. Silhouette differs by model: rounded Comet, pointed
// Falcon with a tall wing, boxy Badger with a roof rack.
export function drawCarShape(ctx, carIndex, scale = 1) {
  const type = CARS[carIndex];
  ctx.save();
  ctx.scale(scale, scale);
  // Wheels
  ctx.fillStyle = '#15161a';
  for (const [wx, wy] of [[16, -17], [16, 13], [-18, -17], [-18, 13]]) {
    roundRect(ctx, wx - 6, wy, 13, 7, 2);
    ctx.fill();
  }
  // Body
  ctx.fillStyle = type.color;
  ctx.strokeStyle = type.dark;
  ctx.lineWidth = 2;
  ctx.beginPath();
  if (carIndex === 1) { // Falcon: long pointed nose
    ctx.moveTo(34, 0);
    ctx.lineTo(16, -13);
    ctx.lineTo(-24, -15);
    ctx.lineTo(-28, 0);
    ctx.lineTo(-24, 15);
    ctx.lineTo(16, 13);
  } else if (carIndex === 2) { // Badger: blunt and boxy
    ctx.moveTo(26, -14);
    ctx.lineTo(-26, -15);
    ctx.lineTo(-28, 15);
    ctx.lineTo(26, 14);
    ctx.lineTo(30, 0);
  } else { // Comet: rounded teardrop
    ctx.moveTo(30, 0);
    ctx.quadraticCurveTo(28, -15, 4, -16);
    ctx.lineTo(-20, -14);
    ctx.quadraticCurveTo(-29, 0, -20, 14);
    ctx.lineTo(4, 16);
    ctx.quadraticCurveTo(28, 15, 30, 0);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Cockpit
  ctx.fillStyle = '#20242e';
  roundRect(ctx, carIndex === 2 ? -16 : -12, -9, carIndex === 2 ? 30 : 24, 18, 6);
  ctx.fill();
  ctx.fillStyle = 'rgba(160,210,255,0.55)';
  roundRect(ctx, 2, -8, 8, 16, 3);
  ctx.fill();
  // Racing stripe and model details
  ctx.fillStyle = type.accent;
  ctx.fillRect(-26, -3, 56, 6);
  if (carIndex === 1) {
    ctx.fillStyle = type.dark;
    ctx.fillRect(-32, -19, 7, 38); // tall rear wing
  } else if (carIndex === 2) {
    ctx.strokeStyle = type.dark;
    ctx.lineWidth = 3;
    ctx.strokeRect(-14, -11, 26, 22); // roof rack
  } else {
    ctx.fillStyle = type.dark;
    ctx.fillRect(-28, -14, 5, 28); // low spoiler
  }
  // Headlights
  ctx.fillStyle = '#fff8cf';
  ctx.beginPath();
  ctx.arc(27, -9, 3, 0, Math.PI * 2);
  ctx.arc(27, 9, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawCar(ctx, car) {
  ctx.save();
  ctx.translate(car.x + 5, car.y + 7);
  ctx.rotate(car.heading);
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath();
  ctx.ellipse(0, 0, 32, 19, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.heading);
  drawCarShape(ctx, car.carIndex);
  ctx.restore();
  // Name plate, kept upright so it reads at a glance.
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const label = car.isPlayer ? 'YOU' : car.name.toUpperCase();
  const w = ctx.measureText(label).width + 14;
  ctx.fillStyle = car.isPlayer ? 'rgba(232,177,58,0.92)' : 'rgba(16,18,24,0.72)';
  roundRect(ctx, car.x - w / 2, car.y - 52, w, 19, 6);
  ctx.fill();
  ctx.fillStyle = car.isPlayer ? '#241a04' : '#f2f2f2';
  ctx.fillText(label, car.x, car.y - 38);
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(13,16,22,0.78)';
  roundRect(ctx, x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function drawMinimap(ctx, game) {
  const box = { x: VIEW.w - 268, y: 18, w: 250, h: 168 };
  panel(ctx, box.x, box.y, box.w, box.h);
  const scale = Math.min((box.w - 24) / 2600, (box.h - 24) / 1700);
  const ox = box.x + 12;
  const oy = box.y + 12;
  ctx.beginPath();
  const { samples } = track;
  for (let i = 0; i < samples.length; i += 6) {
    const x = ox + samples[i].x * scale;
    const y = oy + samples[i].y * scale;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.strokeStyle = '#e8e4d8';
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.stroke();
  for (const car of game.cars) {
    ctx.fillStyle = car.isPlayer ? '#ffd23e' : CARS[car.carIndex].color;
    ctx.strokeStyle = '#101216';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(ox + car.x * scale, oy + car.y * scale, car.isPlayer ? 6 : 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}

function drawHud(ctx, game) {
  const player = game.player;
  if (!player) return;
  ctx.textAlign = 'left';
  // Position and lap, top left.
  panel(ctx, 18, 18, 236, 104);
  ctx.fillStyle = '#ffd23e';
  ctx.font = '800 44px system-ui, sans-serif';
  ctx.fillText(`P${player.position}`, 34, 66);
  ctx.fillStyle = '#f2f2f2';
  ctx.font = '700 24px system-ui, sans-serif';
  ctx.fillText(`LAP ${Math.min(player.lap, LAPS)}/${LAPS}`, 118, 62);
  ctx.font = '500 15px system-ui, sans-serif';
  ctx.fillStyle = '#c9ced8';
  ctx.fillText(TRACK_NAME, 34, 98);

  // Race clock and lap times, top centre.
  panel(ctx, VIEW.w / 2 - 150, 18, 300, 86);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f2f2f2';
  ctx.font = '800 34px ui-monospace, monospace';
  ctx.fillText(formatTime(game.time), VIEW.w / 2, 56);
  ctx.font = '500 15px ui-monospace, monospace';
  ctx.fillStyle = '#c9ced8';
  ctx.fillText(
    `LAST ${formatTime(player.lastLap)}   BEST ${formatTime(player.bestLap)}`,
    VIEW.w / 2, 84);

  drawMinimap(ctx, game);

  // Speed readout with bar, bottom right.
  const kmh = Math.round(Math.abs(player.forwardSpeed) * KMH_PER_PX);
  panel(ctx, VIEW.w - 268, VIEW.h - 128, 250, 110);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#f2f2f2';
  ctx.font = '800 58px system-ui, sans-serif';
  ctx.fillText(String(kmh), VIEW.w - 92, VIEW.h - 58);
  ctx.font = '700 20px system-ui, sans-serif';
  ctx.fillStyle = '#ffd23e';
  ctx.fillText('km/h', VIEW.w - 36, VIEW.h - 58);
  const ratio = clamp(Math.abs(player.forwardSpeed) / player.type.top, 0, 1);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  roundRect(ctx, VIEW.w - 248, VIEW.h - 42, 210, 12, 6);
  ctx.fill();
  ctx.fillStyle = ratio > 0.88 ? '#e4572e' : '#ffd23e';
  if (ratio > 0.01) {
    roundRect(ctx, VIEW.w - 248, VIEW.h - 42, 210 * ratio, 12, 6);
    ctx.fill();
  }

  // Controls hint, bottom left.
  ctx.textAlign = 'left';
  ctx.font = '500 15px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(240,244,248,0.85)';
  ctx.fillText('WASD / arrows drive · Space drift · P pause · R restart · M mute', 22, VIEW.h - 22);

  if (player.wrongWay && game.mode === 'racing') {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ff5a4e';
    ctx.font = '800 40px system-ui, sans-serif';
    ctx.fillText('WRONG WAY!', VIEW.w / 2, 168);
  }
  if (game.messageT > 0 && game.message) {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd23e';
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.lineWidth = 6;
    ctx.font = '900 64px system-ui, sans-serif';
    ctx.strokeText(game.message, VIEW.w / 2, 210);
    ctx.fillText(game.message, VIEW.w / 2, 210);
  }
  if (game.paused) {
    ctx.fillStyle = 'rgba(8,10,14,0.55)';
    ctx.fillRect(0, 0, VIEW.w, VIEW.h);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f2f2f2';
    ctx.font = '900 56px system-ui, sans-serif';
    ctx.fillText('PAUSED', VIEW.w / 2, VIEW.h / 2);
    ctx.font = '500 20px system-ui, sans-serif';
    ctx.fillText('P to resume · R to restart · Esc for menu', VIEW.w / 2, VIEW.h / 2 + 42);
  }
}

function drawCountdown(ctx, game) {
  const lit = game.mode === 'countdown'
    ? clamp(4 - Math.ceil(game.countdown), 0, 3)
    : 3;
  panel(ctx, VIEW.w / 2 - 150, 128, 300, 92);
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = i < lit ? '#e23b30' : 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.arc(VIEW.w / 2 - 80 + i * 80, 174, 27, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f2f2f2';
  ctx.font = '700 19px system-ui, sans-serif';
  ctx.fillText('Get ready…', VIEW.w / 2, 252);
}

function drawMenu(ctx, game) {
  // Dimmed circuit behind the menu, seen from above the whole track.
  ctx.fillStyle = '#33512c';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.save();
  const scale = 0.21;
  ctx.translate(VIEW.w / 2 - 1300 * scale, 188 - 820 * scale);
  ctx.scale(scale, scale);
  trackPath(ctx);
  ctx.strokeStyle = 'rgba(20,24,30,0.85)';
  ctx.lineWidth = ROAD_HALF * 2 + 26;
  ctx.lineJoin = 'round';
  ctx.stroke();
  trackPath(ctx);
  ctx.strokeStyle = '#454b56';
  ctx.lineWidth = ROAD_HALF * 2;
  ctx.stroke();
  const start = pointAt(0);
  ctx.fillStyle = '#ffd23e';
  ctx.beginPath();
  ctx.arc(start.x, start.y, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = 'rgba(10,14,18,0.42)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23e';
  ctx.font = '900 68px system-ui, sans-serif';
  ctx.fillText('EMBER RIDGE', VIEW.w / 2, 104);
  ctx.fillStyle = '#f2f2f2';
  ctx.font = '900 44px system-ui, sans-serif';
  ctx.fillText('GRAND PRIX', VIEW.w / 2, 152);
  ctx.font = '500 20px system-ui, sans-serif';
  ctx.fillStyle = '#d7dce6';
  ctx.fillText(`${LAPS} laps · 4 cars · pick your machine (1 / 2 / 3 or click)`,
    VIEW.w / 2, 190);

  CARS.forEach((car, i) => {
    const r = cardRect(i);
    const chosen = game.selected === i;
    ctx.fillStyle = chosen ? 'rgba(255,210,62,0.20)' : 'rgba(13,16,22,0.82)';
    roundRect(ctx, r.x, r.y, r.w, r.h, 16);
    ctx.fill();
    ctx.strokeStyle = chosen ? '#ffd23e' : 'rgba(255,255,255,0.22)';
    ctx.lineWidth = chosen ? 4 : 1.5;
    ctx.stroke();
    ctx.save();
    ctx.translate(r.x + r.w / 2, r.y + 62);
    drawCarShape(ctx, i, 1.7);
    ctx.restore();
    ctx.fillStyle = '#f2f2f2';
    ctx.font = '800 27px system-ui, sans-serif';
    ctx.fillText(`${i + 1}. ${car.name}`, r.x + r.w / 2, r.y + 126);
    ctx.font = '500 16px system-ui, sans-serif';
    ctx.fillStyle = '#c9ced8';
    ctx.fillText(car.tag, r.x + r.w / 2, r.y + 150);
    const labels = ['SPEED', 'POWER', 'GRIP'];
    labels.forEach((label, k) => {
      const y = r.y + 166 + k * 17;
      ctx.textAlign = 'left';
      ctx.font = '700 12px system-ui, sans-serif';
      ctx.fillStyle = '#9aa3b2';
      ctx.fillText(label, r.x + 28, y + 4);
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      roundRect(ctx, r.x + 92, y - 6, 210, 9, 4);
      ctx.fill();
      ctx.fillStyle = car.color;
      roundRect(ctx, r.x + 92, y - 6, 210 * car.stats[k], 9, 4);
      ctx.fill();
      ctx.textAlign = 'center';
    });
  });

  const s = startRect();
  ctx.fillStyle = '#e4572e';
  roundRect(ctx, s.x, s.y, s.w, s.h, 14);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 27px system-ui, sans-serif';
  ctx.fillText('START RACE  ⏎', VIEW.w / 2, s.y + 38);
}

function drawResults(ctx, game) {
  ctx.fillStyle = 'rgba(8,10,14,0.62)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  const box = { x: VIEW.w / 2 - 360, y: 120, w: 720, h: 430 };
  panel(ctx, box.x, box.y, box.w, box.h);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23e';
  ctx.font = '900 46px system-ui, sans-serif';
  ctx.fillText('RACE RESULTS', VIEW.w / 2, box.y + 66);
  ctx.fillStyle = '#c9ced8';
  ctx.font = '500 18px system-ui, sans-serif';
  ctx.fillText(`${TRACK_NAME} · ${LAPS} laps`, VIEW.w / 2, box.y + 96);

  const rows = standings(game);
  rows.forEach((car, i) => {
    const y = box.y + 152 + i * 58;
    if (car.isPlayer) {
      ctx.fillStyle = 'rgba(255,210,62,0.16)';
      roundRect(ctx, box.x + 28, y - 34, box.w - 56, 48, 10);
      ctx.fill();
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = i === 0 ? '#ffd23e' : '#f2f2f2';
    ctx.font = '800 28px system-ui, sans-serif';
    ctx.fillText(`${i + 1}`, box.x + 52, y);
    ctx.save();
    ctx.translate(box.x + 118, y - 9);
    drawCarShape(ctx, car.carIndex, 0.85);
    ctx.restore();
    ctx.fillStyle = '#f2f2f2';
    ctx.font = '700 25px system-ui, sans-serif';
    ctx.fillText(car.name, box.x + 168, y);
    ctx.font = '500 17px system-ui, sans-serif';
    ctx.fillStyle = '#9aa3b2';
    ctx.fillText(CARS[car.carIndex].name, box.x + 168, y + 24);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#f2f2f2';
    ctx.font = '700 24px ui-monospace, monospace';
    ctx.fillText(car.finished ? formatTime(car.finishTime) : 'DNF', box.x + box.w - 48, y);
    ctx.font = '500 16px ui-monospace, monospace';
    ctx.fillStyle = '#9aa3b2';
    ctx.fillText(`best ${formatTime(car.bestLap)}`, box.x + box.w - 48, y + 24);
  });

  ctx.textAlign = 'center';
  ctx.fillStyle = '#d7dce6';
  ctx.font = '600 20px system-ui, sans-serif';
  ctx.fillText('Enter — race again · Esc — menu', VIEW.w / 2, box.y + box.h - 30);
}

export function draw(ctx, game) {
  if (game.mode === 'menu') {
    drawMenu(ctx, game);
    return;
  }
  drawWorld(ctx, game);
  drawHud(ctx, game);
  if (game.mode === 'countdown') drawCountdown(ctx, game);
  if (game.mode === 'finished') drawResults(ctx, game);
}
