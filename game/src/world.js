// world.js — builds the coastal city at golden hour: a warm gradient sky with a
// low sun over a calm sea, god-ray shafts and thick haze, a glitter path on the
// water, a low-poly city (apartments with lit windows, harbour cranes, a
// lighthouse, clock tower, domed hall and ferris wheel), a promenade, and the
// lit coastal runway. Everything is generated in code; no loaded assets.
import * as THREE from 'three';

// Deterministic seeded random so every load (and every screenshot) matches.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function random01() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const SEA_LEVEL = 0;
export const RUNWAY = { x: 0, z: -1500, heading: 0, length: 420, width: 34 };
const SUN_POS = { x: -3000, y: 210, z: -4200 };

// Ring course: bay -> waterfront -> harbour -> city centre -> south bay ->
// open sea -> round the lighthouse point -> final over the bay to the runway.
export const RING_COURSE = [
  { x: -450,  y: 175, z: -450 },
  { x: 450,   y: 200, z: -150 },
  { x: 900,   y: 215, z: 450 },
  { x: 700,   y: 230, z: 1050 },
  { x: -600,  y: 190, z: 1250 },
  { x: -850,  y: 215, z: 650 },
  { x: -1100, y: 200, z: -450 },
  { x: -450,  y: 160, z: -1100 },
];

// The shoreline: land lies east of this curve (x > coastXAt(z)), sea west.
export function coastXAt(z) {
  return -380 + 160 * Math.sin(z * 0.00045 + 0.6) + 90 * Math.sin(z * 0.0013 + 2.0);
}

function nearRing(x, z, margin) {
  for (const r of RING_COURSE) if (Math.hypot(x - r.x, z - r.z) < margin) return true;
  return false;
}

// Ground height at (x,z): airfield plateau 8, lighthouse headland rock,
// city land rising gently inland and steeper into eastern hills, else sea.
export function groundHeightAt(x, z) {
  let h = SEA_LEVEL;
  const pd = Math.hypot(x - RUNWAY.x, z - RUNWAY.z);
  if (pd < 620) {
    const rim = pd < 620 * 0.92 ? 8 : 8 * (1 - (pd - 620 * 0.92) / (620 * 0.08));
    h = Math.max(h, rim);
  }
  const hd = Math.hypot(x + 900, z + 700);
  if (hd < 260) {
    const t = 1 - hd / 260;
    h = Math.max(h, 26 * t * t);
  }
  const cx = coastXAt(z);
  if (x > cx && z > -2100 && z < 1900 && x < 2500) {
    const inland = x - cx;
    let lh = 10 + Math.min(24, inland * 0.03) + 4 * Math.sin(x * 0.002 + 1.2) * Math.sin(z * 0.0016 + 0.4);
    if (x > 1700) lh += Math.min(46, (x - 1700) * 0.09);
    lh *= Math.min(1, inland / 40); // beach slopes gently out of the sea
    // Keep the airfield and its approach corridor flat.
    const mask = pd < 620 ? 0 : pd > 780 ? 1 : (pd - 620) / 160;
    h = Math.max(h, lh * mask);
  }
  return h;
}

function makeSunsetSky(scene) {
  // Tall gradient dome: indigo zenith, magenta, orange, gold at the horizon.
  const canvas = document.createElement('canvas');
  canvas.width = 16; canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.00, '#241145');
  grad.addColorStop(0.30, '#7a2a5e');
  grad.addColorStop(0.52, '#e05a4e');
  grad.addColorStop(0.68, '#ff7a35');
  grad.addColorStop(0.80, '#ffb35c');
  grad.addColorStop(0.90, '#ffd76a');
  grad.addColorStop(1.00, '#ff9a4d');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, 16, 512);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(6000, 24, 16),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false })
  );
  scene.add(dome);
  // Low sun disc + wide halo, hanging over the western sea.
  const sun = new THREE.Mesh(
    new THREE.CircleGeometry(230, 40),
    new THREE.MeshBasicMaterial({ color: 0xfff0b8, fog: false })
  );
  sun.position.set(SUN_POS.x, SUN_POS.y, SUN_POS.z); sun.lookAt(0, 200, 0); scene.add(sun);
  const halo = new THREE.Mesh(
    new THREE.CircleGeometry(560, 40),
    new THREE.MeshBasicMaterial({ color: 0xff8a3c, transparent: true, opacity: 0.26, fog: false })
  );
  halo.position.set(SUN_POS.x, SUN_POS.y, SUN_POS.z - 60); halo.lookAt(0, 200, 0); scene.add(halo);
  // God-ray shafts: tall soft gradient sprites fanning down from the sun.
  const rayCanvas = document.createElement('canvas');
  rayCanvas.width = 64; rayCanvas.height = 256;
  const rctx = rayCanvas.getContext('2d');
  const rg = rctx.createLinearGradient(0, 0, 64, 0);
  rg.addColorStop(0, 'rgba(255,190,110,0)');
  rg.addColorStop(0.5, 'rgba(255,190,110,0.85)');
  rg.addColorStop(1, 'rgba(255,190,110,0)');
  rctx.fillStyle = rg; rctx.fillRect(0, 0, 64, 256);
  const vg = rctx.createLinearGradient(0, 0, 0, 256);
  vg.addColorStop(0, 'rgba(255,255,255,1)');
  vg.addColorStop(1, 'rgba(255,255,255,0)');
  rctx.globalCompositeOperation = 'destination-in';
  rctx.fillStyle = vg; rctx.fillRect(0, 0, 64, 256);
  const rayTex = new THREE.CanvasTexture(rayCanvas);
  rayTex.colorSpace = THREE.SRGBColorSpace;
  // Soft shafts only: the earlier tall, bright shafts read as a glitchy pink
  // pillar in the cover shot, so they are fainter, narrower, shorter and
  // hung higher, fading out well above the sea instead of reaching it. The
  // leftmost shaft is dropped entirely — it was the one still reading as a
  // faint pink column above the sun in the cover frame.
  const rayMat = new THREE.SpriteMaterial({ map: rayTex, transparent: true, opacity: 0.04,
    blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  for (let i = 1; i < 4; i++) {
    const shaft = new THREE.Sprite(rayMat);
    const spread = (i - 1.5) * 500;
    shaft.position.set(SUN_POS.x * 0.72 + spread * 0.35, 1080, SUN_POS.z * 0.72 + spread * 0.5);
    shaft.scale.set(120, 900, 1);
    scene.add(shaft);
  }
  return sun;
}

function makeSea(scene) {
  const geo = new THREE.PlaneGeometry(12480, 12480, 48, 48);
  const mat = new THREE.MeshStandardMaterial({ color: 0x4a6f9e, roughness: 0.32, metalness: 0.3,
    emissive: 0x35405e, emissiveIntensity: 0.65 });
  const sea = new THREE.Mesh(geo, mat);
  sea.rotation.x = -Math.PI / 2; sea.position.y = SEA_LEVEL; scene.add(sea);
  // Glitter path: a warm band of sun reflection toward the low sun.
  const glitter = new THREE.Mesh(
    new THREE.PlaneGeometry(4600, 620),
    new THREE.MeshBasicMaterial({ color: 0xffc46a, transparent: true, opacity: 0.13 })
  );
  glitter.rotation.x = -Math.PI / 2; glitter.rotation.z = 0.62;
  glitter.position.set(-1500, 0.6, -1900); scene.add(glitter);
  const glitter2 = new THREE.Mesh(
    new THREE.PlaneGeometry(3600, 220),
    new THREE.MeshBasicMaterial({ color: 0xffe9a8, transparent: true, opacity: 0.16 })
  );
  glitter2.rotation.x = -Math.PI / 2; glitter2.rotation.z = 0.62;
  glitter2.position.set(-1700, 0.8, -2100); scene.add(glitter2);
  return sea;
}

function makeLandmass(scene) {
  // Displaced plane following groundHeightAt, vertex-coloured sand -> streets
  // -> park green -> hill brown. Dips below the sea west of the shoreline.
  const geo = new THREE.PlaneGeometry(3000, 4000, 60, 80);
  geo.rotateX(-Math.PI / 2);
  geo.translate(950, 0, -100);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const sand = new THREE.Color(0xe8c98a), urban = new THREE.Color(0x7a6a58),
        park = new THREE.Color(0x5d7a44), hill = new THREE.Color(0x6b5a4a);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const g = groundHeightAt(x, z);
    pos.setY(i, g > 0 ? g : -4);
    const inland = x - coastXAt(z);
    if (inland < 26) c.copy(sand);
    else if (g > 34) c.copy(hill);
    else if (x > 320 && x < 1500 && z > -1250 && z < 1450) c.copy(urban);
    else c.copy(park);
    colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const land = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true }));
  scene.add(land);
  return land;
}

// Warm lit-window facade textures: dark wall, a grid of glowing windows.
function makeFacadeTexture(rand, litRatio, palette) {
  const canvas = document.createElement('canvas');
  canvas.width = 128; canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#4a3a52'; ctx.fillRect(0, 0, 128, 256);
  for (let row = 0; row < 16; row++) {
    for (let col = 0; col < 8; col++) {
      const lit = rand() < litRatio;
      ctx.fillStyle = lit ? palette[Math.floor(rand() * palette.length)] : '#191423';
      ctx.fillRect(6 + col * 15, 8 + row * 15, 10, 10);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeCity(scene, rand) {
  const group = new THREE.Group();
  const palettes = [
    ['#ffd76a', '#ffb35c', '#fff2c0'],
    ['#ffb35c', '#ff9a3c', '#ffd76a'],
    ['#fff2c0', '#ffe9a8', '#ffd76a'],
  ];
  const facadeMats = palettes.map((p, i) =>
    new THREE.MeshStandardMaterial({ map: makeFacadeTexture(rand, 0.5 + i * 0.1, p),
      emissiveMap: makeFacadeTexture(rand, 0.5 + i * 0.1, p),
      emissive: 0xffc27a, emissiveIntensity: 1.2, roughness: 0.85 }));
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x241c2e, roughness: 0.95 });
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const tankMat = new THREE.MeshStandardMaterial({ color: 0x5a4a3a, roughness: 0.9 });
  const tankGeo = new THREE.CylinderGeometry(1.4, 1.4, 2.4, 8);

  // Street grid: avenues east-west, streets north-south; blocks hold 1-3 towers.
  const avenues = [-1200, -800, -400, 0, 400, 800, 1200];
  const streets = [250, 550, 850, 1150, 1450, 1750];
  for (const az of avenues) {
    for (const sx of streets) {
      const bx = sx + (rand() - 0.5) * 60, bz = az + (rand() - 0.5) * 60;
      if (bx < 180 || nearRing(bx, bz, 80)) continue;
      // Downtown cluster around (1000, 150) goes tall; waterfront mid-rise.
      const downtown = Math.hypot(bx - 1000, bz - 150);
      let maxH = downtown < 260 ? 160 : bx < 500 ? 70 : 110;
      const count = 1 + Math.floor(rand() * 2);
      for (let k = 0; k < count; k++) {
        const w = 18 + rand() * 22, d = 18 + rand() * 22;
        const h = 14 + rand() * (maxH - 14);
        const x = bx + (rand() - 0.5) * 70, z = bz + (rand() - 0.5) * 70;
        if (x < 180 || nearRing(x, z, 70)) continue;
        const gy = groundHeightAt(x, z);
        const mat = facadeMats[Math.floor(rand() * facadeMats.length)];
        const tower = new THREE.Mesh(boxGeo, [mat, mat, roofMat, roofMat, mat, mat]);
        tower.scale.set(w, h, d);
        tower.position.set(x, gy + h / 2, z);
        tower.rotation.y = (rand() - 0.5) * 0.08;
        group.add(tower);
        if (rand() < 0.5) {
          const tank = new THREE.Mesh(tankGeo, tankMat);
          tank.position.set(x + (rand() - 0.5) * w * 0.5, gy + h + 1.2, z + (rand() - 0.5) * d * 0.5);
          group.add(tank);
        }
        if (h > 100 && rand() < 0.6) {
          const beacon = new THREE.Mesh(new THREE.SphereGeometry(1.2, 6, 6),
            new THREE.MeshBasicMaterial({ color: 0xff3c2e }));
          beacon.position.set(x, gy + h + 2, z);
          group.add(beacon);
        }
      }
    }
  }
  // Northern skyline: three tall glass towers by the waterfront so the
  // runway approach and the bay both read as a real city at golden hour.
  const skyline = [[550, -750, 150, 30], [700, -950, 130, 26], [420, -500, 118, 24],
    [400, -1750, 140, 28], [650, -1850, 120, 24], [300, -1650, 110, 24]];
  for (const [sx, sz, sh, sw] of skyline) {
    const gy = groundHeightAt(sx, sz);
    const mat = facadeMats[1];
    const tower = new THREE.Mesh(boxGeo, [mat, mat, roofMat, roofMat, mat, mat]);
    tower.scale.set(sw, sh, sw);
    tower.position.set(sx, gy + sh / 2, sz);
    group.add(tower);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(1.6, 6, 6),
      new THREE.MeshBasicMaterial({ color: 0xff3c2e }));
    beacon.position.set(sx, gy + sh + 3, sz);
    group.add(beacon);
  }
  // Main avenue: dark asphalt ribbon through the city with street lights.
  const avenueMat = new THREE.MeshStandardMaterial({ color: 0x2e2a33, roughness: 0.9 });
  const avenue = new THREE.Mesh(new THREE.BoxGeometry(26, 0.5, 2600), avenueMat);
  avenue.position.set(700, groundHeightAt(700, 0) + 0.4, 0);
  group.add(avenue);
  scene.add(group);
  return group;
}

function makeStreetLights(scene, rand) {
  const group = new THREE.Group();
  const poleGeo = new THREE.CylinderGeometry(0.25, 0.25, 8, 5);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x3a3444, roughness: 0.7 });
  const lampGeo = new THREE.SphereGeometry(0.9, 6, 6);
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xffc46a });
  const spots = [];
  for (let z = -1150; z <= 1250; z += 120) spots.push([coastXAt(z) + 16, z]);
  for (let z = -1000; z <= 1200; z += 150) spots.push([688, z]);
  for (const [x, z] of spots) {
    const gy = groundHeightAt(x, z);
    const pole = new THREE.Mesh(poleGeo, poleMat);
    pole.position.set(x, gy + 4, z); group.add(pole);
    const lamp = new THREE.Mesh(lampGeo, lampMat);
    lamp.position.set(x, gy + 8.2, z); group.add(lamp);
  }
  scene.add(group);
  return group;
}

function makePalm(rand) {
  const palm = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.5, 0.9, 9, 5),
    new THREE.MeshStandardMaterial({ color: 0x7a5230, roughness: 0.9 })
  );
  trunk.position.y = 4.5; trunk.rotation.z = (rand() - 0.5) * 0.25; palm.add(trunk);
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x2f7a33, roughness: 0.8, side: THREE.DoubleSide });
  for (let i = 0; i < 6; i++) {
    const leaf = new THREE.Mesh(new THREE.ConeGeometry(1.4, 7, 4), leafMat);
    leaf.position.y = 9.2;
    leaf.rotation.z = Math.PI / 2.6;
    leaf.rotation.y = (i / 6) * Math.PI * 2;
    leaf.translateX(2.6);
    palm.add(leaf);
  }
  return palm;
}

function makePromenade(scene, rand) {
  const group = new THREE.Group();
  const walkMat = new THREE.MeshStandardMaterial({ color: 0xc9a06a, roughness: 0.9 });
  for (let z = -1200; z < 1200; z += 200) {
    const x = coastXAt(z + 100) + 10;
    const seg = new THREE.Mesh(new THREE.BoxGeometry(14, 1, 210), walkMat);
    seg.position.set(x, groundHeightAt(x, z + 100) + 0.5, z + 100);
    seg.rotation.y = (coastXAt(z + 200) - coastXAt(z)) / 200;
    group.add(seg);
  }
  for (let i = 0; i < 14; i++) {
    const z = -1100 + i * 170 + rand() * 40;
    const x = coastXAt(z) + 22;
    const palm = makePalm(rand);
    palm.position.set(x, groundHeightAt(x, z), z);
    group.add(palm);
  }
  scene.add(group);
  return group;
}

function makeHarbour(scene, rand) {
  const group = new THREE.Group();
  const hx = 330, hz = 800; // quay on the waterfront, just inside the coast
  const quay = new THREE.Mesh(new THREE.BoxGeometry(280, 7, 90),
    new THREE.MeshStandardMaterial({ color: 0x6a6258, roughness: 0.95 }));
  quay.position.set(hx, groundHeightAt(hx, hz) + 2, hz);
  group.add(quay);
  // Two container cranes: tower, jib over the water, hook line.
  const craneMat = new THREE.MeshStandardMaterial({ color: 0xd97a2e, roughness: 0.6, metalness: 0.3 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x2a2438, roughness: 0.7 });
  for (const cz of [hz - 55, hz + 55]) {
    const tower = new THREE.Mesh(new THREE.BoxGeometry(8, 62, 8), craneMat);
    tower.position.set(hx - 60, groundHeightAt(hx - 60, cz) + 31, cz); group.add(tower);
    const jib = new THREE.Mesh(new THREE.BoxGeometry(70, 3.5, 4), craneMat);
    jib.position.set(hx - 95, groundHeightAt(hx - 60, cz) + 60, cz); group.add(jib);
    const line = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 26, 4), darkMat);
    line.position.set(hx - 120, groundHeightAt(hx - 60, cz) + 47, cz); group.add(line);
    const hook = new THREE.Mesh(new THREE.BoxGeometry(6, 4, 6), darkMat);
    hook.position.set(hx - 120, groundHeightAt(hx - 60, cz) + 33, cz); group.add(hook);
  }
  // Container stacks in harbour colours.
  const contColors = [0xb4502e, 0x2e7a6a, 0xc98a2e, 0x4a6a9a, 0x7a4a6a];
  for (let i = 0; i < 14; i++) {
    const cont = new THREE.Mesh(new THREE.BoxGeometry(13, 2.8, 2.8),
      new THREE.MeshStandardMaterial({ color: contColors[i % contColors.length], roughness: 0.7, metalness: 0.2 }));
    const row = Math.floor(i / 5), col = i % 5;
    cont.position.set(hx - 20 + col * 15, groundHeightAt(hx, hz) + 8 + (row === 1 ? 3 : 0), hz - 30 + row * 16);
    cont.rotation.y = (rand() - 0.5) * 0.06;
    group.add(cont);
  }
  // Moored boats just offshore, bobbing gently.
  const boats = [];
  const hullMat = new THREE.MeshStandardMaterial({ color: 0xf2e3c2, roughness: 0.6 });
  const cabinMat = new THREE.MeshStandardMaterial({ color: 0x2a4a6e, roughness: 0.6 });
  for (let i = 0; i < 4; i++) {
    const boat = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.BoxGeometry(16, 2.6, 5), hullMat);
    hull.position.y = 1.2; boat.add(hull);
    const bow = new THREE.Mesh(new THREE.ConeGeometry(2.6, 5, 4), hullMat);
    bow.rotation.z = -Math.PI / 2; bow.rotation.y = Math.PI / 4; bow.position.set(10.4, 1.2, 0); boat.add(bow);
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(5, 2.4, 3.6), cabinMat);
    cabin.position.set(-1, 3.4, 0); boat.add(cabin);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 9, 5), darkMat);
    mast.position.set(2, 7, 0); boat.add(mast);
    const bz = 620 + i * 130;
    const bx = coastXAt(bz) - 45 - rand() * 30;
    boat.position.set(bx, 0, bz);
    boat.rotation.y = (rand() - 0.5) * 0.8;
    boat.userData.baseY = 0;
    group.add(boat); boats.push(boat);
  }
  scene.add(group);
  return { group, boats };
}

function makeClockFace() {
  const canvas = document.createElement('canvas');
  canvas.width = 128; canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff2c0'; ctx.beginPath(); ctx.arc(64, 64, 58, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#5a2a00'; ctx.lineWidth = 5; ctx.stroke();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(64 + Math.cos(a) * 48, 64 + Math.sin(a) * 48);
    ctx.lineTo(64 + Math.cos(a) * 54, 64 + Math.sin(a) * 54);
    ctx.strokeStyle = '#5a2a00'; ctx.lineWidth = 3; ctx.stroke();
  }
  // Golden-hour hands: 6:45.
  ctx.strokeStyle = '#2a1500'; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(64, 64); ctx.lineTo(64 - 26, 64); ctx.stroke();
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(64, 64); ctx.lineTo(64 + 12, 64 + 34); ctx.stroke();
  const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeLandmarks(scene, rand) {
  const group = new THREE.Group();
  // Lighthouse on the headland point, with a rotating beam.
  const rock = new THREE.Mesh(new THREE.ConeGeometry(150, 30, 12),
    new THREE.MeshStandardMaterial({ color: 0x5a4a42, roughness: 1, flatShading: true }));
  rock.position.set(-900, 8, -700); group.add(rock);
  const white = new THREE.MeshStandardMaterial({ color: 0xf2e3c2, roughness: 0.7 });
  const red = new THREE.MeshStandardMaterial({ color: 0xc23a2e, roughness: 0.7 });
  let ly = 24;
  for (let i = 0; i < 4; i++) {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(5 - i * 0.5, 5.5 - i * 0.5, 9, 12), i % 2 ? red : white);
    band.position.set(-900, ly + 4.5, -700); group.add(band);
    ly += 9;
  }
  const lampRoom = new THREE.Mesh(new THREE.CylinderGeometry(4, 4, 6, 10),
    new THREE.MeshStandardMaterial({ color: 0x2a2438, emissive: 0xffc46a, emissiveIntensity: 2.2 }));
  lampRoom.position.set(-900, ly + 3, -700); group.add(lampRoom);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(5, 5, 10), red);
  cap.position.set(-900, ly + 8.5, -700); group.add(cap);
  const beamGroup = new THREE.Group();
  beamGroup.position.set(-900, ly + 3, -700);
  const beamMat = new THREE.MeshBasicMaterial({ color: 0xffe9a8, transparent: true, opacity: 0.14,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const beam = new THREE.Mesh(new THREE.ConeGeometry(9, 150, 10, 1, true), beamMat);
  beam.rotation.z = Math.PI / 2; beam.position.x = 75;
  beamGroup.add(beam);
  const beam2 = beam.clone(); beam2.rotation.z = -Math.PI / 2; beam2.position.x = -75;
  beamGroup.add(beam2);
  group.add(beamGroup);

  // Clock tower in the city centre.
  const tower = new THREE.Mesh(new THREE.BoxGeometry(18, 96, 18),
    new THREE.MeshStandardMaterial({ color: 0x8a6a4a, roughness: 0.85 }));
  tower.position.set(800, groundHeightAt(800, 250) + 48, 250); group.add(tower);
  const clockTex = makeClockFace();
  for (const side of [1, -1]) {
    const face = new THREE.Mesh(new THREE.PlaneGeometry(13, 13),
      new THREE.MeshBasicMaterial({ map: clockTex }));
    face.position.set(800, groundHeightAt(800, 250) + 82, 250 + side * 9.2);
    if (side < 0) face.rotation.y = Math.PI;
    group.add(face);
  }
  const spire = new THREE.Mesh(new THREE.ConeGeometry(9, 16, 4),
    new THREE.MeshStandardMaterial({ color: 0x2a2438, roughness: 0.7 }));
  spire.position.set(800, groundHeightAt(800, 250) + 104, 250);
  spire.rotation.y = Math.PI / 4; group.add(spire);

  // Domed concert hall on the northern waterfront.
  const hallBase = new THREE.Mesh(new THREE.CylinderGeometry(20, 22, 13, 14),
    new THREE.MeshStandardMaterial({ color: 0xe8d8b8, roughness: 0.8 }));
  hallBase.position.set(450, groundHeightAt(450, -600) + 6.5, -600); group.add(hallBase);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(19, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0xd9a83c, roughness: 0.35, metalness: 0.55, emissive: 0x7a4a1a, emissiveIntensity: 0.4 }));
  dome.position.set(450, groundHeightAt(450, -600) + 13, -600); group.add(dome);
  const hallSpire = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 12, 6),
    new THREE.MeshStandardMaterial({ color: 0x2a2438 }));
  hallSpire.position.set(450, groundHeightAt(450, -600) + 36, -600); group.add(hallSpire);

  // Ferris wheel on the waterfront promenade, turning slowly.
  const wheelGroup = new THREE.Group();
  wheelGroup.position.set(280, groundHeightAt(280, -650) + 42, -650);
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0xffd76a, emissive: 0xff9a3c, emissiveIntensity: 0.7, roughness: 0.5 });
  const rim = new THREE.Mesh(new THREE.TorusGeometry(40, 1.4, 8, 40), wheelMat);
  wheelGroup.add(rim);
  for (let i = 0; i < 8; i++) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(1.2, 78, 1.2), wheelMat);
    spoke.rotation.z = (i / 8) * Math.PI;
    wheelGroup.add(spoke);
    const gondola = new THREE.Mesh(new THREE.BoxGeometry(6, 4.5, 4.5),
      new THREE.MeshStandardMaterial({ color: 0xff5a3c, emissive: 0x992200, emissiveIntensity: 0.5 }));
    const a = (i / 8) * Math.PI * 2;
    gondola.position.set(Math.cos(a) * 40, Math.sin(a) * 40, 0);
    wheelGroup.add(gondola);
  }
  const legMat = new THREE.MeshStandardMaterial({ color: 0x3a3444, roughness: 0.7 });
  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(3, 46, 3), legMat);
    leg.position.set(side * 16, -21, 0); leg.rotation.z = side * 0.35;
    wheelGroup.add(leg);
  }
  group.add(wheelGroup);
  scene.add(group);
  return { group, beamGroup, wheelGroup };
}

function makeRunwayCoast(scene, rand) {
  const g = new THREE.Group();
  const strip = new THREE.Mesh(
    new THREE.BoxGeometry(RUNWAY.width, 2, RUNWAY.length),
    new THREE.MeshStandardMaterial({ color: 0x2e2e38, roughness: 0.9 })
  );
  strip.position.set(RUNWAY.x, 9, RUNWAY.z); g.add(strip);
  // Centre dashes and threshold bars.
  const dashMat = new THREE.MeshBasicMaterial({ color: 0xfff2c0 });
  for (let z = -RUNWAY.length / 2 + 30; z < RUNWAY.length / 2 - 20; z += 40) {
    const dash = new THREE.Mesh(new THREE.BoxGeometry(2, 0.4, 16), dashMat);
    dash.position.set(RUNWAY.x, 10.2, RUNWAY.z + z); g.add(dash);
  }
  // Edge lights: warm amber dots down both sides.
  const lightMat = new THREE.MeshBasicMaterial({ color: 0xffc24d });
  const lightGeo = new THREE.SphereGeometry(1.6, 6, 6);
  for (let z = -RUNWAY.length / 2; z <= RUNWAY.length / 2; z += 35) {
    for (const side of [-1, 1]) {
      const lamp = new THREE.Mesh(lightGeo, lightMat);
      lamp.position.set(RUNWAY.x + side * (RUNWAY.width / 2 + 3), 10.5, RUNWAY.z + z);
      g.add(lamp);
    }
  }
  // Approach lights fanning out past the threshold. They sit ON the ground
  // now: the earlier wide pink planks floated 2 m up and read as detached
  // rectangles, so these are narrow amber bars resting on the airfield
  // plateau, the same warm amber as the runway edge lights.
  for (let i = 1; i <= 5; i++) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(10, 0.35, 1.0),
      new THREE.MeshBasicMaterial({ color: 0xffc46a }));
    bar.position.set(RUNWAY.x, 8.35, RUNWAY.z + RUNWAY.length / 2 + i * 28);
    g.add(bar);
  }
  // Coastal terminal with lit windows + a control tower.
  const winMat = new THREE.MeshStandardMaterial({ color: 0xf2d8a8, emissive: 0xffb52e, emissiveIntensity: 0.8, roughness: 0.85 });
  const terminal = new THREE.Mesh(new THREE.BoxGeometry(26, 9, 14), winMat);
  terminal.position.set(RUNWAY.x + 46, 12.5, RUNWAY.z + 60); g.add(terminal);
  const towerBase = new THREE.Mesh(new THREE.CylinderGeometry(3, 4, 26, 8),
    new THREE.MeshStandardMaterial({ color: 0xd8c8a8, roughness: 0.8 }));
  towerBase.position.set(RUNWAY.x - 44, 21, RUNWAY.z - 40); g.add(towerBase);
  const cab = new THREE.Mesh(new THREE.CylinderGeometry(5.5, 4.5, 6, 8),
    new THREE.MeshStandardMaterial({ color: 0x2a4a6e, emissive: 0xffb35c, emissiveIntensity: 1.2, roughness: 0.3 }));
  cab.position.set(RUNWAY.x - 44, 37, RUNWAY.z - 40); g.add(cab);
  // Windsock.
  const sockPole = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 14, 6),
    new THREE.MeshStandardMaterial({ color: 0xdddddd }));
  sockPole.position.set(RUNWAY.x - 40, 15, RUNWAY.z - 80); g.add(sockPole);
  const sock = new THREE.Mesh(new THREE.ConeGeometry(2.2, 9, 8),
    new THREE.MeshStandardMaterial({ color: 0xff7a3c, emissive: 0x993311, emissiveIntensity: 0.5 }));
  sock.rotation.z = -Math.PI / 2; sock.position.set(RUNWAY.x - 34, 21, RUNWAY.z - 80); g.add(sock);
  scene.add(g);
  return g;
}

function makeRing(x, y, z, index) {
  const group = new THREE.Group();
  const torus = new THREE.Mesh(
    new THREE.TorusGeometry(26, 2.4, 12, 40),
    new THREE.MeshStandardMaterial({ color: 0xffb52e, emissive: 0xff9a1e, emissiveIntensity: 1.4, roughness: 0.3, metalness: 0.4 })
  );
  group.add(torus);
  const label = makeRingLabel(String(index + 1));
  label.position.set(0, 34, 0); group.add(label);
  group.position.set(x, y, z);
  return group;
}

function makeRingLabel(text) {
  const canvas = document.createElement('canvas');
  canvas.width = 128; canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffd76a'; ctx.beginPath(); ctx.arc(64, 64, 56, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#5a2a00'; ctx.font = 'bold 64px Verdana, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, 64, 68);
  const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
  sprite.scale.set(18, 18, 1);
  return sprite;
}

function makeClouds(scene, rand) {
  const clouds = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0xffd9c0, roughness: 1, transparent: true, opacity: 0.92, emissive: 0xe0705a, emissiveIntensity: 0.5 });
  for (let i = 0; i < 26; i++) {
    const cloud = new THREE.Group();
    const puffs = 3 + Math.floor(rand() * 4);
    for (let j = 0; j < puffs; j++) {
      const s = 18 + rand() * 30;
      const puff = new THREE.Mesh(new THREE.SphereGeometry(s, 10, 8), mat);
      puff.position.set((rand() - 0.5) * 90, (rand() - 0.5) * 10, (rand() - 0.5) * 40);
      puff.scale.y = 0.45;
      cloud.add(puff);
    }
    cloud.position.set((rand() - 0.5) * 5200, 320 + rand() * 220, (rand() - 0.5) * 5200);
    clouds.add(cloud);
  }
  scene.add(clouds);
  return clouds;
}

function makeBirds(scene, rand) {
  const birds = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: 0x1c1030 });
  // Small gulls now, not 14-metre chevrons: the old 7 m wings read as big
  // flat black artifacts whenever one crossed near the camera.
  for (let i = 0; i < 10; i++) {
    const bird = new THREE.Group();
    const wingGeo = new THREE.PlaneGeometry(4, 1.2);
    const left = new THREE.Mesh(wingGeo, mat); left.position.x = -2;
    const right = new THREE.Mesh(wingGeo, mat); right.position.x = 2;
    bird.add(left); bird.add(right);
    bird.userData = { left, right, phase: rand() * Math.PI * 2, speed: 0.4 + rand() * 0.3,
      cx: (rand() - 0.5) * 2000, cz: (rand() - 0.5) * 2000, r: 200 + rand() * 300, h: 120 + rand() * 120 };
    birds.add(bird);
  }
  scene.add(birds);
  return birds;
}

export function buildWorld(scene, seed = 1) {
  const rand = mulberry32(seed);
  // Thick warm haze: the city melts into gold at distance.
  scene.fog = new THREE.FogExp2(0xdd7a4e, 0.00030);
  const hemi = new THREE.HemisphereLight(0xffb37a, 0x3a4a6e, 1.15);
  scene.add(hemi);
  const sunLight = new THREE.DirectionalLight(0xffb36b, 2.2);
  sunLight.position.set(-3000, 900, -4200);
  scene.add(sunLight);
  const amb = new THREE.AmbientLight(0x604a7a, 0.5);
  scene.add(amb);

  makeSunsetSky(scene);
  makeSea(scene);
  makeLandmass(scene);
  makeCity(scene, rand);
  makeStreetLights(scene, rand);
  makePromenade(scene, rand);
  const harbour = makeHarbour(scene, rand);
  const landmarks = makeLandmarks(scene, rand);
  makeRunwayCoast(scene, rand);
  const clouds = makeClouds(scene, rand);
  const birds = makeBirds(scene, rand);

  const ringMeshes = RING_COURSE.map((r, i) => {
    const m = makeRing(r.x, r.y, r.z, i);
    scene.add(m);
    return m;
  });

  return { clouds, birds, ringMeshes, rand,
    beamGroup: landmarks.beamGroup, wheelGroup: landmarks.wheelGroup, boats: harbour.boats };
}

export function animateWorld(world, elapsed) {
  world.clouds.children.forEach((c, i) => { c.position.x += 0.35 + (i % 3) * 0.12; if (c.position.x > 2800) c.position.x = -2800; });
  world.birds.children.forEach((b) => {
    const u = b.userData;
    const a = elapsed * u.speed + u.phase;
    b.position.set(u.cx + Math.cos(a) * u.r, u.h + Math.sin(elapsed * 0.8 + u.phase) * 8, u.cz + Math.sin(a) * u.r);
    b.rotation.y = -a;
    const flap = Math.sin(elapsed * 6 + u.phase) * 0.55;
    u.left.rotation.z = flap; u.right.rotation.z = -flap;
  });
  world.ringMeshes.forEach((ring, i) => {
    ring.rotation.y = elapsed * 0.4 + i;
    const s = 1 + Math.sin(elapsed * 2 + i * 1.3) * 0.04;
    ring.scale.set(s, s, s);
  });
  if (world.beamGroup) world.beamGroup.rotation.y = elapsed * 0.5;
  if (world.wheelGroup) world.wheelGroup.rotation.z = elapsed * 0.12;
  if (world.boats) world.boats.forEach((boat, i) => {
    boat.position.y = Math.sin(elapsed * 0.7 + i * 1.7) * 0.5;
    boat.rotation.z = Math.sin(elapsed * 0.5 + i) * 0.02;
  });
}
