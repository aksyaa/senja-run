// main.js — boot and game loop for Senja Run: renderer, chase/cockpit cameras,
// keyboard + mouse input, ring threading, landing and crash detection, pause
// and restart, and the deterministic ?shot= states used for screenshots.
import * as THREE from 'three';
import { buildWorld, animateWorld, RING_COURSE, RUNWAY } from './world.js';
import { buildPlaneMesh, createFlightState, resetFlight, stepFlight, applyFlightToMesh, crashPlane } from './plane.js';
import { updateHud, showToast, showBanner, clearBanner, showMenu, hideMenu, showEndScreen, hideEndScreen, announce, setShotMode } from './hud.js';
import { startAudio, updateAudio, playChime, playThud } from './audio.js';
import { parseShotParams, applyShotState, nextTarget, SHOT_STATES } from './shots.js';

const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.25;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.5, 12000);
const world = buildWorld(scene, 1);
const planeMesh = buildPlaneMesh();
scene.add(planeMesh);

const state = createFlightState();
let cameraMode = 'chase';
let paused = false;
let lookYaw = 0, lookPitch = 0;   // mouse-look offsets around the chase camera
let dragging = false;
let lastRingFlash = 0;

const input = { pitchUp: false, pitchDown: false, rollLeft: false, rollRight: false, throttleUp: false, throttleDown: false };

function setKey(code, down) {
  switch (code) {
    case 'ArrowUp': case 'KeyW': input.pitchUp = down; break;
    case 'ArrowDown': case 'KeyS': input.pitchDown = down; break;
    case 'ArrowLeft': case 'KeyA': input.rollLeft = down; break;
    case 'ArrowRight': case 'KeyD': input.rollRight = down; break;
    case 'ShiftLeft': case 'ShiftRight': input.throttleUp = down; break;
    case 'ControlLeft': case 'ControlRight': input.throttleDown = down; break;
  }
}

window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyF' && !e.repeat) { state.flaps = !state.flaps; showToast(state.flaps ? 'FLAPS DOWN' : 'FLAPS UP', 1200); }
  if (e.code === 'KeyG' && !e.repeat) { state.gearDown = !state.gearDown; showToast(state.gearDown ? 'GEAR DOWN' : 'GEAR UP', 1200); }
  if (e.code === 'KeyC' && !e.repeat) { cameraMode = cameraMode === 'chase' ? 'cockpit' : 'chase'; }
  if (e.code === 'KeyP' && !e.repeat && state.state === 'flying') { paused = !paused; showToast(paused ? 'PAUSED — press P to resume' : 'FLYING', 1200); }
  if (e.code === 'KeyR' && !e.repeat) restartFlight();
  setKey(e.code, true);
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
});
window.addEventListener('keyup', (e) => setKey(e.code, false));

canvas.addEventListener('pointerdown', (e) => { dragging = true; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointerup', () => { dragging = false; });
canvas.addEventListener('pointermove', (e) => {
  if (!dragging) return;
  lookYaw -= e.movementX * 0.003;
  lookPitch = Math.max(-0.5, Math.min(0.5, lookPitch - e.movementY * 0.003));
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

function startFlight() {
  hideMenu(); hideEndScreen(); clearBanner();
  resetFlight(state);
  cameraMode = 'chase'; paused = false;
  startAudio();
  showBanner('<h1>SENJA RUN</h1><p>Thread 8 golden rings, then land on the lit runway</p><p class="sub">Throttle SHIFT · Bank ← → · Pitch ↑ ↓</p>');
  setTimeout(clearBanner, 4200);
  announce('Flying. Thread the golden rings, then land on the runway.');
}
window.__senjaStart = startFlight;
function restartFlight() { hideEndScreen(); startFlight(); }
window.__senjaRestart = restartFlight;

function checkRingPassed() {
  if (state.ringsPassed >= RING_COURSE.length) return;
  const ring = RING_COURSE[state.ringsPassed];
  const d = Math.hypot(state.x - ring.x, state.y - ring.y, state.z - ring.z);
  if (d < 30) {
    state.ringsPassed++;
    state.score += 100 + Math.round(state.fuel);
    playChime();
    if (state.ringsPassed >= RING_COURSE.length) {
      showToast('ALL RINGS! NOW LAND ON THE LIT RUNWAY', 3600);
      showBanner('<h1>ALL 8 RINGS!</h1><p>Home runway is lit — bring her in</p>');
      setTimeout(clearBanner, 3600);
    } else {
      showToast('RING ' + state.ringsPassed + ' / 8 — +' + (100 + Math.round(state.fuel)) + ' PTS', 2200);
    }
    announce('Ring ' + state.ringsPassed + ' of 8 passed.');
  }
}

function updateCamera(dt) {
  // The spinning prop sits 5.5 m ahead of the cockpit camera, so its dark
  // translucent blades read as a solid diagonal wedge across the approach
  // view; hide the whole prop in cockpit mode (a pilot barely sees the blur)
  // and show it again in chase mode. This runs every frame so the C key
  // toggle stays consistent.
  if (planeMesh.userData.prop) planeMesh.userData.prop.visible = cameraMode !== 'cockpit';
  // A ?shot= state may nudge the view: shotCamYaw turns the camera toward
  // the low sun so its disc stays whole in frame, shotLookLift tilts the
  // chase view up so the frame shows more city and sea than foreground.
  const viewHeading = state.heading + (state.shotCamYaw || 0);
  const planePos = new THREE.Vector3(state.x, state.y, state.z);
  if (cameraMode === 'cockpit') {
    // Pilot's seat: above the canopy, looking forward over the nose.
    const forward = new THREE.Vector3(Math.sin(viewHeading), 0, Math.cos(viewHeading));
    const right = new THREE.Vector3(Math.cos(viewHeading), 0, -Math.sin(viewHeading));
    camera.position.copy(planePos).addScaledVector(forward, -0.2).addScaledVector(right, lookYaw * 2);
    camera.position.y += 3.2 + lookPitch * 1.5;
    const look = planePos.clone().addScaledVector(forward, 60);
    look.y += Math.sin(state.pitch) * -40 + lookPitch * 20;
    camera.lookAt(look);
    camera.rotation.z += state.roll * 0.55;
  } else {
    // Chase camera: trails behind and above, eased so it never snaps.
    const back = 26, up = 8;
    const desired = new THREE.Vector3(
      state.x - Math.sin(viewHeading) * Math.cos(state.pitch) * back,
      state.y - Math.sin(state.pitch) * back + up,
      state.z - Math.cos(viewHeading) * Math.cos(state.pitch) * back
    );
    camera.position.lerp(desired, Math.min(1, dt * 5));
    const look = new THREE.Vector3(
      state.x + Math.sin(viewHeading) * 40,
      state.y + Math.sin(state.pitch) * 20 + (state.shotLookLift || 0),
      state.z + Math.cos(viewHeading) * 40
    );
    camera.lookAt(look);
    camera.rotation.z += state.roll * 0.12 + lookYaw * 0.15;
    camera.position.y += lookPitch * 6;
  }
}

function updateRingVisibility() {
  world.ringMeshes.forEach((mesh, i) => {
    const passed = i < state.ringsPassed;
    const next = i === state.ringsPassed;
    mesh.visible = !passed || i === state.ringsPassed - 1;
    const mat = mesh.children[0].material;
    if (next) { mat.emissiveIntensity = 1.4 + Math.sin(performance.now() * 0.006) * 0.7; }
    else mat.emissiveIntensity = passed ? 0.25 : 0.9;
  });
}

let lastTime = performance.now();
let endShown = false;

function gameLoop(now) {
  requestAnimationFrame(gameLoop);
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  const elapsed = now / 1000;
  animateWorld(world, elapsed);

  if (state.state === 'flying' && !paused) {
    stepFlight(state, input, dt);
    checkRingPassed();
    if (state.state === 'complete') { playThud(); showEndScreen(state); endShown = true; }
    if (state.state === 'crashed') { playThud(); showEndScreen(state); endShown = true; }
  }
  if (state.state !== 'flying' && !endShown && (state.state === 'complete' || state.state === 'crashed')) {
    showEndScreen(state); endShown = true;
  }
  if (state.state === 'flying') endShown = false;

  applyFlightToMesh(planeMesh, state, elapsed);
  updateCamera(dt);
  updateRingVisibility();
  updateHud(state, cameraMode);
  updateAudio(state.throttle, state.speed);
  renderer.render(scene, camera);
}

// Boot: a ?shot= state goes straight into the flight for screenshots;
// otherwise the title menu waits for the pilot.
const { shot, seed } = parseShotParams(window.location.search);
if (shot && SHOT_STATES[shot]) {
  const shotDef = applyShotState(state, shot);
  cameraMode = shotDef.camera;
  hideMenu();
  // Screenshot states never show the big centre title: the frame must show
  // the game (plane, city, sea, sun, HUD) with nothing covering its middle.
  // The shot's line is kept only as the screen-reader announcement.
  setShotMode(true);
  announce(shotDef.banner);
  if (state.hideBirds) world.birds.visible = false;
  // Nudge the chase camera into place before the first painted frame.
  updateCamera(1);
  updateRingVisibility();
  applyFlightToMesh(planeMesh, state, 0);
  renderer.render(scene, camera);
} else {
  showMenu();
  applyFlightToMesh(planeMesh, state, 0);
}
requestAnimationFrame(gameLoop);
