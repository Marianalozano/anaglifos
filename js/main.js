// Importes usando el import map (ver index.html)
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { AnaglyphEffect } from 'three/addons/effects/AnaglyphEffect.js';

// --------- Config básica ---------
const container = document.getElementById('viewer');

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x000000);

const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 4000);
camera.position.set(0, 120, 280);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
container.appendChild(renderer.domElement);

// Efecto anaglifo (lentes rojo/cian)
const effect = new AnaglyphEffect(renderer);

// Controles de cámara
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;

// Luces
scene.add(new THREE.AmbientLight(0xffffff, 0.65));
const dir = new THREE.DirectionalLight(0xffffff, 1);
dir.position.set(200, 300, 200);
scene.add(dir);

// Grid (plano cuadriculado)
const grid = new THREE.GridHelper(800, 40, 0x224488, 0x112244);
grid.material.opacity = 0.35;
grid.material.transparent = true;
scene.add(grid);

// Grupo del modelo
const root = new THREE.Group();
scene.add(root);

// --------- Animación / estado ---------
let model = null;
let mixer = null;
let currentAction = null;
const mixers = [];
const clock = new THREE.Clock();

// Lista de animaciones disponibles (agrega más aquí)
const ANIMS = [
  { key: 'dance', label: 'Dance', path: '../models/fbx/anims/dancing.fbx' }
];

// --------- Helpers ---------
function resize() {
  const w = container.clientWidth || window.innerWidth;
  const h = container.clientHeight || window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  effect.setSize(w, h);
}
window.addEventListener('resize', resize);
resize();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  for (const m of mixers) m.update(dt);
  controls.update();
  effect.render(scene, camera);
}
animate();

// --------- Carga del modelo base ---------
const loader = new FBXLoader();
// Ruta del modelo según tu estructura
const modelUrl = new URL('../models/fbx/Prisoner.fbx', import.meta.url).href;
console.log('[Modelo] Cargando:', modelUrl);

loader.load(
  modelUrl,
  (fbx) => {
    // Escala / materiales
    fbx.scale.setScalar(0.8);
    fbx.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = false;
        o.receiveShadow = false;
        if (o.material && 'transparent' in o.material) o.material.transparent = false;
      }
    });

    // Centrar sobre grid
    const bbox = new THREE.Box3().setFromObject(fbx);
    const size = new THREE.Vector3(), center = new THREE.Vector3();
    bbox.getSize(size); bbox.getCenter(center);
    fbx.position.sub(center);
    fbx.position.y = Math.max(10, size.y * 0.5);

    root.add(fbx);
    model = fbx;

    // Mixer para el modelo
    mixer = new THREE.AnimationMixer(model);
    mixers.push(mixer);

    // Enfocar cámara
    controls.target.set(0, fbx.position.y, 0);
    controls.update();

    // Cargar la animación por defecto (dance)
    loadAnimation(ANIMS[0].path, true);
  },
  undefined,
  (err) => console.error('[Modelo] Error:', err)
);

// --------- Cargar animaciones externas y reproducir ---------
function loadAnimation(relPath, autoPlay = false) {
  const animUrl = new URL(relPath, import.meta.url).href;
  console.log('[Anim] Cargando:', animUrl);

  const animLoader = new FBXLoader();
  animLoader.load(
    animUrl,
    (animFBX) => {
      const clip = animFBX.animations?.[0];
      if (!clip) {
        console.warn('[Anim] La animación no trae clips.');
        return;
      }

      const action = mixer.clipAction(clip);
      action.loop = THREE.LoopRepeat;      // bucle
      action.clampWhenFinished = false;    // no congelar al final

      if (autoPlay) {
        if (currentAction) currentAction.crossFadeTo(action, 0.3, true);
        action.reset().play();
        currentAction = action;
      } else {
        // solo la guardamos para usar luego
        currentAction = action;
      }

      console.log('[Anim] OK:', clip.name || '(sin nombre)');
    },
    undefined,
    (err) => console.error('[Anim] Error:', err)
  );
}

// --------- Controles UI ---------
const btnPlay  = document.getElementById('btnPlay');
const btnPause = document.getElementById('btnPause');
const btnReset = document.getElementById('btnReset');

btnPlay?.addEventListener('click', () => {
  if (!mixer) return;
  if (currentAction) {
    currentAction.paused = false;
    currentAction.play();
  } else {
    // Si por alguna razón aún no existe, vuelve a cargar la animación por defecto
    loadAnimation(ANIMS[0].path, true);
  }
});

btnPause?.addEventListener('click', () => {
  if (currentAction) {
    currentAction.paused = true;
  }
});

btnReset?.addEventListener('click', () => {
  camera.position.set(0, 120, 280);
  controls.target.set(0, model ? model.position.y : 80, 0);
  controls.update();
});

// --------- Rotar modelo con SHIFT + arrastrar (además de orbitar) ---------
let dragging=false, lastX=0, lastY=0;
renderer.domElement.addEventListener('pointerdown', (e) => {
  if (e.shiftKey) { dragging=true; lastX=e.clientX; lastY=e.clientY; }
});
window.addEventListener('pointerup', () => dragging=false);
window.addEventListener('pointermove', (e) => {
  if (!dragging || !model) return;
  const dx=(e.clientX-lastX)*0.01, dy=(e.clientY-lastY)*0.01;
  model.rotation.y += dx; model.rotation.x += dy;
  lastX=e.clientX; lastY=e.clientY;
});
