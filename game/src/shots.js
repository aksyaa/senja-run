// shots.js — deterministic screenshot states: each named shot places the plane,
// camera, ring progress and time of day identically every load, and starts the
// flight so no menu blocks the frame. Used as ?shot=cover|cockpit|rings|landing.
import { RING_COURSE, RUNWAY } from './world.js';

// Every shot: plane pose, which rings already count as passed, camera mode,
// and the banner line the frame shows (announced, never drawn in shot mode).
// camYaw turns the camera toward the low sun so its disc stays whole in
// frame; lookLift tilts the chase view up so the frame shows more city and
// sea than foreground ground; hideBirds clears the sky of bird silhouettes.
export const SHOT_STATES = {
  cover: {
    // Higher over the waterfront, nose north: the sun low over the sea
    // ahead-left, the city skyline ahead-right, ring 2 glowing over the
    // water. The lifted view keeps the barren foreground out of the frame,
    // and the plane sits a touch further west so more sea fills the left.
    x: 150, y: 240, z: 400, heading: 3.35, pitch: -0.06, roll: 0.12,
    speed: 72, throttle: 0.62, fuel: 82, ringsPassed: 1, camera: 'chase',
    lookLift: 14,
    banner: 'RING 2 AHEAD — THE CITY AT GOLDEN HOUR',
  },
  cockpit: {
    // Low on final: runway ahead, the northern skyline ahead-right, and the
    // camera yawed a touch toward the sun so its disc is whole, not clipped.
    x: 120, y: 85, z: -950, heading: 3.08, pitch: -0.05, roll: 0,
    speed: 58, throttle: 0.45, fuel: 64, ringsPassed: 8, camera: 'cockpit',
    camYaw: 0.16,
    banner: 'FINAL APPROACH — RUNWAY 27 LIT AND WAITING',
  },
  rings: {
    // Close on ring 7 now: the ring fills the frame ahead-left, the sun
    // low over the glitter path ahead-right, and the lighthouse on its
    // headland at the right — the heading is turned just enough to keep all
    // three in frame. Birds are hidden here — their flat black chevrons
    // read as artifacts.
    x: -850, y: 195, z: -180, heading: 3.7, pitch: -0.02, roll: -0.18,
    speed: 78, throttle: 0.7, fuel: 76, ringsPassed: 6, camera: 'chase',
    lookLift: 4, hideBirds: true,
    banner: 'RING 7 — ROUND THE LIGHTHOUSE',
  },
  landing: {
    // Short final on the centreline (the landing test flies this pose home);
    // the north skyline rises beyond the runway, ahead-right. The camera is
    // yawed a touch toward the sun so its disc stays whole in frame.
    x: 10, y: 42, z: -1150, heading: Math.PI, pitch: -0.02, roll: 0,
    speed: 48, throttle: 0.32, fuel: 41, ringsPassed: 8, camera: 'chase',
    camYaw: 0.16,
    banner: 'SHORT FINAL — GEAR DOWN, FLAPS DOWN',
  },
};

export function parseShotParams(search) {
  const params = new URLSearchParams(search);
  return { shot: params.get('shot') || '', seed: Number(params.get('seed') || 1) || 1 };
}

export function applyShotState(state, shotName) {
  const shot = SHOT_STATES[shotName];
  if (!shot) return null;
  state.x = shot.x; state.y = shot.y; state.z = shot.z;
  state.heading = shot.heading; state.pitch = shot.pitch; state.roll = shot.roll;
  state.speed = shot.speed; state.throttle = shot.throttle; state.fuel = shot.fuel;
  state.ringsPassed = shot.ringsPassed;
  state.flaps = shotName === 'landing' || shotName === 'cockpit';
  state.gearDown = true;
  state.state = 'flying';
  state.startTime = performance.now() - 95000; // 1:35 into the sortie
  state.elapsed = 95;
  state.shotCamYaw = shot.camYaw || 0;
  state.shotLookLift = shot.lookLift || 0;
  state.hideBirds = !!shot.hideBirds;
  return shot;
}

// The next ring the pilot must thread, or the runway once all rings are done.
export function nextTarget(state) {
  if (state.ringsPassed < RING_COURSE.length) return RING_COURSE[state.ringsPassed];
  return { x: RUNWAY.x, y: 40, z: RUNWAY.z };
}
