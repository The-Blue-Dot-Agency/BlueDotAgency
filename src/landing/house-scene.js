// Lightweight invented house for /3d. Scroll drives the camera; the pointer opens nearby parts.
import * as THREE from 'three';

const STOPS = [
  {pos: [0, 3.2, 15.8], look: [0, 2.0, 1.4]},
  {pos: [0.2, 2.2, 9.4], look: [0, 1.65, 2.6]},
  {pos: [0, 1.7, 5.4], look: [0, 1.5, 2.2]},
  {pos: [-0.2, 1.5, 0.15], look: [-2.4, 0.7, -2.1]},
  {pos: [0.35, 1.5, -0.35], look: [2.5, 0.75, -2.4]},
  {pos: [0, 2.4, 10.5], look: [0, 1.8, 2.0]},
];

function mat(color, extras = {}) {
  return new THREE.MeshStandardMaterial({color, roughness: 0.72, metalness: 0.04, ...extras});
}

function box(size, material, position) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), material);
  mesh.position.set(position[0], position[1], position[2]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function sampleStop(progress) {
  const scaled = Math.min(STOPS.length - 1.0001, Math.max(0, progress) * (STOPS.length - 1));
  const i = Math.floor(scaled);
  const t = scaled - i;
  const a = STOPS[i];
  const b = STOPS[i + 1];
  return {
    pos: [lerp(a.pos[0], b.pos[0], t), lerp(a.pos[1], b.pos[1], t), lerp(a.pos[2], b.pos[2], t)],
    look: [lerp(a.look[0], b.look[0], t), lerp(a.look[1], b.look[1], t), lerp(a.look[2], b.look[2], t)],
  };
}

function makeTree(x, z, scale, simple) {
  const tree = new THREE.Group();
  tree.position.set(x, 0, z);
  tree.scale.setScalar(scale);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 1.4, simple ? 5 : 8), mat('#6b4a2b'));
  trunk.position.y = 0.7;
  const foliage = new THREE.Mesh(new THREE.IcosahedronGeometry(0.95, simple ? 0 : 1), mat('#2f5a38', {roughness: 0.9}));
  foliage.position.y = 1.85;
  foliage.userData.kind = 'foliage';
  tree.add(trunk, foliage);
  tree.userData.kind = 'tree';
  tree.userData.foliage = foliage;
  return tree;
}

function makeWindow(x, y, z, rotY = 0) {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  group.rotation.y = rotY;
  const trim = mat('#d8c7a4');
  const frame = new THREE.Group();
  frame.add(box([1.15, 0.08, 0.08], trim, [0, 0.64, 0]));
  frame.add(box([1.15, 0.08, 0.08], trim, [0, -0.64, 0]));
  frame.add(box([0.08, 1.35, 0.08], trim, [-0.54, 0, 0]));
  frame.add(box([0.08, 1.35, 0.08], trim, [0.54, 0, 0]));
  const glass = new THREE.Mesh(
    new THREE.PlaneGeometry(0.92, 1.12),
    new THREE.MeshStandardMaterial({
      color: '#7eafc6',
      transparent: true,
      opacity: 0.55,
      roughness: 0.12,
      metalness: 0.25,
    }),
  );
  glass.position.z = 0.02;
  const hinge = new THREE.Group();
  hinge.position.set(-0.46, 0, 0.04);
  const sash = new THREE.Mesh(
    new THREE.PlaneGeometry(0.9, 1.1),
    new THREE.MeshStandardMaterial({
      color: '#d7ecf4',
      transparent: true,
      opacity: 0.22,
      roughness: 0.1,
      side: THREE.DoubleSide,
    }),
  );
  sash.position.x = 0.45;
  hinge.add(sash);
  const curtain = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 1.15), mat('#cbb89a', {side: THREE.DoubleSide}));
  curtain.position.set(-0.22, 0, -0.06);
  curtain.userData.kind = 'curtain';
  group.add(frame, glass, hinge, curtain);
  group.userData.kind = 'window';
  group.userData.hinge = hinge;
  group.userData.curtain = curtain;
  group.userData.open = 0;
  return group;
}

export function createHouseScene(canvas, options = {}) {
  const mobile = Boolean(options.mobile);
  const reduced = Boolean(options.reduced);
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: !mobile,
    alpha: false,
    powerPreference: mobile ? 'low-power' : 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? 1.25 : 1.75));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.shadowMap.enabled = !mobile;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#8eafc4');
  scene.fog = new THREE.Fog('#8eafc4', 18, 42);

  const camera = new THREE.PerspectiveCamera(mobile ? 62 : 50, window.innerWidth / window.innerHeight, 0.1, 80);
  const hemi = new THREE.HemisphereLight('#f4efe4', '#6d7b62', 1.05);
  const sun = new THREE.DirectionalLight('#fff4dd', 1.35);
  sun.position.set(8, 12, 10);
  if (!mobile) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
  }
  scene.add(hemi, sun);

  const ground = new THREE.Mesh(new THREE.CircleGeometry(28, mobile ? 20 : 36), mat('#7d8f62'));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const plaster = mat('#efe4cf');
  const stone = mat('#cfc1a6');
  const wood = mat('#6a4328');
  const house = new THREE.Group();

  house.add(box([9.2, 0.18, 7.2], stone, [0, 0.09, 0]));
  house.add(box([9.2, 3.3, 0.22], plaster, [0, 1.75, -3.5]));
  house.add(box([0.22, 3.3, 7.2], plaster, [-4.5, 1.75, 0]));
  house.add(box([0.22, 3.3, 7.2], plaster, [4.5, 1.75, 0]));
  house.add(box([9.6, 0.22, 7.6], mat('#8a5a38'), [0, 3.5, 0]));
  house.add(box([9.2, 2.2, 0.22], plaster, [0, 4.6, 3.5]));
  house.add(box([9.6, 0.18, 7.6], mat('#7a4e30'), [0, 5.75, 0]));
  house.add(box([3.7, 3.3, 0.22], plaster, [-2.75, 1.75, 3.5]));
  house.add(box([3.7, 3.3, 0.22], plaster, [2.75, 1.75, 3.5]));
  house.add(box([1.8, 0.9, 0.22], plaster, [0, 2.95, 3.5]));
  house.add(box([2.1, 0.16, 0.7], stone, [0, 0.16, 3.85]));

  const doorHinge = new THREE.Group();
  doorHinge.position.set(-0.7, 1.2, 3.52);
  const door = box([1.38, 2.28, 0.08], wood, [0.69, 0, 0]);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 10), mat('#c6a15a', {metalness: 0.7, roughness: 0.3}));
  knob.position.set(1.22, 0, 0.08);
  doorHinge.add(door, knob);
  doorHinge.userData.kind = 'door';
  house.add(doorHinge);

  const windows = [
    makeWindow(-2.7, 1.85, 3.64),
    makeWindow(2.7, 1.85, 3.64),
    makeWindow(-2.4, 4.55, 3.64),
    makeWindow(0, 4.55, 3.64),
    makeWindow(2.4, 4.55, 3.64),
  ];
  windows.forEach((win) => house.add(win));

  // Interior rooms the camera can enter.
  house.add(box([0.12, 3.1, 4.4], plaster, [-0.9, 1.65, -0.4]));
  house.add(box([0.12, 3.1, 4.4], plaster, [0.9, 1.65, -0.4]));
  house.add(box([3.4, 0.08, 3.2], mat('#d7c4a4'), [-2.6, 0.22, -1.6]));
  house.add(box([3.4, 0.08, 3.2], mat('#d7c4a4'), [2.6, 0.22, -1.6]));
  house.add(box([1.6, 0.42, 0.7], mat('#8b5a3a'), [-2.5, 0.5, -1.8]));
  house.add(box([1.8, 0.9, 0.7], mat('#efe8d8'), [2.5, 0.7, -2.4]));
  const indoor = new THREE.PointLight('#ffe2b8', mobile ? 1.1 : 1.6, 9);
  indoor.position.set(0, 2.4, -0.6);
  house.add(indoor);
  scene.add(house);

  const pool = new THREE.Mesh(
    new THREE.PlaneGeometry(7.4, 3.2, mobile ? 12 : 28, mobile ? 6 : 14),
    new THREE.MeshStandardMaterial({
      color: '#3d7f96',
      roughness: 0.18,
      metalness: 0.25,
      transparent: true,
      opacity: 0.92,
    }),
  );
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(0, 0.05, 7.3);
  pool.userData.kind = 'water';
  scene.add(pool);
  const poolBase = pool.geometry.attributes.position.array.slice();

  const fountain = new THREE.Group();
  fountain.position.set(3.6, 0, 6.2);
  const basin = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.62, 0.22, mobile ? 10 : 18), stone);
  basin.position.y = 0.12;
  const spout = new THREE.Mesh(
    new THREE.CircleGeometry(0.38, mobile ? 10 : 18),
    new THREE.MeshStandardMaterial({color: '#4f93a8', roughness: 0.2, metalness: 0.2}),
  );
  spout.rotation.x = -Math.PI / 2;
  spout.position.y = 0.24;
  spout.userData.kind = 'water';
  fountain.add(basin, spout);
  scene.add(fountain);

  const trees = [makeTree(-6.2, 4.4, 1.15, mobile), makeTree(6.4, 3.8, 1.05, mobile)];
  if (!mobile) trees.push(makeTree(-7.1, -1.2, 1.3, false), makeTree(7.2, -0.6, 1.2, false));
  trees.forEach((tree) => scene.add(tree));

  const interactive = [doorHinge, pool, spout, ...windows, ...trees];
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2(2, 2);
  const look = new THREE.Vector3();
  let progress = 0;
  let hoverPoint = null;
  let frame = 0;
  let running = true;

  function resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  }

  function setPointer(clientX, clientY) {
    pointer.x = (clientX / window.innerWidth) * 2 - 1;
    pointer.y = -(clientY / window.innerHeight) * 2 + 1;
  }

  function applyHover(time) {
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(interactive, true);
    hoverPoint = hits[0] ? hits[0].point : null;
    const near = (object, radius) =>
      hoverPoint && object.getWorldPosition(new THREE.Vector3()).distanceTo(hoverPoint) < radius;

    let doorOpen = 0;
    if (progress > 0.34) doorOpen = 1;
    else if (near(doorHinge, 2.4)) doorOpen = 0.85;
    doorHinge.rotation.y = lerp(doorHinge.rotation.y, -doorOpen * 1.15, 0.08);

    windows.forEach((win) => {
      const target = near(win, 1.8) ? 1 : 0;
      win.userData.open = lerp(win.userData.open, target, 0.08);
      win.userData.hinge.rotation.y = -win.userData.open * 0.9;
      win.userData.curtain.rotation.y = Math.sin(time * 1.4 + win.position.x) * 0.08 * (0.35 + win.userData.open);
    });

    trees.forEach((tree, i) => {
      const rustle = near(tree, 2.2) ? 1 : 0.15;
      tree.userData.foliage.rotation.z = Math.sin(time * 1.6 + i) * 0.05 * rustle;
      tree.userData.foliage.rotation.x = Math.cos(time * 1.3 + i) * 0.03 * rustle;
    });
  }

  function ripple(time) {
    const pos = pool.geometry.attributes.position;
    const amp = hoverPoint && hoverPoint.z > 5.4 ? 0.07 : 0.025;
    for (let i = 0; i < pos.count; i += 1) {
      const x = poolBase[i * 3];
      const y = poolBase[i * 3 + 1];
      pos.setZ(i, Math.sin(x * 1.7 + time * 1.8) * amp + Math.cos(y * 2.1 + time * 1.4) * amp * 0.6);
    }
    pos.needsUpdate = true;
    spout.position.y = 0.24 + Math.sin(time * 2.2) * 0.01;
  }

  function draw(timeMs) {
    if (!running) return;
    const time = timeMs * 0.001;
    const sample = sampleStop(progress);
    camera.position.lerp(new THREE.Vector3(...sample.pos), reduced ? 1 : 0.14);
    look.lerp(new THREE.Vector3(...sample.look), reduced ? 1 : 0.14);
    camera.lookAt(look);
    if (!reduced) {
      applyHover(time);
      ripple(time);
    }
    renderer.render(scene, camera);
    if (!reduced) frame = requestAnimationFrame(draw);
  }

  function onPointer(event) {
    if (event.pointerType === 'touch') return;
    setPointer(event.clientX, event.clientY);
  }

  window.addEventListener('resize', resize);
  window.addEventListener('pointermove', onPointer, {passive: true});
  look.set(0, 2.1, 1.2);
  camera.position.set(0, 3.4, 16.5);
  camera.lookAt(look);
  draw(0);

  return {
    setProgress(value) {
      progress = Math.min(1, Math.max(0, value));
      if (reduced) draw(0);
    },
    destroy() {
      running = false;
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointer);
      renderer.dispose();
    },
  };
}
