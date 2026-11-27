// hud.js — the lit instrument HUD: altitude / speed / heading / vertical speed,
// fuel, rings, timer, score, throttle and flaps/gear/camera state, the minimap
// strip with islands, runway and rings, plus toasts, banners and menu screens.
import { RING_COURSE, RUNWAY, coastXAt } from './world.js';

const $ = (id) => document.getElementById(id);

function formatTime(seconds) {
  const m = Math.floor(seconds / 60), s = Math.floor(seconds % 60);
  return m + ':' + String(s).padStart(2, '0');
}

function headingDegrees(heading) {
  const deg = ((-heading * 180) / Math.PI) % 360;
  return String(Math.round((deg + 360) % 360)).padStart(3, '0') + '°';
}

export function updateHud(state, cameraMode) {
  $('hud-speed').textContent = Math.round(state.speed * 1.94);
  $('hud-alt').textContent = Math.round(Math.max(0, state.y * 3.28));
  $('hud-hdg').textContent = headingDegrees(state.heading);
  $('hud-vs').textContent = Math.round(state.verticalSpeed * 60);
  $('hud-rings').textContent = 'Rings ' + state.ringsPassed + ' / 8';
  $('hud-time').textContent = formatTime(state.elapsed);
  $('hud-score').textContent = state.score;
  $('hud-fuel').textContent = Math.round(state.fuel) + '%';
  $('hud-thr').textContent = Math.round(state.throttle * 100) + '%';
  $('hud-flaps').textContent = state.flaps ? 'DOWN' : 'UP';
  $('hud-gear').textContent = state.gearDown ? 'DOWN' : 'UP';
  $('hud-cam').textContent = cameraMode === 'cockpit' ? 'COCKPIT' : 'CHASE';
  $('fuelfill').style.width = Math.max(0, state.fuel) + '%';
  $('fuelfill').style.background = state.fuel < 25
    ? 'linear-gradient(90deg,#ff3c2e,#ff7a3c)' : 'linear-gradient(90deg,#ffb35c,#ffd76a)';
  $('thrfill').style.width = Math.round(state.throttle * 100) + '%';
  $('damage').textContent = state.damage > 0
    ? 'DAMAGE ' + Math.round(state.damage) + '%' + (state.damage > 60 ? ' — FLY GENTLY' : '') : '';
  drawMinimap(state);
}

const MAP_W = 220, MAP_H = 140;
function drawMinimap(state) {
  const canvas = $('minimap');
  const ctx = canvas.getContext('2d');
  const toMap = (x, z) => [MAP_W / 2 + (x / 5200) * MAP_W, MAP_H / 2 + (z / 5200) * MAP_H];
  ctx.clearRect(0, 0, MAP_W, MAP_H);
  ctx.fillStyle = 'rgba(20,40,80,0.85)'; ctx.fillRect(0, 0, MAP_W, MAP_H);
  // Coastal city landmass: fill east of the shoreline curve.
  ctx.fillStyle = '#7a6a58';
  ctx.beginPath();
  for (let z = -2100; z <= 1900; z += 200) {
    const [mx, my] = toMap(coastXAt(z), z);
    if (z === -2100) ctx.moveTo(mx, my); else ctx.lineTo(mx, my);
  }
  const [ex, ey] = toMap(2500, 1900); ctx.lineTo(ex, ey);
  const [ex2, ey2] = toMap(2500, -2100); ctx.lineTo(ex2, ey2);
  ctx.closePath(); ctx.fill();
  // Lighthouse headland.
  ctx.fillStyle = '#5a4a42';
  const [hx, hy] = toMap(-900, -700);
  ctx.beginPath(); ctx.arc(hx, hy, 6, 0, Math.PI * 2); ctx.fill();
  // Downtown blocks.
  ctx.fillStyle = '#c98a2e';
  for (const [bx, bz] of [[850, 150], [1000, 300], [700, 0], [1150, 450]]) {
    const [mx, my] = toMap(bx, bz);
    ctx.fillRect(mx - 2, my - 2, 4, 4);
  }
  // Runway.
  const [rx, ry] = toMap(RUNWAY.x, RUNWAY.z);
  ctx.fillStyle = '#ffd76a'; ctx.fillRect(rx - 2, ry - 9, 4, 18);
  // Rings: passed gold, next one flashing, later ones dim.
  RING_COURSE.forEach((r, i) => {
    const [mx, my] = toMap(r.x, r.z);
    ctx.beginPath(); ctx.arc(mx, my, 4, 0, Math.PI * 2);
    ctx.fillStyle = i < state.ringsPassed ? '#ffd76a' : i === state.ringsPassed ? '#ff7a3c' : 'rgba(255,255,255,0.35)';
    ctx.fill();
  });
  // Plane arrow, rotated by heading.
  const [px, py] = toMap(state.x, state.z);
  ctx.save(); ctx.translate(px, py); ctx.rotate(-state.heading + Math.PI);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.moveTo(0, -7); ctx.lineTo(5, 6); ctx.lineTo(-5, 6); ctx.closePath(); ctx.fill();
  ctx.restore();
}

// In a ?shot= capture the big centre banner is hidden, so the frame shows
// the game itself (plane, city, sea, sun) instead of a title card. The normal
// game still shows its take-off banner; shot mode only ever suppresses it.
let shotMode = false;
export function setShotMode(on) {
  shotMode = on;
  $('banner').style.display = on ? 'none' : '';
  $('toast').style.display = on ? 'none' : '';
}
// In shot mode no centre overlay may appear at all: the plane keeps flying
// during the capture wait, and a ring-pass toast popping up mid-frame would
// land on top of the very shot being taken.
export function showBanner(html) { if (shotMode) return; $('banner').innerHTML = html; }
export function showToast(text, duration = 2600) {
  if (shotMode) return;
  const el = $('toast');
  el.textContent = text;
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => { el.textContent = ''; }, duration);
}
export function clearBanner() { $('banner').innerHTML = ''; }

export function showMenu() {
  const menu = $('menu');
  menu.style.display = 'flex';
  menu.innerHTML = '<div class="card">' +
    '<h1>SENJA RUN</h1><p style="letter-spacing:3px;color:#ffb35c">GOLDEN HOUR COURIER</p>' +
    '<p>Golden hour over the coastal city. Fly the courier prop plane through all <b>8 golden rings</b>, ' +
    'then bring her home on the lit runway — before the fuel runs dry.</p>' +
    '<p class="keys">↑ / W — pitch down &nbsp;·&nbsp; ↓ / S — pitch up<br>' +
    '← → / A D — bank &amp; turn &nbsp;·&nbsp; SHIFT / CTRL — throttle<br>' +
    'F — flaps &nbsp;·&nbsp; G — gear &nbsp;·&nbsp; C — chase / cockpit camera<br>' +
    'Drag mouse — look around &nbsp;·&nbsp; P — pause &nbsp;·&nbsp; R — restart</p>' +
    '<button id="fly-button">TAKE OFF — FLY THE SUNSET</button></div>';
  $('fly-button').addEventListener('click', () => window.__senjaStart && window.__senjaStart());
  $('endscreen').style.display = 'none';
}

export function hideMenu() { $('menu').style.display = 'none'; $('menu').innerHTML = ''; }

export function showEndScreen(state) {
  const end = $('endscreen');
  end.style.display = 'flex';
  const won = state.state === 'complete';
  const landedAll = state.ringsPassed >= 8;
  end.innerHTML = '<div class="card">' +
    '<h2>' + (won ? (landedAll ? 'DELIVERED — PERFECT RUN!' : 'LANDED SAFELY') : 'COURIER DOWN') + '</h2>' +
    '<p>' + (won
      ? (landedAll
        ? 'All 8 rings threaded and a sunset landing on the home runway. The city lights cheer for the golden courier.'
        : 'You landed, but rings were missed — fly the full course for the perfect run.')
      : state.crashReason) + '</p>' +
    '<p>Score <b>' + state.score + '</b> &nbsp;·&nbsp; Rings <b>' + state.ringsPassed + ' / 8</b> &nbsp;·&nbsp; ' +
    'Time <b>' + formatTime(state.elapsed) + '</b> &nbsp;·&nbsp; Fuel left <b>' + Math.round(state.fuel) + '%</b></p>' +
    '<button id="again-button">FLY AGAIN (R)</button></div>';
  $('again-button').addEventListener('click', () => window.__senjaRestart && window.__senjaRestart());
}

export function hideEndScreen() { $('endscreen').style.display = 'none'; $('endscreen').innerHTML = ''; }

export function announce(text) { $('status').textContent = text; }
