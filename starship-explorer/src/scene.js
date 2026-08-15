import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';

/** Vertical gradient used as the scene backdrop. */
function skyTexture() {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#0a1020');
  g.addColorStop(0.45, '#101d33');
  g.addColorStop(0.78, '#1d3350');
  g.addColorStop(1, '#2b4361');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 4, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.mapping = THREE.EquirectangularReflectionMapping;
  return tex;
}

export function createViewer(container) {
  const scene = new THREE.Scene();
  scene.background = skyTexture();
  scene.fog = new THREE.Fog(0x16273d, 300, 900);

  const camera = new THREE.PerspectiveCamera(
    34,
    container.clientWidth / container.clientHeight,
    0.4,
    3000
  );
  camera.position.set(150, 78, 175);

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(container.clientWidth, container.clientHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.localClippingEnabled = true;
  container.appendChild(renderer.domElement);

  const labelRenderer = new CSS2DRenderer();
  labelRenderer.setSize(container.clientWidth, container.clientHeight);
  labelRenderer.domElement.className = 'label-layer';
  container.appendChild(labelRenderer.domElement);

  // image-based lighting for believable stainless reflections
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.55;

  const sun = new THREE.DirectionalLight(0xfff7ee, 2.9);
  sun.position.set(120, 170, 90);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 20;
  sun.shadow.camera.far = 700;
  // wide enough to still cover the ship after a full separation translation
  const s = 150;
  Object.assign(sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.4;
  scene.add(sun, sun.target);

  const fill = new THREE.DirectionalLight(0x9ec8ff, 1.1);
  fill.position.set(-140, 60, -90);
  scene.add(fill);

  const hemi = new THREE.HemisphereLight(0xbcd8ff, 0x2a2f38, 0.65);
  scene.add(hemi);

  /* --------------------------------------------------------------- ground -- */
  const ground = new THREE.Group();
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(420, 96),
    new THREE.MeshStandardMaterial({ color: 0x243244, roughness: 0.96, metalness: 0 })
  );
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = -0.02;
  disc.receiveShadow = true;
  ground.add(disc);

  const grid = new THREE.PolarGridHelper(200, 12, 10, 96, 0x3d5573, 0x2c3d52);
  grid.position.y = 0.01;
  grid.material.transparent = true;
  grid.material.opacity = 0.5;
  ground.add(grid);
  scene.add(ground);

  /* ------------------------------------------------------------- controls -- */
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.minDistance = 6;
  controls.maxDistance = 700;
  // let the user get under the vehicle to look up into the engine bay
  controls.maxPolarAngle = Math.PI * 0.86;
  controls.target.set(0, 62, 0);
  controls.update();

  /* ------------------------------------------------------ camera framing -- */
  let tween = null;

  function frameBox(box, { padding = 1.5, azimuth = null, elevation = 0.28, duration = 0.85 } = {}) {
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const radius = Math.max(size.length() / 2, 2.5);
    const fov = (camera.fov * Math.PI) / 180;
    const dist = (radius * padding) / Math.sin(fov / 2);

    const currentAz =
      azimuth !== null
        ? azimuth
        : Math.atan2(camera.position.z - controls.target.z, camera.position.x - controls.target.x);

    const to = new THREE.Vector3(
      center.x + Math.cos(currentAz) * Math.cos(elevation) * dist,
      center.y + Math.sin(elevation) * dist,
      center.z + Math.sin(currentAz) * Math.cos(elevation) * dist
    );

    tween = {
      t: 0,
      duration,
      fromPos: camera.position.clone(),
      toPos: to,
      fromTarget: controls.target.clone(),
      toTarget: center.clone(),
    };
  }

  function updateTween(dt) {
    if (!tween) return;
    tween.t = Math.min(1, tween.t + dt / tween.duration);
    const k = tween.t < 0.5 ? 2 * tween.t * tween.t : 1 - Math.pow(-2 * tween.t + 2, 2) / 2;
    camera.position.lerpVectors(tween.fromPos, tween.toPos, k);
    controls.target.lerpVectors(tween.fromTarget, tween.toTarget, k);
    if (tween.t >= 1) tween = null;
  }

  function resize() {
    const w = container.clientWidth;
    const h = container.clientHeight;
    if (!w || !h) return;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    labelRenderer.setSize(w, h);
  }
  window.addEventListener('resize', resize);
  new ResizeObserver(resize).observe(container);

  return {
    scene,
    camera,
    renderer,
    labelRenderer,
    controls,
    sun,
    ground,
    frameBox,
    updateTween,
    resize,
    makeLabel(el, position) {
      const obj = new CSS2DObject(el);
      obj.position.copy(position);
      return obj;
    },
    render() {
      renderer.render(scene, camera);
      labelRenderer.render(scene, camera);
    },
  };
}
