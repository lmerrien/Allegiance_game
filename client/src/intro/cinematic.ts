// @ts-nocheck
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

// ============================================================================
// Allegiance — opening sequence prototype
//   1. 3D war room: the player walks in, the camera glides over the table and ends looking straight down.
//   2. The last 3D frame is exactly the game's overview of the map (same rectangle, same colours) -> cross-fade.
//   3. 2D map view: same zoom as MapView.intro(): whole world -> the player's castle (3.6 s, same easing).
// ============================================================================

const WD = 300;                                   // world size in d
const T3D = 7.2;                                  // length of the 3D shot, in seconds

// ---------- helpers ----------
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const hueDeg = (i) => (i * 137.508) % 360;
const mk = (w, h, fn) => { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); return c; };
const tex = (c, rep, aniso = 8) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; if (rep) t.repeat.set(rep[0], rep[1]); t.anisotropy = aniso; return t; };
const loadImg = (src) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });

// ---------- procedural textures ----------
function stoneTex() {
  const r = rng(7);
  return mk(1024, 1024, (g, w, h) => {
    g.fillStyle = '#4a443c'; g.fillRect(0, 0, w, h);
    const rows = 8, rh = h / rows;
    for (let j = 0; j < rows; j++) {
      const n = 4, off = (j % 2) * (w / n / 2); let x = -off;
      for (let i = 0; i <= n; i++) {
        const bw = w / n, l = 52 + r() * 14, warm = 28 + r() * 8;
        g.fillStyle = `hsl(${warm},9%,${l}%)`; g.fillRect(x + 3, j * rh + 3, bw - 6, rh - 6);
        const grd = g.createLinearGradient(0, j * rh, 0, (j + 1) * rh); grd.addColorStop(0, 'rgba(255,255,255,.10)'); grd.addColorStop(1, 'rgba(0,0,0,.18)');
        g.fillStyle = grd; g.fillRect(x + 3, j * rh + 3, bw - 6, rh - 6);
        x += bw;
      }
    }
    for (let k = 0; k < 9000; k++) { g.fillStyle = r() < .5 ? 'rgba(0,0,0,.07)' : 'rgba(255,240,220,.05)'; g.fillRect(r() * w, r() * h, 1 + r() * 3, 1 + r() * 3); }
  });
}
function floorTex() {
  const r = rng(11);
  return mk(1024, 1024, (g, w, h) => {
    const n = 8, pw = w / n;
    for (let i = 0; i < n; i++) {
      let y = -r() * 300;
      while (y < h) {
        const len = 260 + r() * 340, l = 20 + r() * 9;
        g.fillStyle = `hsl(${26 + r() * 6},${34 + r() * 8}%,${l}%)`; g.fillRect(i * pw + 1.5, y + 1.5, pw - 3, len - 3);
        for (let k = 0; k < 14; k++) { g.strokeStyle = `rgba(0,0,0,${.05 + r() * .09})`; g.lineWidth = 1; g.beginPath(); const gx = i * pw + 4 + r() * (pw - 8); g.moveTo(gx, y); g.bezierCurveTo(gx + (r() - .5) * 6, y + len * .33, gx + (r() - .5) * 6, y + len * .66, gx + (r() - .5) * 4, y + len); g.stroke(); }
        y += len;
      }
    }
  });
}
function rugTex() {
  return mk(1024, 1024, (g, w, h) => {
    g.fillStyle = '#5c1c1a'; g.fillRect(0, 0, w, h);
    const band = (m, c, lw) => { g.strokeStyle = c; g.lineWidth = lw; g.strokeRect(m, m, w - 2 * m, h - 2 * m); };
    band(30, '#c9a14a', 8); band(60, '#2a1410', 26); band(110, '#c9a14a', 4); band(130, '#7a2a22', 30);
    g.save(); g.translate(w / 2, h / 2); g.strokeStyle = 'rgba(201,161,74,.55)'; g.lineWidth = 3;
    for (let k = 0; k < 6; k++) { const s = 340 - k * 50; g.beginPath(); g.moveTo(0, -s); g.lineTo(s, 0); g.lineTo(0, s); g.lineTo(-s, 0); g.closePath(); g.stroke(); }
    g.restore();
    const r = rng(3); for (let k = 0; k < 20000; k++) { g.fillStyle = r() < .5 ? 'rgba(0,0,0,.06)' : 'rgba(255,230,200,.04)'; g.fillRect(r() * w, r() * h, 2, 2); }
  });
}
function skyTex() {
  const r = rng(5);
  return mk(512, 768, (g, w, h) => {
    const grd = g.createLinearGradient(0, 0, 0, h); grd.addColorStop(0, '#1b2a55'); grd.addColorStop(.55, '#46689a'); grd.addColorStop(1, '#c79a76'); g.fillStyle = grd; g.fillRect(0, 0, w, h);
    for (let k = 0; k < 120; k++) { g.fillStyle = `rgba(255,255,255,${r() * .8})`; g.fillRect(r() * w, r() * h * .55, 1.5, 1.5); }
    g.fillStyle = '#16192a'; g.beginPath(); g.moveTo(0, h); g.lineTo(0, h * .86); for (let x = 0; x <= w; x += 32) g.lineTo(x, h * (.82 + r() * .07)); g.lineTo(w, h); g.fill();
    g.fillStyle = '#0e1020'; g.fillRect(w * .62, h * .62, 44, h * .3); g.beginPath(); g.moveTo(w * .62 - 6, h * .62); g.lineTo(w * .62 + 22, h * .55); g.lineTo(w * .62 + 50, h * .62); g.fill();
    g.fillStyle = '#ffd98a'; g.fillRect(w * .62 + 14, h * .68, 8, 12);
    g.fillStyle = '#f3efe0'; g.beginPath(); g.arc(w * .28, h * .2, 26, 0, 7); g.fill();
  });
}
function bannerTex(i) {
  return mk(256, 640, (g, w, h) => {
    const hd = hueDeg(i); g.fillStyle = `hsl(${hd},52%,34%)`; g.fillRect(0, 0, w, h);
    g.fillStyle = `hsl(${hd},40%,24%)`; g.fillRect(0, 0, 14, h); g.fillRect(w - 14, 0, 14, h);
    g.fillStyle = '#d9b45a'; g.fillRect(0, 0, w, 16);
    g.save(); g.translate(w / 2, 260);
    g.fillStyle = `hsl(${hd},48%,52%)`; g.strokeStyle = '#d9b45a'; g.lineWidth = 8;
    g.beginPath(); g.moveTo(-84, -112); g.lineTo(84, -112); g.lineTo(84, 24); g.quadraticCurveTo(84, 112, 0, 156); g.quadraticCurveTo(-84, 112, -84, 24); g.closePath(); g.fill(); g.stroke();
    g.strokeStyle = '#f0dfa4'; g.lineWidth = 16; g.beginPath(); g.moveTo(-84, 8); g.lineTo(0, -54); g.lineTo(84, 8); g.stroke();
    g.restore();
    g.fillStyle = '#d9b45a'; g.beginPath(); g.moveTo(0, h); g.lineTo(w / 2, h - 90); g.lineTo(w, h); g.lineTo(w, h + 2); g.lineTo(0, h + 2); g.fill();
    g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.moveTo(0, h); g.lineTo(w / 2, h - 70); g.lineTo(w, h); g.closePath(); g.fill();
  });
}
function glowTex() {
  return mk(128, 128, (g, w, h) => { const gr = g.createRadialGradient(64, 70, 2, 64, 64, 62); gr.addColorStop(0, 'rgba(255,250,215,1)'); gr.addColorStop(.18, 'rgba(255,205,110,.95)'); gr.addColorStop(.5, 'rgba(255,120,30,.35)'); gr.addColorStop(1, 'rgba(255,80,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
}
function shaftTex() {
  return mk(64, 256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(180,205,255,.55)'); gr.addColorStop(1, 'rgba(180,205,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); const gx = g.createLinearGradient(0, 0, w, 0); gx.addColorStop(0, 'rgba(0,0,0,1)'); gx.addColorStop(.5, 'rgba(0,0,0,0)'); gx.addColorStop(1, 'rgba(0,0,0,1)'); g.globalCompositeOperation = 'destination-out'; g.fillStyle = gx; g.fillRect(0, 0, w, h); });
}

// ---------- main ----------
export interface Cinematic {
  /** Starts the shot; onEnd fires once, when the last frame (top-down, whole map) is on screen. */
  start(): void; skip(): void; setMap(c: HTMLCanvasElement): void; dispose(): void; renderAt(t: number): void;
}

/** The opening shot: a 3D war room, ending straight above the map framed exactly like MapView.overview(). */
export async function createCinematic(cv3: HTMLCanvasElement, o: { mapCanvas: HTMLCanvasElement; woodUrl: string; onEnd: () => void }): Promise<Cinematic> {
  const imgWood = await loadImg(o.woodUrl);
  const renderer = new THREE.WebGLRenderer({ canvas: cv3, antialias: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x07060a);
  scene.fog = new THREE.FogExp2(0x0b0907, 0.035);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.16;

  const FOV = 50;
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 60);

  // ----- dimensions (metres) -----
  const TABLE_Y = 0.92, SHEET = 2.6, DM = SHEET / WD;                 // metres per d
  const sheetY = TABLE_Y + 0.012;
  const toWorld = (dx, dy) => new THREE.Vector3((dx - WD / 2) * DM, sheetY, (dy - WD / 2) * DM);

  // ----- room -----
  const room = new THREE.Group(); scene.add(room);
  const RW = 11, RD = 14, RH = 5.2;
  const stone = stoneTex();
  const wallMat = (rx, ry) => { const t = tex(stone, [rx, ry]); const bt = new THREE.CanvasTexture(stone); bt.wrapS = bt.wrapT = THREE.RepeatWrapping; bt.repeat.set(rx, ry); return new THREE.MeshStandardMaterial({ map: t, bumpMap: bt, bumpScale: 2.2, roughness: .95, color: 0xb8aea0 }); };
  const wall = (w, h, mat, pos, ry) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.copy(pos); m.rotation.y = ry; m.receiveShadow = true; room.add(m); return m; };
  wall(RW, RH, wallMat(RW / 3.2, RH / 3.2), new THREE.Vector3(0, RH / 2, -RD / 2), 0);                // far
  wall(RW, RH, wallMat(RW / 3.2, RH / 3.2), new THREE.Vector3(0, RH / 2, RD / 2), Math.PI);          // behind the camera
  wall(RD, RH, wallMat(RD / 3.2, RH / 3.2), new THREE.Vector3(-RW / 2, RH / 2, 0), Math.PI / 2);      // left
  wall(RD, RH, wallMat(RD / 3.2, RH / 3.2), new THREE.Vector3(RW / 2, RH / 2, 0), -Math.PI / 2);     // right
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(RW, RD), new THREE.MeshStandardMaterial({ map: tex(floorTex(), [RW / 4, RD / 4]), roughness: .7, color: 0xc9b9a6 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; room.add(floor);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(RW, RD), new THREE.MeshStandardMaterial({ color: 0x2a2018, roughness: 1 }));
  ceil.rotation.x = Math.PI / 2; ceil.position.y = RH; room.add(ceil);
  const beamMat = new THREE.MeshStandardMaterial({ color: 0x3a2716, roughness: .85 });
  for (let z = -RD / 2 + 1.5; z < RD / 2; z += 3) { const b = new THREE.Mesh(new THREE.BoxGeometry(RW, .32, .38), beamMat); b.position.set(0, RH - .16, z); room.add(b); }
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 5.4), new THREE.MeshStandardMaterial({ map: tex(rugTex()), roughness: 1 }));
  rug.rotation.x = -Math.PI / 2; rug.position.y = .008; rug.receiveShadow = true; room.add(rug);

  // window with a night sky on the far wall
  const winG = new THREE.Group(); winG.position.set(0, 2.5, -RD / 2 + .02); room.add(winG);
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 2.9), new THREE.MeshBasicMaterial({ map: tex(skyTex()), fog: false })); glass.position.z = .01; winG.add(glass);
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x2c2017, roughness: .8 });
  const fb = (w, h, d, x, y, z = .06) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), frameMat); m.position.set(x, y, z); m.castShadow = false; winG.add(m); };
  fb(.14, 3.05, .16, -.92, 0); fb(.14, 3.05, .16, .92, 0); fb(1.98, .14, .16, 0, 1.52); fb(1.98, .14, .16, 0, -1.52); fb(.06, 2.9, .1, 0, 0); fb(1.7, .06, .1, 0, .3); fb(1.7, .06, .1, 0, -.6);
  const sill = new THREE.Mesh(new THREE.BoxGeometry(2.3, .12, .5), new THREE.MeshStandardMaterial({ color: 0x6a6258, roughness: .9 })); sill.position.set(0, -1.52, .2); winG.add(sill);
  const moon = new THREE.DirectionalLight(0x8fa9e6, .55); moon.position.set(-1, 4, -8); moon.target.position.set(0, .8, 0); scene.add(moon, moon.target);
  const shaftT = tex(shaftTex()); const shafts = [];
  for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(.55, 6), new THREE.MeshBasicMaterial({ map: shaftT, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: .13, fog: false })); m.position.set(-.5 + i * .55, 1.9, -RD / 2 + 1.9); m.rotation.x = -.62; m.rotation.z = (i - 1) * .03; scene.add(m); shafts.push(m); }

  // banners and shields
  const mkBanner = (i, x, y, z, ry) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(.9, 2.25), new THREE.MeshStandardMaterial({ map: tex(bannerTex(i)), roughness: .9, transparent: true, alphaTest: .5, side: THREE.DoubleSide })); m.position.set(x, y, z); m.rotation.y = ry; room.add(m); const rod = new THREE.Mesh(new THREE.CylinderGeometry(.025, .025, 1.1, 8), new THREE.MeshStandardMaterial({ color: 0x8a6a2a, metalness: .6, roughness: .4 })); rod.rotation.z = Math.PI / 2; rod.position.set(x, y + 1.14, z + (ry === 0 ? .03 : 0)); if (ry !== 0) { rod.rotation.set(0, ry, 0); rod.rotation.z = Math.PI / 2; } room.add(rod); };
  mkBanner(20, -2.9, 2.8, -RD / 2 + .04, 0); mkBanner(0, 2.9, 2.8, -RD / 2 + .04, 0);
  mkBanner(7, -RW / 2 + .04, 2.8, -2.5, Math.PI / 2); mkBanner(13, -RW / 2 + .04, 2.8, 2.8, Math.PI / 2);
  mkBanner(3, RW / 2 - .04, 2.8, -2.5, -Math.PI / 2); mkBanner(11, RW / 2 - .04, 2.8, 2.8, -Math.PI / 2);

  // fireplace on the left wall
  const fp = new THREE.Group(); fp.position.set(-RW / 2 + .5, 0, -.6); room.add(fp);
  const fpStone = new THREE.MeshStandardMaterial({ color: 0x6b645a, roughness: .95 });
  const fpb = (w, h, d, x, y, z, mat = fpStone) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); fp.add(m); return m; };
  fpb(1, 2.6, .5, 0, 1.3, -1.35); fpb(1, 2.6, .5, 0, 1.3, 1.35); fpb(1.15, .5, 3.2, 0, 2.8, 0); fpb(.4, 1.4, 2.2, -.28, .7, 0, new THREE.MeshStandardMaterial({ color: 0x120e0b, roughness: 1 }));
  fpb(.7, .2, 1.6, .05, .1, 0, new THREE.MeshStandardMaterial({ color: 0x1b1510 }));
  // logs
  const logM = new THREE.MeshStandardMaterial({ color: 0x2a1a0e, roughness: 1 }); for (let i = 0; i < 3; i++) { const l = new THREE.Mesh(new THREE.CylinderGeometry(.07, .08, .9, 8), logM); l.rotation.x = Math.PI / 2; l.rotation.z = (i - 1) * .35; l.position.set(0, .3 + (i % 2) * .08, (i - 1) * .22); fp.add(l); }

  // spear rack and shields (right wall)
  const rack = new THREE.Group(); rack.position.set(RW / 2 - .45, 0, -4.4); room.add(rack);
  const wd = new THREE.MeshStandardMaterial({ color: 0x5a3c20, roughness: .8 }), steel = new THREE.MeshStandardMaterial({ color: 0x9aa0a8, metalness: .9, roughness: .35 });
  const rb = new THREE.Mesh(new THREE.BoxGeometry(.3, .12, 2), wd); rb.position.set(0, .5, 0); rack.add(rb); const rb2 = rb.clone(); rb2.position.y = 1.6; rack.add(rb2);
  for (let i = 0; i < 6; i++) { const sp = new THREE.Mesh(new THREE.CylinderGeometry(.022, .022, 2.9, 8), wd); sp.position.set(0, 1.4, -.8 + i * .32); sp.rotation.z = .04; rack.add(sp); const tip = new THREE.Mesh(new THREE.ConeGeometry(.045, .26, 8), steel); tip.position.set(-.06, 2.97, -.8 + i * .32); rack.add(tip); }
  const shield = (x, y, z, ry, hd) => { const g = new THREE.Group(); const m = new THREE.Mesh(new THREE.CylinderGeometry(.42, .42, .06, 28), new THREE.MeshStandardMaterial({ color: new THREE.Color(`hsl(${hd},45%,32%)`), roughness: .6, metalness: .1 })); m.rotation.x = Math.PI / 2; g.add(m); const boss = new THREE.Mesh(new THREE.SphereGeometry(.1, 16, 12, 0, 6.3, 0, 1.6), new THREE.MeshStandardMaterial({ color: 0xc9a14a, metalness: .85, roughness: .35 })); boss.rotation.x = Math.PI / 2; boss.position.z = .03; g.add(boss); const rim = new THREE.Mesh(new THREE.TorusGeometry(.42, .02, 8, 40), steel); rim.position.z = .02; g.add(rim); g.position.set(x, y, z); g.rotation.y = ry; room.add(g); };
  shield(RW / 2 - .06, 3.0, 1.2, -Math.PI / 2, hueDeg(9)); shield(RW / 2 - .06, 3.0, -1.2, -Math.PI / 2, hueDeg(5));

  // big storage chest in a corner
  const cornerChest = new THREE.Mesh(new THREE.BoxGeometry(1.1, .6, .6), new THREE.MeshStandardMaterial({ color: 0x4e3320, roughness: .8 })); cornerChest.position.set(RW / 2 - .7, .3, 4.8); cornerChest.castShadow = true; room.add(cornerChest);

  // ----- table -----
  const woodTex = new THREE.Texture(imgWood); woodTex.needsUpdate = true; woodTex.colorSpace = THREE.SRGBColorSpace; woodTex.wrapS = woodTex.wrapT = THREE.RepeatWrapping; woodTex.repeat.set(2, 2); woodTex.anisotropy = 8;
  const woodMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: .62, color: 0xb59a86 });
  const TW = 3.5;
  const top = new THREE.Mesh(new THREE.BoxGeometry(TW, .1, TW), woodMat); top.position.y = TABLE_Y - .05; top.castShadow = top.receiveShadow = true; room.add(top);
  const apron = new THREE.Mesh(new THREE.BoxGeometry(TW - .5, .22, TW - .5), woodMat); apron.position.y = TABLE_Y - .21; room.add(apron);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(.24, TABLE_Y - .1, .24), woodMat); leg.position.set(sx * (TW / 2 - .26), (TABLE_Y - .1) / 2, sz * (TW / 2 - .26)); leg.castShadow = true; room.add(leg); }
  // map sheet: paper slab with the baked map on it
  const paper = new THREE.Mesh(new THREE.BoxGeometry(SHEET + .05, .008, SHEET + .05), new THREE.MeshStandardMaterial({ color: 0xcdbf98, roughness: .95 }));
  paper.position.y = TABLE_Y + .004; paper.receiveShadow = true; paper.castShadow = true; room.add(paper);
  let mapT = new THREE.CanvasTexture(o.mapCanvas); mapT.colorSpace = THREE.SRGBColorSpace; mapT.anisotropy = 8; mapT.generateMipmaps = true; mapT.minFilter = THREE.LinearMipmapLinearFilter;
  const mapMat = new THREE.MeshStandardMaterial({ map: mapT, roughness: .92, metalness: 0, emissive: 0xffffff, emissiveMap: mapT, emissiveIntensity: 0, toneMapped: false });
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(SHEET, SHEET), mapMat);
  sheet.rotation.x = -Math.PI / 2; sheet.position.y = TABLE_Y + .0085; sheet.receiveShadow = true; room.add(sheet);
  // brass weights on the corners
  const brass = new THREE.MeshStandardMaterial({ color: 0xc89b3c, metalness: .9, roughness: .32 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const gW = new THREE.Group(); gW.position.set(sx * (SHEET / 2 + .13), TABLE_Y, sz * (SHEET / 2 + .13));   // on the wood, off the sheet: the last frame shows the map corner
    const b = new THREE.Mesh(new THREE.CylinderGeometry(.045, .055, .05, 24), brass); b.position.y = .025; b.castShadow = true; gW.add(b);
    const d = new THREE.Mesh(new THREE.SphereGeometry(.045, 20, 12, 0, 6.3, 0, 1.57), brass); d.position.y = .05; d.castShadow = true; gW.add(d);
    room.add(gW);
  }

  // ----- props on the table's near edge (the game's drawer, laid out on the wood) -----
  const props = new THREE.Group(); room.add(props);
  const leather = new THREE.MeshStandardMaterial({ color: 0x7b4a2b, roughness: .7 });
  const pap = new THREE.MeshStandardMaterial({ color: 0xe9d9a6, roughness: .9 });
  const woodM2 = new THREE.MeshStandardMaterial({ color: 0x8b5e34, roughness: .7 });
  const at = (m, x, y, z) => { m.position.set(x, y, z); return m; };
  const cast = (m) => { m.castShadow = true; m.receiveShadow = true; return m; };
  const PZ = SHEET / 2 + .23;       // z of the prop row
  const put = (g, x, z, ry = 0) => { g.position.set(x, TABLE_Y, z); g.rotation.y = ry; props.add(g); return g; };
  { // book
    const g = new THREE.Group();
    g.add(cast(at(new THREE.Mesh(new THREE.BoxGeometry(.2, .05, .27), leather), 0, .025, 0)));
    g.add(at(new THREE.Mesh(new THREE.BoxGeometry(.185, .036, .255), pap), .004, .026, 0));
    const em = new THREE.Mesh(new THREE.PlaneGeometry(.07, .09), new THREE.MeshStandardMaterial({ color: 0xc89b3c, metalness: .8, roughness: .4 })); em.rotation.x = -Math.PI / 2; em.position.set(0, .0505, 0); g.add(em);
    for (const z of [-.08, .08]) { const cl = new THREE.Mesh(new THREE.BoxGeometry(.21, .008, .02), brass); cl.position.set(0, .05, z); g.add(cl); }
    put(g, -.95, PZ, .22);
  }
  { // chest
    const g = new THREE.Group(); g.add(cast(at(new THREE.Mesh(new THREE.BoxGeometry(.34, .15, .22), woodM2), 0, .075, 0)));
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(.11, .11, .34, 20, 1, false, 0, Math.PI), woodM2); lid.rotation.z = Math.PI / 2; lid.rotation.y = Math.PI / 2; lid.position.set(0, .15, 0); lid.scale.set(1, 1, 1); g.add(cast(lid));
    for (const x of [-.11, .11]) { const bd = new THREE.Mesh(new THREE.BoxGeometry(.024, .16, .225), brass); bd.position.set(x, .08, 0); g.add(bd); }
    const lk = new THREE.Mesh(new THREE.BoxGeometry(.04, .05, .02), brass); lk.position.set(0, .15, .115); g.add(lk);
    put(g, -.45, PZ, -.1);
  }
  { // pile of letters with a wax seal
    const g = new THREE.Group(); const r = rng(9);
    for (let i = 0; i < 7; i++) { const s = cast(new THREE.Mesh(new THREE.BoxGeometry(.2, .004, .27), pap)); s.position.set((r() - .5) * .02, .003 + i * .0045, (r() - .5) * .02); s.rotation.y = (r() - .5) * .45; g.add(s); }
    const wx = new THREE.Mesh(new THREE.CylinderGeometry(.025, .027, .008, 20), new THREE.MeshStandardMaterial({ color: 0xa3322a, roughness: .45 })); wx.position.set(.02, .04, .02); g.add(cast(wx));
    put(g, 0, PZ, .15);
  }
  { // scroll
    const g = new THREE.Group(); const sc = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, .34, 20), pap); sc.rotation.z = Math.PI / 2; sc.position.y = .03; g.add(cast(sc));
    for (const x of [-.17, .17]) { const e = new THREE.Mesh(new THREE.CylinderGeometry(.034, .034, .012, 20), woodM2); e.rotation.z = Math.PI / 2; e.position.set(x, .03, 0); g.add(e); }
    const rb = new THREE.Mesh(new THREE.TorusGeometry(.032, .006, 8, 24), new THREE.MeshStandardMaterial({ color: 0xa3322a, roughness: .6 })); rb.rotation.y = Math.PI / 2; rb.position.set(.03, .03, 0); g.add(rb);
    put(g, .48, PZ, .3);
  }
  { // magnifying glass
    const g = new THREE.Group(); const ring = new THREE.Mesh(new THREE.TorusGeometry(.07, .008, 10, 32), brass); ring.rotation.x = Math.PI / 2; ring.position.y = .012; g.add(cast(ring));
    const lens = new THREE.Mesh(new THREE.CircleGeometry(.068, 32), new THREE.MeshPhysicalMaterial({ color: 0xcfe3ee, roughness: 0, metalness: 0, transparent: true, opacity: .22, envMapIntensity: 1.6 })); lens.rotation.x = -Math.PI / 2; lens.position.y = .013; g.add(lens);
    const hd = new THREE.Mesh(new THREE.CylinderGeometry(.011, .014, .11, 12), woodM2); hd.rotation.z = Math.PI / 2; hd.position.set(.14, .012, 0); g.add(cast(hd));
    put(g, .95, PZ, -.5);
  }
  { // hourglass
    const g = new THREE.Group(); const gl = new THREE.MeshPhysicalMaterial({ color: 0xdde8ee, transparent: true, opacity: .3, roughness: .05, envMapIntensity: 1.5 });
    const c1 = new THREE.Mesh(new THREE.ConeGeometry(.05, .09, 18, 1, true), gl); c1.position.y = .1; g.add(c1); const c2 = new THREE.Mesh(new THREE.ConeGeometry(.05, .09, 18, 1, true), gl); c2.rotation.x = Math.PI; c2.position.y = .19; g.add(c2);
    const sand = new THREE.Mesh(new THREE.ConeGeometry(.04, .06, 18), new THREE.MeshStandardMaterial({ color: 0xd9b45a, roughness: 1 })); sand.position.y = .075; g.add(sand);
    for (const y of [.02, .27]) { const cap = new THREE.Mesh(new THREE.CylinderGeometry(.065, .065, .02, 20), woodM2); cap.position.y = y; g.add(cast(cap)); }
    for (let i = 0; i < 3; i++) { const a = i * 2.094, p = new THREE.Mesh(new THREE.CylinderGeometry(.004, .004, .25, 6), brass); p.position.set(Math.cos(a) * .06, .145, Math.sin(a) * .06); g.add(p); }
    put(g, 1.25, PZ - .05, 0);
  }

  // candelabra on the far corners of the table
  const flames = []; const glow = tex(glowTex());
  const flame = (parent, x, y, z, s = .12) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false })); sp.scale.set(s, s * 1.5, 1); sp.position.set(x, y, z); parent.add(sp); flames.push({ sp, s, ph: Math.random() * 9 }); return sp; };
  const candle = (parent, x, y, z, h = .12) => { const c = new THREE.Mesh(new THREE.CylinderGeometry(.012, .013, h, 10), new THREE.MeshStandardMaterial({ color: 0xf1e6c8, roughness: .8, emissive: 0x3a2a10 })); c.position.set(x, y + h / 2, z); parent.add(c); flame(parent, x, y + h + .03, z, .1); };
  const candLights = [];
  for (const sx of [-1, 1]) {
    const g = new THREE.Group(); g.position.set(sx * 1.55, TABLE_Y, -1.5);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(.07, .09, .03, 20), brass); base.position.y = .015; g.add(cast(base));
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(.015, .022, .3, 12), brass); stem.position.y = .18; g.add(cast(stem));
    for (const dx of [-.1, 0, .1]) { const arm = new THREE.Mesh(new THREE.CylinderGeometry(.008, .008, .1, 8), brass); arm.position.set(dx, .33, 0); g.add(arm); candle(g, dx, .34, 0, .1); }
    const l = new THREE.PointLight(0xffb060, 1.6, 6, 2); l.position.set(0, .5, 0); g.add(l); candLights.push(l);
    room.add(g);
  }

  // chandelier above the table (key light: one shadow-casting spot)
  const chand = new THREE.Group(); chand.position.set(0, 3.7, .2); room.add(chand);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(.62, .03, 10, 48), new THREE.MeshStandardMaterial({ color: 0x1b1713, metalness: .6, roughness: .5 })); ring.rotation.x = Math.PI / 2; chand.add(ring);
  for (let i = 0; i < 8; i++) { const a = i / 8 * 6.2832; const x = Math.cos(a) * .62, z = Math.sin(a) * .62; const cup = new THREE.Mesh(new THREE.CylinderGeometry(.035, .02, .04, 10), brass); cup.position.set(x, .02, z); chand.add(cup); candle(chand, x, .04, z, .16); }
  const chain = new THREE.Mesh(new THREE.CylinderGeometry(.012, .012, RH - 3.7, 6), new THREE.MeshStandardMaterial({ color: 0x1b1713, metalness: .7 })); chain.position.y = (RH - 3.7) / 2; chand.add(chain);
  const spot = new THREE.SpotLight(0xffd9a0, 0, 12, 1.0, .75, 2); spot.position.set(0, 3.65, .2); spot.target.position.set(0, TABLE_Y, .1);
  spot.castShadow = true; spot.shadow.mapSize.set(2048, 2048); spot.shadow.bias = -.00025; spot.shadow.normalBias = .012; spot.shadow.radius = 5; spot.shadow.camera.near = .6; spot.shadow.camera.far = 8;
  scene.add(spot, spot.target);
  const hemi = new THREE.HemisphereLight(0xc9b79a, 0x20160d, 0); scene.add(hemi);
  const fireL = new THREE.PointLight(0xff7a25, 0, 14, 2); fireL.position.set(-RW / 2 + 1.1, 1.0, -.6); scene.add(fireL);
  const fireS = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false })); fireS.scale.set(1.2, 1.6, 1); fireS.position.set(-RW / 2 + .8, .65, -.6); scene.add(fireS);
  const fireS2 = fireS.clone(); fireS2.scale.set(.8, 1.1, 1); fireS2.position.z = -.2; scene.add(fireS2);
  const sconce = []; for (const [x, z, ry] of [[-RW / 2 + .15, 3.9, 1], [RW / 2 - .15, 3.9, -1], [-1.9, -RD / 2 + .15, 0], [1.9, -RD / 2 + .15, 0]]) {
    const l = new THREE.PointLight(0xff9a45, 0, 9, 2); l.position.set(x + (ry ? ry * .3 : 0), 2.4, z + (ry ? 0 : .3)); scene.add(l); sconce.push(l);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false })); sp.scale.set(.32, .5, 1); sp.position.copy(l.position); sp.position.y += .05; scene.add(sp); flames.push({ sp, s: .32, ph: Math.random() * 9, big: true });
    const br = new THREE.Mesh(new THREE.CylinderGeometry(.03, .05, .35, 8), new THREE.MeshStandardMaterial({ color: 0x2a1c10 })); br.position.copy(l.position); br.position.y -= .22; scene.add(br);
  }
  // dust motes
  const dustN = 260, dustG = new THREE.BufferGeometry(), dp = new Float32Array(dustN * 3), dr = rng(21);
  for (let i = 0; i < dustN; i++) { dp[i * 3] = (dr() - .5) * 7; dp[i * 3 + 1] = .6 + dr() * 3.6; dp[i * 3 + 2] = (dr() - .5) * 8; }
  dustG.setAttribute('position', new THREE.BufferAttribute(dp, 3));
  const dust = new THREE.Points(dustG, new THREE.PointsMaterial({ color: 0xffe2b0, size: .016, map: tex(mk(32, 32, (g) => { const gr = g.createRadialGradient(16, 16, 0, 16, 16, 15); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 32, 32); })), transparent: true, opacity: .5, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); scene.add(dust);

  // ----- camera path -----
  // The map is laid out with north (y=0) towards -z. The final camera looks straight down with screen-up = -z.
  let W = 1, H = 1, view = null;
  function computeView() {
    // MapView.clamp(): smin = max(max(cw,ch)/260, cw/W, ch/W)
    const s = Math.max(Math.max(W, H) / 260, W / WD, H / WD);
    const vw = W / s, vh = H / s;
    const cx = vw / 2, cy = vh / 2;                       // same as MapView.overview(): view.x = view.y = 0 (top-left of the world)
    view = { s, vw, vh, cx, cy };
    const visH = vh * DM, Hh = (visH / 2) / Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    const p = toWorld(cx, cy); p.y = sheetY + Hh;
    return p;
  }
  let path = null;
  function buildPath() {
    const endPos = computeView();
    const portrait = H > W;
    const look = (pos, tgt, up = new THREE.Vector3(0, 1, 0)) => { const m = new THREE.Matrix4().lookAt(pos, tgt, up); return new THREE.Quaternion().setFromRotationMatrix(m); };
    const k0 = portrait ? new THREE.Vector3(0, 1.6, 5.6) : new THREE.Vector3(.0, 1.62, 6.2), k1 = portrait ? new THREE.Vector3(.2, 1.5, 3.4) : new THREE.Vector3(.35, 1.55, 3.7), k2 = new THREE.Vector3(.15, 1.75, 2.2), k3 = new THREE.Vector3(0, Math.max(2.1, endPos.y * .62 + .55), .9);
    const pts = [k0, k1, k2, k3, endPos];
    const quats = [
      look(k0, new THREE.Vector3(0, portrait ? 1.05 : 1.1, -1)), look(k1, new THREE.Vector3(0, .95, -.2)), look(k2, new THREE.Vector3(0, .9, -.1)),
      look(k3, new THREE.Vector3(0, .9, -.1)), look(endPos, new THREE.Vector3(endPos.x, sheetY, endPos.z), new THREE.Vector3(0, 0, -1)),
    ];
    path = { curve: new THREE.CatmullRomCurve3(pts, false, 'centripetal'), quats, n: pts.length };
  }
  function poseAt(t) {
    // global progress: soft start, steady glide, soft stop
    const u = clamp(t / T3D, 0, 1), e = .3 * u + .7 * (u < .5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);
    const p = path.curve.getPoint(e); const seg = e * (path.n - 1), i = Math.min(path.n - 2, Math.floor(seg)), f = seg - i;
    const q = path.quats[i].clone().slerp(path.quats[i + 1], sstep(0, 1, f));
    // a little handheld sway while walking, fading out before the end
    const sw = 1 - sstep(.55, .9, u);
    p.x += Math.sin(t * 1.3) * .012 * sw; p.y += Math.sin(t * 2.3) * .01 * sw;
    return { p, q };
  }

  // ----- timeline -----
  function resize() {
    const r = cv3.getBoundingClientRect(); W = Math.max(2, Math.floor(r.width)); H = Math.max(2, Math.floor(r.height));
    const d = Math.min(window.devicePixelRatio || 1, W < 700 ? 1.75 : 2);
    renderer.setPixelRatio(d); renderer.setSize(W, H, false);
    camera.aspect = W / H; camera.fov = FOV; camera.updateProjectionMatrix(); buildPath(); render(cur);
  }
  let cur = 0;
  function render(t) {
    cur = t;
    const tt = Math.min(t, T3D);
    // flat-light ramp: the sheet is lit like a studio card at the end so it matches the 2D canvas
    const k = sstep(T3D - 1.5, T3D - .15, t);
    const ramp = 1 - k;
    mapMat.emissiveIntensity = k; mapMat.color.setScalar(1 - k);
    spot.intensity = 24 * (1 - .1 * k) * ramp + 0.0001; hemi.intensity = .42 + .2 * k;
    const fl = 1 + Math.sin(tt * 9.1) * .06 + Math.sin(tt * 23.7) * .04;
    fireL.intensity = 22 * fl * ramp; for (const l of sconce) l.intensity = 5.2 * (1 + Math.sin(tt * 11 + l.position.x) * .08) * ramp; for (const l of candLights) l.intensity = 1.5 * fl * ramp;
    fireS.material.opacity = ramp; fireS2.material.opacity = ramp;
    fireS.scale.set(1.2 * fl, 1.6 * (1 + Math.sin(tt * 7.3) * .12), 1); fireS2.scale.set(.8 * (2 - fl), 1.1 * (1 + Math.sin(tt * 9.7 + 2) * .15), 1);
    for (const f of flames) { const j = 1 + Math.sin(tt * 13 + f.ph) * .12 + Math.sin(tt * 31 + f.ph * 2) * .07; f.sp.scale.set(f.s * (2 - j) * .9, f.s * 1.5 * j, 1); f.sp.material.opacity = ramp; }
    for (let i = 0; i < shafts.length; i++) shafts[i].material.opacity = (.12 + Math.sin(tt * .5 + i * 2) * .025) * ramp;
    dust.material.opacity = .5 * ramp; { const a = dust.geometry.attributes.position; for (let i = 0; i < dustN; i++) { a.array[i * 3 + 1] += Math.sin(tt * .4 + i) * .0004; a.array[i * 3] += Math.cos(tt * .3 + i * 1.7) * .0003; } a.needsUpdate = true; }
    scene.fog.density = .035 * ramp; scene.background.setScalar(.03 * ramp);
    const { p, q } = poseAt(tt); camera.position.copy(p); camera.quaternion.copy(q);
    renderer.render(scene, camera);
  }

  // ----- player -----
  let t0 = 0, raf = 0, playing = false, ended = false;
  const end = () => { if (ended) return; ended = true; playing = false; cancelAnimationFrame(raf); render(T3D); o.onEnd(); };
  function frame(now) {
    if (!playing) return;
    const t = (now - t0) / 1000;
    if (t >= T3D) { end(); return; }
    render(t); raf = requestAnimationFrame(frame);
  }
  const ro = new ResizeObserver(() => resize()); ro.observe(cv3);
  resize();
  return {
    start() { playing = true; t0 = performance.now(); raf = requestAnimationFrame(frame); },
    skip() { end(); },
    renderAt(t) { playing = false; cancelAnimationFrame(raf); render(t); },
    setMap(c) { const old = mapT; mapT = new THREE.CanvasTexture(c); mapT.colorSpace = THREE.SRGBColorSpace; mapT.anisotropy = 8; mapT.generateMipmaps = true; mapT.minFilter = THREE.LinearMipmapLinearFilter; mapMat.map = mapT; mapMat.emissiveMap = mapT; mapMat.needsUpdate = true; old.dispose(); if (!playing) render(cur); },
    dispose() { playing = false; cancelAnimationFrame(raf); ro.disconnect(); renderer.dispose(); scene.traverse((m) => { if (m.geometry) m.geometry.dispose(); if (m.material) [].concat(m.material).forEach((x) => { for (const k in x) if (x[k] && x[k].isTexture) x[k].dispose(); x.dispose(); }); }); pmrem.dispose(); },
  };
}
