import * as THREE from 'three';
import { MATERIALS } from './materials.js';

export const R = 4.5; // hull radius, metres

/**
 * Wrap geometry in a tagged group. Every descendant mesh inherits `partId` so a
 * raycast on any triangle resolves to the right catalogue entry.
 *
 * @param {string} id       matches an entry in data/vehicle.js PARTS
 * @param {object} opts
 * @param {THREE.Vector3} [opts.explode] offset applied at 100% exploded view
 * @param {boolean} [opts.internal] only visible in cutaway mode
 */
export function part(id, { explode, internal = false } = {}) {
  const g = new THREE.Group();
  g.name = `part:${id}`;
  g.userData.partId = id;
  g.userData.isPart = true;
  g.userData.internal = internal;
  g.userData.explode = explode ? explode.clone() : new THREE.Vector3();
  return g;
}

/** Stamp partId onto everything below a part group (called once after build). */
export function stampParts(root) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    let n = o;
    while (n && !n.userData.isPart) n = n.parent;
    if (n) {
      o.userData.partId = n.userData.partId;
      o.userData.partGroup = n;
    }
  });
}

/** Record each part group's authored position so explode/collapse can lerp. */
export function freezeBasePositions(root) {
  root.traverse((o) => {
    if (o.userData.isPart) o.userData.basePosition = o.position.clone();
  });
}

/* ------------------------------------------------------------ primitives -- */

export function cylinder(rTop, rBottom, height, material, { open = true, segments = 72 } = {}) {
  const g = new THREE.CylinderGeometry(rTop, rBottom, height, segments, 1, open);
  const m = new THREE.Mesh(g, material);
  m.castShadow = m.receiveShadow = true;
  return m;
}

/** A thin ring band, used for reinforcement frames and raceway collars. */
export function band(radius, height, material, { thickness = 0.06, y = 0 } = {}) {
  const m = cylinder(radius + thickness, radius + thickness, height, material);
  m.position.y = y;
  return m;
}

/**
 * Elliptical tank dome. `dir` is +1 for a dome bulging up, -1 for down.
 * Returns a lathe mesh whose apex sits at y = dir * depth.
 */
export function dome(radius, depth, material, dir = 1, { segments = 48 } = {}) {
  const pts = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const a = (t * Math.PI) / 2;
    pts.push(new THREE.Vector2(radius * Math.cos(a), dir * depth * Math.sin(a)));
  }
  const g = new THREE.LatheGeometry(pts, 72);
  return new THREE.Mesh(g, material);
}

/**
 * Ogive nosecone profile as a lathe. Base sits at y=0, apex at y=height.
 * `blunt` rounds the very tip so it does not alias into a needle.
 */
export function ogive(
  radius,
  height,
  material,
  { segments = 40, blunt = 0.22, phiStart = 0, phiLength = Math.PI * 2, scale = 1 } = {}
) {
  const pts = [];
  const rho = (radius * radius + height * height) / (2 * radius);
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const y = t * height * (1 - blunt * 0.02);
    // tangent-ogive radius at station y, measured up from the base:
    // r(0) = radius at the base, r(height) = 0 at the tip
    const inner = rho * rho - y * y;
    let r = Math.sqrt(Math.max(inner, 0)) + radius - rho;
    r = Math.max(r, 0.001);
    pts.push(new THREE.Vector2(r * scale, y));
  }
  // round the apex
  pts[pts.length - 1].x = Math.max(pts[pts.length - 1].x, blunt);
  pts.push(new THREE.Vector2(0.0001, height + blunt * 0.4));
  const g = new THREE.LatheGeometry(pts, 72, phiStart, phiLength);
  const m = new THREE.Mesh(g, material);
  m.castShadow = m.receiveShadow = true;
  return m;
}

/* --------------------------------------------------------------- Raptor --- */

/**
 * One Raptor. Built pointing down: the throat is at y=0 and the nozzle exit at
 * y = -length. `vacuum` swaps in the tall, wide expansion bell.
 */
export function raptor({ vacuum = false, gen = 2 } = {}) {
  const g = new THREE.Group();
  const bellMat = MATERIALS.engineBell();
  const hotMat = MATERIALS.engineHot();
  const pipeMat = MATERIALS.plumbing();

  const exitR = vacuum ? 1.2 : 0.65;
  const len = vacuum ? 3.5 : 1.85;
  const throatR = vacuum ? 0.17 : 0.16;

  // nozzle: bell curve from throat to exit
  const pts = [];
  const steps = 22;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const r = throatR + (exitR - throatR) * Math.pow(t, vacuum ? 0.62 : 0.72);
    pts.push(new THREE.Vector2(r, -t * len));
  }
  const bell = new THREE.Mesh(new THREE.LatheGeometry(pts, 40), bellMat);
  bell.castShadow = true;
  g.add(bell);

  // regenerative cooling channel ribs on the outside of the bell
  const ribCount = vacuum ? 3 : 2;
  for (let i = 1; i <= ribCount; i++) {
    const t = i / (ribCount + 1);
    const r = throatR + (exitR - throatR) * Math.pow(t, vacuum ? 0.62 : 0.72);
    const rib = new THREE.Mesh(new THREE.TorusGeometry(r + 0.015, 0.03, 6, 32), pipeMat);
    rib.rotation.x = Math.PI / 2;
    rib.position.y = -t * len;
    g.add(rib);
  }

  // combustion chamber + throat
  const chamber = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, throatR, 0.62, 24, 1, false),
    hotMat
  );
  chamber.position.y = 0.31;
  g.add(chamber);

  // powerhead block
  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.3, 0.55, 20), pipeMat);
  head.position.y = 0.9;
  g.add(head);

  if (gen >= 3) {
    // Raptor 3 is smooth: a shielding jacket instead of exposed plumbing
    const jacket = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.32, 0.75, 24), bellMat);
    jacket.position.y = 0.72;
    g.add(jacket);
  } else {
    // Raptor 2 turbopumps and lines hanging off the powerhead
    for (const [ang, r] of [
      [0.6, 0.2],
      [2.7, 0.19],
      [4.6, 0.17],
    ]) {
      const pump = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.42, 12), pipeMat);
      pump.position.set(Math.cos(ang) * 0.42, 0.82, Math.sin(ang) * 0.42);
      g.add(pump);
      const line = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.8, 8), pipeMat);
      line.position.set(Math.cos(ang) * 0.42, 0.35, Math.sin(ang) * 0.42);
      g.add(line);
    }
  }

  // gimbal mount stub
  const mount = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.5, 12), pipeMat);
  mount.position.y = 1.35;
  g.add(mount);

  g.userData.exitRadius = exitR;
  g.userData.length = len;
  return g;
}

/* ------------------------------------------------------------- grid fin --- */

/**
 * Lattice control surface. Built in local space with the vehicle axis along Y:
 * span runs +X (radially outward), width runs Z (tangential), and the open
 * cells run along Y so airflow passes straight through.
 */
export function gridFin({ span = 4.1, width = 4.0, depth = 0.55, cellsSpan = 6, cellsWide = 6 } = {}) {
  const g = new THREE.Group();
  const mat = MATERIALS.darkSteel();
  const wall = 0.055;

  const plate = (sx, sy, sz, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    g.add(m);
    return m;
  };

  // outer frame
  plate(span, depth, wall * 2.4, span / 2, 0, width / 2);
  plate(span, depth, wall * 2.4, span / 2, 0, -width / 2);
  plate(wall * 2.4, depth, width, span, 0, 0);
  plate(wall * 2.4, depth, width, 0.05, 0, 0);

  // internal lattice
  for (let i = 1; i < cellsSpan; i++) {
    plate(wall, depth * 0.94, width, (i / cellsSpan) * span, 0, 0);
  }
  for (let i = 1; i < cellsWide; i++) {
    plate(span, depth * 0.94, wall, span / 2, 0, -width / 2 + (i / cellsWide) * width);
  }

  // root hinge and actuator housing
  const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, width * 0.55, 16), mat);
  hinge.rotation.x = Math.PI / 2;
  hinge.position.set(-0.35, 0, 0);
  g.add(hinge);

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 1.4, 12), mat);
  shaft.rotation.z = Math.PI / 2;
  shaft.position.set(-1.0, 0, 0);
  g.add(shaft);

  return g;
}

/* ----------------------------------------------------------------- flap --- */

/**
 * Control flap. A tapered slab with a rounded leading edge, hinged at the root.
 * Built pointing +X (outboard) with the chord along Y.
 */
export function flap({ span = 8.5, rootChord = 8, tipChord = 5, thickness = 1.1, tiles = true }, material) {
  const g = new THREE.Group();
  // Profile in the X (span, outboard) / Y (chord, vertical) plane. The leading
  // edge is strongly swept back while the trailing edge stays close to square,
  // which is what gives the real flaps their raked, delta-ish outline.
  const le = rootChord / 2;
  const teRoot = -rootChord / 2;
  const sweep = rootChord * 0.42;
  const tipLE = le - sweep;
  const tipTE = tipLE - tipChord;

  const shape = new THREE.Shape();
  shape.moveTo(0, teRoot);
  shape.lineTo(0, le);
  shape.quadraticCurveTo(span * 0.5, le - sweep * 0.3, span * 0.9, tipLE);
  shape.quadraticCurveTo(span * 1.03, (tipLE + tipTE) / 2, span * 0.88, tipTE);
  shape.quadraticCurveTo(span * 0.45, tipTE - (tipTE - teRoot) * 0.35, 0, teRoot);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: 0.22,
    bevelSize: 0.3,
    bevelSegments: 3,
    curveSegments: 12,
  });
  geo.translate(0, 0, -thickness / 2); // extrusion depth already runs along Z

  const m = new THREE.Mesh(geo, material);
  m.castShadow = m.receiveShadow = true;
  g.add(m);

  // hinge barrel at the root
  const hinge = new THREE.Mesh(
    new THREE.CylinderGeometry(thickness * 0.62, thickness * 0.62, rootChord * 0.42, 20),
    MATERIALS.darkSteel()
  );
  hinge.rotation.x = Math.PI / 2;
  hinge.rotation.z = Math.PI / 2;
  hinge.position.set(0.1, 0, 0);
  g.add(hinge);

  g.userData.tiles = tiles;
  return g;
}

/* ---------------------------------------------------------------- misc ----- */

/** Vertical external conduit running up the side of the hull. */
export function raceway(height, yCenter, azimuth, material, { width = 0.75, depth = 0.34 } = {}) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(depth, height, width), material);
  m.position.set(Math.cos(azimuth) * (R + depth / 2 - 0.02), yCenter, Math.sin(azimuth) * (R + depth / 2 - 0.02));
  m.rotation.y = -azimuth;
  m.castShadow = true;
  return m;
}

/** Positions on a circle, returned as [x, z] pairs. */
export function ring(count, radius, phase = 0) {
  const out = [];
  for (let i = 0; i < count; i++) {
    const a = phase + (i / count) * Math.PI * 2;
    out.push([Math.cos(a) * radius, Math.sin(a) * radius, a]);
  }
  return out;
}
