import * as THREE from 'three';

/**
 * Procedural materials. Everything is generated at runtime from canvases so the
 * app ships with no binary assets and works offline once three.js is cached.
 */

const clipPlanes = [];

/** The single clipping plane shared by every exterior material in cutaway mode. */
export const cutawayPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0);

/** Materials registered here get the cutaway plane toggled on/off together. */
const clippable = [];

function registerClippable(material) {
  clippable.push(material);
  material.clippingPlanes = clipPlanes;
  return material;
}

/**
 * Opt a material (typically a runtime clone) into the shared cutaway plane.
 * The array is mutated in place, so holding the reference is enough.
 */
export function attachClipping(material) {
  return registerClippable(material);
}

export function setCutaway(enabled) {
  clipPlanes.length = 0;
  if (enabled) clipPlanes.push(cutawayPlane);
  for (const m of clippable) {
    m.clippingPlanes = clipPlanes;
    m.needsUpdate = true;
  }
}

/* -------------------------------------------------------------- textures -- */

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

/**
 * Horizontal weld seams every ~1.83 m, plus fine vertical gore lines and a bit
 * of blotchy variation so the steel does not read as a perfect mirror.
 */
function steelTexture({ ringsPerTile = 8, size = 512 } = {}) {
  const c = canvas(size, size);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#b9bec4';
  ctx.fillRect(0, 0, size, size);

  // blotchy mill finish
  for (let i = 0; i < 2600; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 2 + Math.random() * 26;
    const v = 168 + Math.random() * 78;
    ctx.fillStyle = `rgba(${v},${v + 3},${v + 8},0.05)`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // weld seams (horizontal in texture space => circumferential on the hull)
  const step = size / ringsPerTile;
  for (let i = 0; i < ringsPerTile; i++) {
    const y = Math.round(i * step);
    ctx.fillStyle = 'rgba(96,102,110,0.55)';
    ctx.fillRect(0, y, size, 2);
    ctx.fillStyle = 'rgba(228,232,238,0.45)';
    ctx.fillRect(0, y + 2, size, 1);
    // heat-affected zone either side of the weld
    const g = ctx.createLinearGradient(0, y - 8, 0, y + 12);
    g.addColorStop(0, 'rgba(140,146,154,0)');
    g.addColorStop(0.5, 'rgba(140,146,154,0.22)');
    g.addColorStop(1, 'rgba(140,146,154,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, y - 8, size, 20);
  }

  // vertical gore welds
  for (let i = 0; i < 6; i++) {
    const x = Math.round((i / 6) * size);
    ctx.fillStyle = 'rgba(110,116,124,0.3)';
    ctx.fillRect(x, 0, 1, size);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function steelRoughness({ ringsPerTile = 8, size = 512 } = {}) {
  const c = canvas(size, size);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#4a4a4a'; // fairly reflective base
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 1800; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 4 + Math.random() * 40;
    ctx.fillStyle = `rgba(255,255,255,${0.012 + Math.random() * 0.03})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const step = size / ringsPerTile;
  for (let i = 0; i < ringsPerTile; i++) {
    const y = Math.round(i * step);
    ctx.fillStyle = 'rgba(255,255,255,0.55)'; // welds are rougher
    ctx.fillRect(0, y - 3, size, 8);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

/** Hexagonal tile pattern for the heat shield. */
function hexTileTexture({ size = 1024, cols = 26 } = {}) {
  const c = canvas(size, size);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#101114'; // the gap between tiles
  ctx.fillRect(0, 0, size, size);

  const r = size / cols / 2; // hex "radius" (centre to vertex)
  const hexW = Math.sqrt(3) * r;
  const rowH = 1.5 * r;
  const rows = Math.ceil(size / rowH) + 2;

  for (let row = -1; row < rows; row++) {
    for (let col = -1; col < cols + 2; col++) {
      const x = col * hexW + (row % 2 ? hexW / 2 : 0);
      const y = row * rowH;
      const shade = 40 + Math.random() * 26;
      ctx.fillStyle = `rgb(${shade},${shade + 1},${shade + 3})`;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 180) * (60 * i - 30);
        const px = x + (r - 0.9) * Math.cos(a);
        const py = y + (r - 0.9) * Math.sin(a);
        i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/* ------------------------------------------------------------- materials -- */

const steelMap = steelTexture();
const steelRough = steelRoughness();
const hexMap = hexTileTexture();

/** Metres of hull covered by one tile of the steel texture. */
const RING_HEIGHT = 1.83; // one welded steel ring
const RINGS_PER_TILE = 8;
const TILE_HEIGHT_M = RING_HEIGHT * RINGS_PER_TILE;
const GORES_PER_TILE = 6;
const GORE_WIDTH_M = 1.8;

/**
 * Steel for a specific piece of hull. Passing the real height and arc length in
 * metres keeps weld seams and gore lines the same physical size everywhere,
 * instead of stretching with the mesh.
 */
export function makeSteel({ height = TILE_HEIGHT_M, arc = 2 * Math.PI * 4.5, roughness = 0.28 } = {}) {
  const repeatY = Math.max(height / TILE_HEIGHT_M, 0.08);
  // integral around the circumference so the wrap seam is invisible
  const repeatX = Math.max(1, Math.round(arc / (GORES_PER_TILE * GORE_WIDTH_M)));

  const map = steelMap.clone();
  map.needsUpdate = true;
  map.repeat.set(repeatX, repeatY);
  const rough = steelRough.clone();
  rough.needsUpdate = true;
  rough.repeat.set(repeatX, repeatY);
  return registerClippable(
    new THREE.MeshStandardMaterial({
      color: 0xf2f5f8,
      map,
      roughnessMap: rough,
      metalness: 1,
      roughness,
      envMapIntensity: 1.15,
      side: THREE.DoubleSide,
    })
  );
}

// the hex texture holds 26 tiles across and ~35 rows; at a 0.27 m tile that is
// 7.0 m of arc by 9.1 m of height per repeat
const HEX_TILE_ARC_M = 7.0;
const HEX_TILE_HEIGHT_M = 9.1;

/**
 * Heat-shield tiles sized in metres, so hexagons stay ≈0.3 m everywhere.
 * `metresUV` is for ExtrudeGeometry, whose default UVs are already in model
 * units rather than normalised 0–1.
 */
export function makeHeatShield({
  height = HEX_TILE_HEIGHT_M,
  arc = Math.PI * 4.5,
  metresUV = false,
} = {}) {
  const repeatX = metresUV ? 1 / HEX_TILE_ARC_M : Math.max(1, Math.round(arc / HEX_TILE_ARC_M));
  const repeatY = metresUV ? 1 / HEX_TILE_HEIGHT_M : Math.max(height / HEX_TILE_HEIGHT_M, 0.1);

  const map = hexMap.clone();
  map.needsUpdate = true;
  map.repeat.set(repeatX, repeatY);
  return registerClippable(
    new THREE.MeshStandardMaterial({
      // the tiles are a matte charcoal; the map carries the hex pattern and the
      // colour keeps the albedo low enough that they stay black under sunlight
      color: 0x9aa0a8,
      map,
      metalness: 0.04,
      roughness: 0.9,
      envMapIntensity: 0.4,
      side: THREE.DoubleSide,
    })
  );
}

export const MATERIALS = {
  /** Darker, less reflective steel for shadowed structure like the skirt interior. */
  darkSteel: () =>
    registerClippable(
      new THREE.MeshStandardMaterial({
        color: 0x6f747c,
        metalness: 0.95,
        roughness: 0.5,
        side: THREE.DoubleSide,
      })
    ),
  engineBell: () =>
    registerClippable(
      new THREE.MeshStandardMaterial({
        color: 0xa9adb4,
        metalness: 1,
        roughness: 0.32,
        side: THREE.DoubleSide,
      })
    ),
  engineHot: () =>
    registerClippable(
      new THREE.MeshStandardMaterial({
        color: 0x7a6a5f,
        metalness: 0.9,
        roughness: 0.55,
      })
    ),
  plumbing: () =>
    registerClippable(
      new THREE.MeshStandardMaterial({ color: 0x8c9199, metalness: 1, roughness: 0.4 })
    ),
  black: () =>
    registerClippable(
      new THREE.MeshStandardMaterial({ color: 0x191a1e, metalness: 0.2, roughness: 0.9 })
    ),
};

/** Translucent volumes used for the cut-open propellant tanks. */
export function makePropellant(kind) {
  const cfg =
    kind === 'lox'
      ? { color: 0x6fc3ff, emissive: 0x0d3f63 }
      : kind === 'ch4'
        ? { color: 0xffb45c, emissive: 0x5a3208 }
        : { color: 0xc8ccd2, emissive: 0x111318 };
  return registerClippable(
    new THREE.MeshStandardMaterial({
      color: cfg.color,
      emissive: cfg.emissive,
      emissiveIntensity: 0.55,
      metalness: 0.05,
      roughness: 0.35,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
}

/** Overlay applied to the selected part. */
export function makeHighlight() {
  return new THREE.MeshBasicMaterial({
    color: 0x4dd2ff,
    transparent: true,
    opacity: 0.24,
    side: THREE.DoubleSide,
    depthTest: true,
  });
}
