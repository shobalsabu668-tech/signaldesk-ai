import { adaptiveCursorConfig } from "./config";
import type { CursorMode } from "./interaction";
import type { BufferGeometry, Material } from "three";

export interface CursorFrame {
  x: number;
  y: number;
  mode: CursorMode;
  speed: number;
}

export interface ThreeCursorEngine {
  move(frame: CursorFrame): void;
  click(): void;
  hide(): void;
  resize(): void;
  dispose(): void;
}

interface TrailParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
}

const trailLifetime = 0.28;
const damping = 24;

export async function createThreeCursorEngine(
  canvas: HTMLCanvasElement,
): Promise<ThreeCursorEngine> {
  const THREE = await import("three");
  const context = canvas.getContext("webgl2", {
    alpha: true,
    antialias: true,
    premultipliedAlpha: true,
    powerPreference: "low-power",
  });
  if (!context) throw new Error("WebGL 2 is unavailable");

  const renderer = new THREE.WebGLRenderer({
    canvas,
    context,
    alpha: true,
    antialias: true,
    powerPreference: "low-power",
  });
  const bounds = canvas.getBoundingClientRect();
  const initialWidth = Math.max(1, bounds.width);
  const initialHeight = Math.max(1, bounds.height);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, adaptiveCursorConfig.maxPixelRatio));
  renderer.setSize(initialWidth, initialHeight, false);
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(
    0,
    initialWidth,
    0,
    initialHeight,
    0.1,
    80,
  );
  camera.position.z = 32;
  camera.updateProjectionMatrix();

  const hemisphere = new THREE.HemisphereLight(0xf2fff7, 0x17241f, 1.4);
  const keyLight = new THREE.DirectionalLight(0xffffff, 2.4);
  const fillLight = new THREE.PointLight(adaptiveCursorConfig.colors.mint, 180, 72);
  const rimLight = new THREE.PointLight(0x8dbca8, 140, 62);
  keyLight.position.set(-38, 44, 28);
  fillLight.position.set(12, -8, 22);
  rimLight.position.set(-18, -22, 10);
  scene.add(hemisphere, keyLight);

  const cursor = new THREE.Group();
  cursor.visible = false;
  scene.add(cursor);

  const haloMaterial = new THREE.MeshBasicMaterial({
    color: adaptiveCursorConfig.colors.mint,
    transparent: true,
    opacity: 0.11,
    depthWrite: false,
  });
  const halo = new THREE.Mesh(new THREE.SphereGeometry(9.2, 20, 16), haloMaterial);
  halo.position.z = -1.5;

  const glassMaterial = new THREE.MeshPhysicalMaterial({
    color: adaptiveCursorConfig.colors.glass,
    metalness: 0.04,
    roughness: 0.14,
    clearcoat: 1,
    clearcoatRoughness: 0.08,
    emissive: adaptiveCursorConfig.colors.mint,
    emissiveIntensity: 0.5,
    iridescence: 0.3,
    iridescenceIOR: 1.28,
  });
  const glass = new THREE.Mesh(new THREE.SphereGeometry(6.2, 32, 24), glassMaterial);

  const coreMaterial = new THREE.MeshBasicMaterial({
    color: 0xbdf5d5,
  });
  const core = new THREE.Mesh(new THREE.SphereGeometry(3, 20, 16), coreMaterial);
  core.position.set(-1.5, 1.6, 8);
  core.renderOrder = 4;
  coreMaterial.depthTest = false;
  coreMaterial.depthWrite = false;

  const glintMaterial = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.94,
  });
  const glint = new THREE.Mesh(new THREE.SphereGeometry(1.15, 14, 10), glintMaterial);
  glint.position.set(-2.5, 2.6, 9.5);
  glint.renderOrder = 5;
  glintMaterial.depthTest = false;
  glintMaterial.depthWrite = false;

  const ringMaterial = new THREE.MeshPhysicalMaterial({
    color: adaptiveCursorConfig.colors.glass,
    metalness: 0.16,
    roughness: 0.18,
    clearcoat: 0.9,
  });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(10, 0.48, 8, 48), ringMaterial);
  ring.rotation.set(0.35, -0.25, 0.08);

  const orbitMaterial = new THREE.MeshBasicMaterial({
    color: 0xc8f1da,
    transparent: true,
    opacity: 0.7,
  });
  const orbit = new THREE.Mesh(new THREE.TorusGeometry(12.4, 0.28, 6, 44), orbitMaterial);
  orbit.rotation.set(-0.42, 0.26, -0.28);

  const satellite = new THREE.Mesh(
    new THREE.SphereGeometry(0.82, 10, 8),
    new THREE.MeshBasicMaterial({ color: adaptiveCursorConfig.colors.mint }),
  );
  satellite.position.set(11.9, 3.8, 0.7);

  const lensHandle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.34, 0.34, 6.5, 8),
    ringMaterial,
  );
  lensHandle.position.set(8.7, -8.6, -0.3);
  lensHandle.rotation.z = -Math.PI / 4;
  lensHandle.visible = false;

  cursor.add(halo, glass, core, glint, ring, orbit, satellite, lensHandle, fillLight, rimLight);

  const waveMaterial = new THREE.MeshBasicMaterial({
    color: adaptiveCursorConfig.colors.glass,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const wave = new THREE.Mesh(new THREE.TorusGeometry(7.6, 0.32, 8, 48), waveMaterial);
  wave.visible = false;
  wave.renderOrder = 2;
  scene.add(wave);

  const particles: TrailParticle[] = Array.from(
    { length: adaptiveCursorConfig.particleCount },
    () => ({ x: 0, y: 0, vx: 0, vy: 0, life: 0 }),
  );
  const particleGeometry = new THREE.SphereGeometry(1, 7, 6);
  const particleMaterial = new THREE.MeshBasicMaterial({
    color: adaptiveCursorConfig.colors.mint,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
  });
  const trail = new THREE.InstancedMesh(
    particleGeometry,
    particleMaterial,
    adaptiveCursorConfig.particleCount,
  );
  trail.frustumCulled = false;
  trail.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(trail);

  const dummy = new THREE.Object3D();
  for (let index = 0; index < particles.length; index += 1) {
    dummy.position.set(0, 0, -20);
    dummy.scale.setScalar(0);
    dummy.updateMatrix();
    trail.setMatrixAt(index, dummy.matrix);
  }
  trail.instanceMatrix.needsUpdate = true;

  let rafId = 0;
  let disposed = false;
  let visible = false;
  let hasPosition = false;
  let targetX = 0;
  let targetY = 0;
  let currentX = 0;
  let currentY = 0;
  let currentScale = 1;
  let targetScale = 1;
  let currentRotation = 0;
  let targetRotation = 0;
  let movementEnergy = 0;
  let movementAngle = 0;
  let lastFrameTime = 0;
  let lastTrailTime = 0;
  let waveStartTime = 0;
  let waveActive = false;
  let mode: CursorMode = "default";

  function scheduleFrame() {
    if (rafId || disposed) return;
    rafId = window.requestAnimationFrame(renderFrame);
  }

  function renderFrame(now: number) {
    rafId = 0;
    if (disposed) return;

    const delta = lastFrameTime === 0 ? 1 / 60 : Math.min((now - lastFrameTime) / 1000, 0.05);
    lastFrameTime = now;
    const blend = 1 - Math.exp(-damping * delta);
    const activeBlend = 1 - Math.exp(-16 * delta);
    currentX += (targetX - currentX) * blend;
    currentY += (targetY - currentY) * blend;
    currentScale += (targetScale - currentScale) * activeBlend;
    currentRotation += (targetRotation - currentRotation) * activeBlend;

    cursor.position.set(currentX, currentY, 0);
    cursor.scale.setScalar(currentScale);
    cursor.rotation.z = currentRotation;
    ring.rotation.z = movementAngle * 0.16 * movementEnergy;
    orbit.rotation.z = -0.28 + movementAngle * 0.22 * movementEnergy;
    movementEnergy *= Math.exp(-5.2 * delta);

    let activeParticles = false;
    for (let index = 0; index < particles.length; index += 1) {
      const particle = particles[index];
      particle.life = Math.max(0, particle.life - delta);
      if (particle.life > 0) {
        activeParticles = true;
        particle.x += particle.vx * delta;
        particle.y += particle.vy * delta;
        particle.vx *= Math.exp(-2.8 * delta);
        particle.vy *= Math.exp(-2.8 * delta);
        const scale = 0.5 + 1.05 * (particle.life / trailLifetime);
        dummy.position.set(particle.x, particle.y, -0.8);
        dummy.scale.setScalar(scale);
      } else {
        dummy.position.set(0, 0, -20);
        dummy.scale.setScalar(0);
      }
      dummy.updateMatrix();
      trail.setMatrixAt(index, dummy.matrix);
    }
    trail.instanceMatrix.needsUpdate = true;

    if (waveActive) {
      const progress = (now - waveStartTime) / 420;
      if (progress >= 1) {
        waveActive = false;
        wave.visible = false;
      } else {
        wave.scale.setScalar(0.3 + progress * 2.5);
        waveMaterial.opacity = 0.7 * (1 - progress);
      }
    }

    renderer.render(scene, camera);

    const stillMoving =
      Math.abs(targetX - currentX) > 0.08 ||
      Math.abs(targetY - currentY) > 0.08 ||
      Math.abs(targetScale - currentScale) > 0.004 ||
      Math.abs(targetRotation - currentRotation) > 0.004 ||
      movementEnergy > 0.012 ||
      activeParticles ||
      waveActive;
    if (visible && stillMoving) scheduleFrame();
  }

  function move(frame: CursorFrame) {
    if (disposed) return;
    const entering = !visible;
    visible = true;
    targetX = frame.x;
    targetY = frame.y;
    mode = frame.mode === "native" ? "default" : frame.mode;
    movementAngle = Math.atan2(frame.y - currentY, frame.x - currentX);
    movementEnergy = Math.max(movementEnergy, Math.min(frame.speed / 1600, 1));

    if (entering || !hasPosition) {
      currentX = targetX;
      currentY = targetY;
      hasPosition = true;
    }

    targetScale =
      mode === "button" || mode === "magnetic" || mode === "play"
        ? 1.2
        : mode === "view" || mode === "image"
          ? 1.32
          : mode === "drag"
            ? 1.12
            : mode === "link"
              ? 0.9
              : 1;
    targetRotation = mode === "link" ? -Math.PI / 4 : movementAngle * 0.045 * movementEnergy;
    lensHandle.visible = mode === "view" || mode === "image";

    const now = performance.now();
    if (
      adaptiveCursorConfig.effects.trail &&
      frame.speed > 760 &&
      now - lastTrailTime > 34
    ) {
      lastTrailTime = now;
      let particle: TrailParticle | undefined;
      for (let index = 0; index < particles.length; index += 1) {
        if (particles[index].life <= 0) {
          particle = particles[index];
          break;
        }
      }
      if (particle) {
        const distance = 18 + Math.min(frame.speed * 0.018, 24);
        particle.x = frame.x - Math.cos(movementAngle) * 4;
        particle.y = frame.y - Math.sin(movementAngle) * 4;
        particle.vx = -Math.cos(movementAngle) * distance;
        particle.vy = -Math.sin(movementAngle) * distance;
        particle.life = trailLifetime;
      }
    }

    cursor.visible = true;
    scheduleFrame();
  }

  function click() {
    if (!visible || !adaptiveCursorConfig.effects.clickPulse || disposed) return;
    wave.position.set(currentX, currentY, 0.5);
    wave.scale.setScalar(0.3);
    waveMaterial.opacity = 0.7;
    wave.visible = true;
    waveActive = true;
    waveStartTime = performance.now();
    scheduleFrame();
  }

  function hide() {
    if (disposed) return;
    visible = false;
    cursor.visible = false;
    wave.visible = false;
    waveActive = false;
    for (const particle of particles) particle.life = 0;
    scheduleFrame();
  }

  function resize() {
    if (disposed) return;
    const bounds = canvas.getBoundingClientRect();
    const width = Math.max(1, bounds.width);
    const height = Math.max(1, bounds.height);
    camera.left = 0;
    camera.right = width;
    camera.top = 0;
    camera.bottom = height;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, adaptiveCursorConfig.maxPixelRatio));
    renderer.setSize(width, height, false);
    scheduleFrame();
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    if (rafId) window.cancelAnimationFrame(rafId);
    const disposedGeometry = new Set<BufferGeometry>();
    const disposedMaterials = new Set<Material>();
    scene.traverse((object) => {
      if (object instanceof THREE.Mesh || object instanceof THREE.InstancedMesh) {
        if (!disposedGeometry.has(object.geometry)) {
          object.geometry.dispose();
          disposedGeometry.add(object.geometry);
        }
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        for (const material of materials) {
          if (!disposedMaterials.has(material)) {
            material.dispose();
            disposedMaterials.add(material);
          }
        }
      }
    });
    renderer.dispose();
  }

  renderer.render(scene, camera);
  return { move, click, hide, resize, dispose };
}
