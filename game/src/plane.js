// plane.js — the courier prop plane: a built low-poly model (fuselage, wings,
// tail, spinning prop, lit cockpit glass) plus arcade flight physics with
// throttle, pitch, roll, banking turns, stall, fuel burn and landing damage.
import * as THREE from 'three';
import { groundHeightAt, RUNWAY, SEA_LEVEL } from './world.js';

export const PLANE_START = { x: 0, y: 260, z: 600, heading: Math.PI, speed: 55 };

export function buildPlaneMesh() {
  const plane = new THREE.Group();
  const cream = new THREE.MeshStandardMaterial({ color: 0xf2e3c2, roughness: 0.5, metalness: 0.15 });
  const orange = new THREE.MeshStandardMaterial({ color: 0xff7a2e, roughness: 0.5, metalness: 0.15 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x2a2438, roughness: 0.6 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x2a4a6e, roughness: 0.15, metalness: 0.7,
    emissive: 0xffb35c, emissiveIntensity: 0.35, transparent: true, opacity: 0.45, depthWrite: false });

  // Fuselage: tapered cylinder, nose forward (-Z in model space).
  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 0.9, 9.5, 10), cream);
  fuselage.rotation.x = Math.PI / 2; fuselage.position.z = 0.4; plane.add(fuselage);
  const nose = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.05, 1.6, 10), orange);
  nose.rotation.x = Math.PI / 2; nose.position.z = -4.6; plane.add(nose);
  // Belly stripe.
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.5, 8.6), orange);
  stripe.position.set(0, -1.0, 0.4); plane.add(stripe);
  // Canopy: lit glass bubble with warm instrument glow inside.
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(1.25, 12, 10), glass);
  canopy.scale.set(1, 0.75, 1.7); canopy.position.set(0, 1.05, -1.4); plane.add(canopy);
  // Main wing (low wing) + tips.
  const wing = new THREE.Mesh(new THREE.BoxGeometry(15.5, 0.32, 2.6), orange);
  wing.position.set(0, -0.5, -0.6); plane.add(wing);
  for (const side of [-1, 1]) {
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.34, 2.6), cream);
    tip.position.set(side * 7.9, -0.5, -0.6); plane.add(tip);
    const nav = new THREE.Mesh(new THREE.SphereGeometry(0.22, 6, 6),
      new THREE.MeshBasicMaterial({ color: side < 0 ? 0xff2222 : 0x22ff66 }));
    nav.position.set(side * 8.1, -0.5, -0.6); plane.add(nav);
  }
  // Tail: horizontal stabiliser + vertical fin with sunset stripe.
  const stab = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.26, 1.7), cream);
  stab.position.set(0, 0.35, 4.6); plane.add(stab);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.28, 2.6, 2.2), orange);
  fin.position.set(0, 1.4, 4.6); fin.rotation.x = 0.15; plane.add(fin);
  // Propeller: hub + two blades, spins with throttle. Blades are translucent
  // so a blade crossing the cockpit view reads as a spinning blur.
  const prop = new THREE.Group();
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.7, 8), dark);
  hub.rotation.x = Math.PI / 2; prop.add(hub);
  const bladeMat = new THREE.MeshStandardMaterial({ color: 0x2a2438, roughness: 0.6, transparent: true, opacity: 0.32 });
  for (let i = 0; i < 2; i++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.34, 5.6, 0.14), bladeMat);
    blade.rotation.z = (i * Math.PI) / 2; prop.add(blade);
  }
  prop.position.z = -5.7; plane.add(prop);
  // Landing gear: three fixed legs with wheels.
  for (const [gx, gz] of [[-1.1, -1.2], [1.1, -1.2], [0, 3.6]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.6, 6), dark);
    leg.position.set(gx, -1.9, gz); plane.add(leg);
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.35, 10), dark);
    wheel.rotation.z = Math.PI / 2; wheel.position.set(gx, -2.6, gz); plane.add(wheel);
  }
  // Dashboard glow strip, visible in cockpit view.
  const dash = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.5, 0.3),
    new THREE.MeshStandardMaterial({ color: 0x1a1426, emissive: 0xff9a3c, emissiveIntensity: 0.9 }));
  dash.position.set(0, 0.55, -3.4); plane.add(dash);
  // Lit instrument panel: three glowing dials on a canvas texture, read from
  // the cockpit as the altimeter, airspeed and compass.
  plane.add(buildInstrumentPanel());

  plane.userData.prop = prop;
  return plane;
}

// A small panel with three amber-lit dials, drawn once on a canvas texture.
function buildInstrumentPanel() {
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 96;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#14101f'; ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = '#3a2c4a'; ctx.lineWidth = 4; ctx.strokeRect(2, 2, 252, 92);
  const dials = [[48, 48, 'ALT'], [128, 48, 'SPD'], [208, 48, 'HDG']];
  dials.forEach(([cx, cy, label], di) => {
    ctx.beginPath(); ctx.arc(cx, cy, 30, 0, Math.PI * 2);
    ctx.fillStyle = '#0a0a12'; ctx.fill();
    ctx.strokeStyle = '#ffb35c'; ctx.lineWidth = 3; ctx.stroke();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 24, cy + Math.sin(a) * 24);
      ctx.lineTo(cx + Math.cos(a) * 28, cy + Math.sin(a) * 28);
      ctx.strokeStyle = '#ffd76a'; ctx.lineWidth = 2; ctx.stroke();
    }
    const na = -0.7 + di * 0.9;
    ctx.beginPath(); ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(na) * 20, cy + Math.sin(na) * 20);
    ctx.strokeStyle = '#ff5a3c'; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = '#ffd76a'; ctx.font = 'bold 11px Verdana, sans-serif';
    ctx.textAlign = 'center'; ctx.fillText(label, cx, cy + 44);
  });
  const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace;
  const panel = new THREE.Mesh(
    new THREE.PlaneGeometry(3.6, 1.35),
    new THREE.MeshBasicMaterial({ map: tex })
  );
  panel.position.set(0, 1.25, -3.45);
  panel.rotation.x = -0.15;
  return panel;
}

export function createFlightState() {
  return {
    x: PLANE_START.x, y: PLANE_START.y, z: PLANE_START.z,
    heading: PLANE_START.heading, pitch: 0, roll: 0,
    speed: PLANE_START.speed, throttle: 0.55,
    fuel: 100, damage: 0, flaps: false, gearDown: true,
    verticalSpeed: 0, score: 0, ringsPassed: 0, touchedDown: false,
    startTime: null, elapsed: 0, state: 'menu', // menu | flying | complete | crashed
    crashReason: '', landed: false,
  };
}

export function resetFlight(state) {
  const fresh = createFlightState();
  Object.assign(state, fresh);
  state.state = 'flying';
  state.startTime = performance.now();
}

// Arcade flight model: throttle sets target speed, pitch/roll steer, banking
// turns the nose, lift falls off below stall speed, drag grows with flaps.
export function stepFlight(state, input, dt) {
  if (state.state !== 'flying') return;
  state.elapsed += dt;

  // Throttle: W/Shift up, S/Ctrl down, clamped 0..1.
  if (input.throttleUp) state.throttle = Math.min(1, state.throttle + dt * 0.6);
  if (input.throttleDown) state.throttle = Math.max(0, state.throttle - dt * 0.6);

  const targetSpeed = 28 + state.throttle * 95 - (state.flaps ? 18 : 0);
  state.speed += (targetSpeed - state.speed) * Math.min(1, dt * 0.55);

  // Pitch and roll ease toward the pilot's input.
  const pitchTarget = (input.pitchUp ? -0.42 : 0) + (input.pitchDown ? 0.38 : 0);
  const rollTarget = (input.rollLeft ? 0.85 : 0) + (input.rollRight ? -0.85 : 0);
  state.pitch += (pitchTarget - state.pitch) * Math.min(1, dt * 3.2);
  state.roll += (rollTarget - state.roll) * Math.min(1, dt * 3.0);

  // Banking turns the heading; pitch climbs or dives; stall drops the nose.
  const stall = state.speed < 34;
  const turnRate = -state.roll * (0.55 + state.speed / 220);
  state.heading += turnRate * dt;
  const climbRate = Math.sin(state.pitch) * state.speed * (stall ? 0.4 : 1);
  state.verticalSpeed = climbRate * 3.28; // ft/s for the HUD
  state.y += climbRate * dt;
  if (stall) state.y -= (34 - state.speed) * 0.35 * dt;
  state.x += Math.sin(state.heading) * Math.cos(state.pitch) * state.speed * dt;
  state.z += Math.cos(state.heading) * Math.cos(state.pitch) * state.speed * dt;

  // Soft world edge: steer the plane back toward the archipelago.
  const dist = Math.hypot(state.x, state.z);
  if (dist > 2500) state.heading += dt * 0.5 * Math.sign(Math.sin(Math.atan2(state.x, state.z) - state.heading + Math.PI));

  // Fuel: throttle-hungry, gentler at cruise.
  state.fuel -= dt * (0.12 + state.throttle * 0.55);
  if (state.fuel <= 0) {
    state.fuel = 0;
    state.throttle = 0;
    if (state.speed < 30) return crashPlane(state, 'Out of fuel — the courier glided into the sea.');
  }

  // Ground / water contact.
  const ground = groundHeightAt(state.x, state.z);
  const onRunway = Math.abs(state.x - RUNWAY.x) < RUNWAY.width / 2 + 6 &&
    Math.abs(state.z - RUNWAY.z) < RUNWAY.length / 2 + 6;
  if (state.y <= ground + 2.6) {
    state.y = ground + 2.6;
    if (onRunway && ground > 2) {
      // Touchdown on the home runway: one damage hit if it was hard, then
      // rolling friction bleeds speed off until the courier stops.
      if (!state.touchedDown) {
        state.touchedDown = true;
        if (Math.abs(state.verticalSpeed) > 700 || state.speed > 85) {
          state.damage += 45;
          if (state.damage >= 100) return crashPlane(state, 'Hard landing broke the courier apart.');
        } else {
          state.damage += 5;
        }
      }
      state.speed = Math.max(0, state.speed - (state.throttle < 0.3 ? 22 : 8) * dt);
      if (state.speed < 22) finishLanding(state);
    } else if (state.speed > 45 || Math.abs(state.verticalSpeed) > 900) {
      crashPlane(state, ground > 2 ? 'Crashed into the island — the courier is down.' : 'Ditched in the sea — the courier is down.');
    } else if (ground > 2) {
      crashPlane(state, 'Hard landing off the runway — the courier is down.');
    } else {
      crashPlane(state, 'Ditched in the sea — the courier is down.');
    }
  } else if (state.y > ground + 8) {
    state.touchedDown = false;
  }
}

function finishLanding(state) {
  state.landed = true;
  if (state.ringsPassed >= 8) {
    state.state = 'complete';
    state.score += 500 + Math.max(0, Math.round(state.fuel)) * 5;
  } else {
    state.state = 'complete';
    state.score += 150;
  }
}

export function crashPlane(state, reason) {
  state.state = 'crashed';
  state.crashReason = reason;
  state.speed = 0;
}

export function applyFlightToMesh(mesh, state, elapsed) {
  mesh.position.set(state.x, state.y, state.z);
  mesh.rotation.set(0, 0, 0);
  mesh.rotateY(state.heading + Math.PI);
  mesh.rotateX(-state.pitch);
  mesh.rotateZ(state.roll);
  const prop = mesh.userData.prop;
  if (prop) prop.rotation.z += (2 + state.throttle * 28) * 0.016;
}
