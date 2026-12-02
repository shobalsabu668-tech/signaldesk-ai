"use client";

import {
  useEffect,
  useRef,
  forwardRef,
  useImperativeHandle,
  useMemo,
  type RefObject,
} from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { StudioEnvironment } from "@/components/three/studio-environment";

export interface CursorSceneControls {
  setTarget: (x: number, y: number) => void;
  setMode: (mode: string) => void;
  setLabel: (label: string) => void;
  setPressed: (pressed: boolean) => void;
  setVelocity: (vx: number, vy: number) => void;
  setVisible: (visible: boolean) => void;
}

/** How the cursor looks in each mode. Scales are relative to the 9px orb and the ring geometry. */
interface ModeLook {
  color: number;
  orb: number;
  outer: number;
  outerOpacity: number;
  inner: number;
  innerOpacity: number;
  /** Trail strength: 1 is full; lower values need faster movement and emit fewer particles. */
  trail: number;
}

const MINT = 0xa8e2c5;
const BLUE = 0x8cb9d4;

// Plain areas get a small orb with a thin halo, so it never hides the text under it;
// links, buttons and the model grow it step by step.
const pointerLook: ModeLook = { color: MINT, orb: 0.62, outer: 0.8, outerOpacity: 0, inner: 0.86, innerOpacity: 0.3, trail: 0.5 };
const linkLook: ModeLook = { color: BLUE, orb: 0.9, outer: 1, outerOpacity: 0.35, inner: 0.9, innerOpacity: 0.3, trail: 1 };
const buttonLook: ModeLook = { color: MINT, orb: 1.22, outer: 1.45, outerOpacity: 0.6, inner: 0.9, innerOpacity: 0.3, trail: 1 };
const viewLook: ModeLook = { color: BLUE, orb: 1.32, outer: 1.55, outerOpacity: 0.5, inner: 0.9, innerOpacity: 0.3, trail: 1 };

const MODE_LOOKS: Record<string, ModeLook> = {
  default: pointerLook,
  link: linkLook,
  drag: { ...linkLook, color: MINT },
  button: buttonLook,
  magnetic: buttonLook,
  play: buttonLook,
  view: viewLook,
  image: viewLook,
};

const PARTICLE_COUNT = 24;
/** Share of the remaining distance covered per 60 Hz frame. The orb stays close to the
 *  pointer so clicks land where they appear to; the rings trail behind with inertia. */
const ORB_FOLLOW = 0.5;
const RING_FOLLOW = 0.2;
const DAMPING = 0.82;
/** After this long without input the breathing stops and the scene stops drawing. */
const IDLE_MS = 1800;
/** Distance in CSS pixels from the cursor centre to the bottom of its label. */
const LABEL_OFFSET = 30;

interface CursorSceneProps {
  /** DOM element (owned by AdaptiveCursor) that shows the short label above the cursor. */
  labelRef?: RefObject<HTMLSpanElement | null>;
  /** Called if the browser drops the WebGL context, so the system cursor can return. */
  onContextLost?: () => void;
}

const CursorScene = forwardRef<CursorSceneControls, CursorSceneProps>(
  ({ labelRef, onContextLost }, ref) => (
    <Canvas
      orthographic
      // The default camera sits at z = 5, which would clip the front of the
      // 9px-radius orb; pull it back so the whole sphere is in front of it.
      camera={{ position: [0, 0, 100], near: 0.1, far: 1000 }}
      dpr={[1, 2]}
      gl={{ alpha: true, antialias: true, powerPreference: "high-performance" }}
      // The host element is already fixed to the viewport and owns the stacking order.
      style={{ position: "absolute", inset: 0, pointerEvents: "none" }}
      frameloop="demand"
      onCreated={({ gl }) => {
        gl.domElement.addEventListener("webglcontextlost", () => onContextLost?.(), { once: true });
      }}
    >
      <InnerCursor ref={ref} labelRef={labelRef} />
    </Canvas>
  ),
);

const InnerCursor = forwardRef<CursorSceneControls, Pick<CursorSceneProps, "labelRef">>(
  ({ labelRef }, ref) => {
    // frameloop="demand": nothing draws unless invalidate() asks for a frame.
    const { size: r3fSize, invalidate } = useThree();

  const anim = useRef({
    visible: false,
    targetX: 0,
    targetY: 0,
    orbX: -2000,
    orbY: -2000,
    ringX: -2000,
    ringY: -2000,
    lastActive: 0,
    mode: "default",
    label: "",
    pressed: false,
    vx: 0,
    vy: 0,
    pressPulseScale: 0,
    pressPulseOpacity: 0,
    breath: 0,
    orbit: 0,
  });

  const sphereRef = useRef<THREE.Mesh | null>(null);
  const outerRingRef = useRef<THREE.Mesh | null>(null);
  const innerRingRef = useRef<THREE.Mesh | null>(null);
  const pulseRef = useRef<THREE.Mesh | null>(null);
  const particlesRef = useRef<THREE.InstancedMesh | null>(null);

  const particlePool = useRef<{
    active: boolean;
    x: number;
    y: number;
    sx: number;
    sy: number;
    life: number;
    maxLife: number;
  }[]>([]);

  /** Keeps the DOM label centred just above the orb's current position. */
  const placeLabel = (element: HTMLElement) => {
    const a = anim.current;
    element.style.transform = `translate3d(${Math.round(a.orbX)}px, ${Math.round(a.orbY - LABEL_OFFSET)}px, 0) translate(-50%, -100%)`;
  };

  const tmpColor = useRef(new THREE.Color());
  const lookColor = useRef(new THREE.Color());
  const tmpMatrix = useRef(new THREE.Matrix4());
  const tmpVector = useRef(new THREE.Vector3());
  const tmpVector2 = useRef(new THREE.Vector3());
  const tmpQuaternion = useRef(new THREE.Quaternion());

  const particlesMesh = useMemo(() => {
    const geometry = new THREE.CircleGeometry(2.5, 6);
    // White base so the per-instance colour is shown as-is. vertexColors must
    // stay off: CircleGeometry has no colour attribute, so it would render black.
    const material = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      depthWrite: false,
    });
    const mesh = new THREE.InstancedMesh(
      geometry,
      material,
      PARTICLE_COUNT,
    );
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    if (mesh.instanceColor) {
      mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    }
    // Instances move anywhere on screen; the bounding sphere is computed once
    // and would cull them.
    mesh.frustumCulled = false;
    return mesh;
  }, []);

  useEffect(
    () => () => {
      // <primitive> objects are not disposed by React Three Fiber.
      particlesMesh.geometry.dispose();
      (particlesMesh.material as THREE.Material).dispose();
      particlesMesh.dispose();
    },
    [particlesMesh],
  );

  useEffect(() => {
    if (particlePool.current.length === 0) {
      for (let i = 0; i < PARTICLE_COUNT; i++) {
        particlePool.current.push({
          active: false,
          x: 0,
          y: 0,
          sx: 0,
          sy: 0,
          life: 0,
          maxLife: 0,
        });
      }
    }
  }, []);

  useImperativeHandle(ref, () => ({
    setTarget: (x: number, y: number) => {
      const a = anim.current;
      if (!a.visible) {
        a.visible = true;
        a.orbX = a.ringX = x;
        a.orbY = a.ringY = y;
      }
      a.targetX = x;
      a.targetY = y;
      a.lastActive = performance.now();
      invalidate();
    },
    setMode: (mode: string) => {
      if (anim.current.mode === mode) return;
      anim.current.mode = mode;
      anim.current.lastActive = performance.now();
      invalidate();
    },
    setLabel: (label: string) => {
      anim.current.label = label;
      const element = labelRef?.current;
      if (!element) return;
      if (element.textContent !== label) element.textContent = label;
      // Place it before showing it, so it never flashes at its last position.
      if (label) placeLabel(element);
      element.dataset.visible = label ? "true" : "false";
    },
    setPressed: (pressed: boolean) => {
      const a = anim.current;
      a.pressed = pressed;
      a.lastActive = performance.now();
      if (pressed) {
        a.pressPulseScale = 0.5;
        a.pressPulseOpacity = 0.45;
      }
      invalidate();
    },
    setVelocity: (vx: number, vy: number) => {
      anim.current.vx = vx;
      anim.current.vy = vy;
      invalidate();
    },
    setVisible: (visible: boolean) => {
      anim.current.visible = visible;
      if (!visible) {
        anim.current.pressPulseScale = 0;
        anim.current.pressPulseOpacity = 0;
        if (labelRef?.current) labelRef.current.dataset.visible = "false";
      }
      invalidate();
    },
  }));

  // React Three Fiber keeps the orthographic frustum at one unit per CSS pixel,
  // centred on the viewport, so screen coordinates only need re-centring.
  useFrame((_, delta) => {
    const { width, height } = r3fSize;
    if (!width || !height) return;

    const a = anim.current;
    const sphere = sphereRef.current;
    const outerRing = outerRingRef.current;
    const innerRing = innerRingRef.current;
    const pulse = pulseRef.current;
    const particles = particlesRef.current;

    if (
      !sphere ||
      !outerRing ||
      !innerRing ||
      !pulse ||
      !particles
    ) {
      return;
    }

    // Rates are tuned per 60 Hz frame; scale them by the real frame time so the
    // cursor feels the same on 60 and 144 Hz screens. A long gap (the scene was
    // idle) counts as at most two frames.
    const frames = Math.min(delta, 1 / 30) * 60;
    const step = (rate: number) => 1 - Math.pow(1 - rate, frames);
    const ease = step(0.18);
    const look = MODE_LOOKS[a.mode] ?? MODE_LOOKS.default;

    const orbStep = step(ORB_FOLLOW);
    a.orbX += (a.targetX - a.orbX) * orbStep;
    a.orbY += (a.targetY - a.orbY) * orbStep;

    const dx = a.targetX - a.ringX;
    const dy = a.targetY - a.ringY;
    const speed = Math.sqrt(dx * dx + dy * dy);
    const ringStep = step(RING_FOLLOW);
    const damping = Math.pow(DAMPING, frames);
    a.ringX += dx * ringStep;
    a.ringY += dy * ringStep;
    a.vx *= damping;
    a.vy *= damping;
    a.ringX += a.vx * 0.12 * frames;
    a.ringY += a.vy * 0.12 * frames;

    const orbWorldX = a.orbX - width / 2;
    const orbWorldY = height / 2 - a.orbY;
    const ringWorldX = a.ringX - width / 2;
    const ringWorldY = height / 2 - a.ringY;

    sphere.position.set(orbWorldX, orbWorldY, 0);
    pulse.position.set(orbWorldX, orbWorldY, 0);
    outerRing.position.set(ringWorldX, ringWorldY, 0);
    innerRing.position.set(ringWorldX, ringWorldY, 0);
    // Particles stay at the origin: each instance matrix already holds its
    // own world position.

    const label = labelRef?.current;
    if (label && a.label) placeLabel(label);

    a.breath += 0.04 * frames;
    const breathScale = 1 + Math.sin(a.breath) * 0.015;
    const pressedScale = a.pressed ? 0.8 : 1;

    // Colour, size and ring opacity ease toward the mode's look, so moving
    // between text, links and buttons morphs the cursor instead of snapping it.
    const sphereMaterial = sphere.material as THREE.MeshPhysicalMaterial;
    const targetColor = lookColor.current.setHex(look.color);
    const color = sphereMaterial.color;
    const colorGap =
      Math.abs(color.r - targetColor.r) +
      Math.abs(color.g - targetColor.g) +
      Math.abs(color.b - targetColor.b);
    color.lerp(targetColor, ease);

    const targetSphereScale = look.orb * pressedScale * breathScale;
    const sphereScale = THREE.MathUtils.lerp(sphere.scale.x, targetSphereScale, ease);
    sphere.scale.setScalar(sphereScale);

    if (speed > 0.5) {
      const targetRot = Math.atan2(dy, dx) + Math.PI / 2;
      sphere.rotation.z = THREE.MathUtils.lerp(
        sphere.rotation.z,
        targetRot,
        0.2,
      );
    }

    const outerMaterial = outerRing.material as THREE.MeshBasicMaterial;
    outerMaterial.color.copy(color);
    const targetOuterScale = look.outer * pressedScale * breathScale;
    outerRing.scale.setScalar(
      THREE.MathUtils.lerp(outerRing.scale.x, targetOuterScale, ease),
    );
    outerMaterial.opacity = THREE.MathUtils.lerp(outerMaterial.opacity, look.outerOpacity, ease);
    outerRing.visible = outerMaterial.opacity > 0.01;

    const innerMaterial = innerRing.material as THREE.MeshBasicMaterial;
    innerMaterial.color.copy(color);
    innerRing.scale.setScalar(
      THREE.MathUtils.lerp(innerRing.scale.x, look.inner * breathScale, ease),
    );
    innerMaterial.opacity = THREE.MathUtils.lerp(innerMaterial.opacity, look.innerOpacity, ease);

    const pulseMaterial = pulse.material as THREE.MeshBasicMaterial;
    pulseMaterial.color.copy(color);
    if (a.pressPulseScale > 0 || a.pressPulseOpacity > 0.01) {
      a.pressPulseScale += 0.22 * frames;
      a.pressPulseOpacity *= Math.pow(0.82, frames);
      if (a.pressPulseOpacity < 0.01) {
        a.pressPulseScale = 0;
        a.pressPulseOpacity = 0;
      }
      pulse.scale.setScalar(a.pressPulseScale);
      pulseMaterial.opacity = a.pressPulseOpacity;
      pulse.visible = true;
    } else {
      pulse.visible = false;
    }

    // Plain areas get a lighter trail: it needs a faster movement to start.
    if (a.visible && speed > 7 / look.trail) {
      const spawnCount = Math.floor(speed * 0.04 * look.trail);
      // Points from the pointer back toward the lagging rings, i.e. behind
      // the direction of travel, so the trail falls behind rather than ahead.
      const angle =
        Math.atan2(a.ringY - a.targetY, a.ringX - a.targetX) +
        (Math.random() - 0.5) * 0.5;
      const dist = 10 + Math.random() * 14;
      for (let i = 0; i < spawnCount; i++) {
        const dead = particlePool.current.find((p) => !p.active);
        if (!dead) break;
        dead.active = true;
        dead.x = a.ringX + Math.cos(angle) * dist;
        dead.y = a.ringY + Math.sin(angle) * dist;
        dead.sx = Math.cos(angle) * (0.8 + Math.random() * 2);
        dead.sy = Math.sin(angle) * (0.8 + Math.random() * 2);
        dead.life = 1;
        dead.maxLife = 0.45 + Math.random() * 0.5;
      }
    }

    let activeCount = 0;
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const p = particlePool.current[i];
      if (!p.active) continue;
      p.life -= 0.05 * frames;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.x += p.sx * frames;
      p.y += p.sy * frames;
      const drag = Math.pow(0.94, frames);
      p.sx *= drag;
      p.sy *= drag;

      const opacity = p.life / p.maxLife;
      const scale = 1.6 * opacity;

      tmpVector.current.set(p.x - width / 2, height / 2 - p.y, 0);
      tmpVector2.current.set(scale, scale, 1);
      tmpMatrix.current.compose(
        tmpVector.current,
        tmpQuaternion.current,
        tmpVector2.current,
      );
      particles.setMatrixAt(activeCount, tmpMatrix.current);
      particles.setColorAt(activeCount, tmpColor.current.copy(color));
      activeCount++;
    }

    particles.count = activeCount;
    particles.instanceMatrix.needsUpdate = true;
    const instanceColors = particles.instanceColor;
    if (activeCount > 0 && instanceColors) {
      instanceColors.needsUpdate = true;
    }

    const settling =
      Math.abs(a.targetX - a.orbX) + Math.abs(a.targetY - a.orbY) > 0.2 ||
      speed > 0.5 ||
      Math.abs(a.vx) + Math.abs(a.vy) > 0.05 ||
      Math.abs(sphereScale - targetSphereScale) > 0.004 ||
      Math.abs(outerRing.scale.x - targetOuterScale) > 0.004 ||
      Math.abs(outerMaterial.opacity - look.outerOpacity) > 0.004 ||
      colorGap > 0.006 ||
      a.pressPulseOpacity > 0.01 ||
      activeCount > 0;
    // While the pointer is in use the orb breathes; once it has rested a moment
    // and everything has settled, no more frames are drawn until the next input.
    const lively = a.visible && performance.now() - a.lastActive < IDLE_MS;

    if (lively || settling) invalidate();
  });

  return (
    <>
      <StudioEnvironment intensity={0.8} />
      {/* Directional lights only depend on direction, so the orb is lit the
          same way wherever it is on screen. */}
      <hemisphereLight args={["#eaf5f0", "#0b0e10", 0.5]} />
      <directionalLight position={[-0.45, 0.6, 1]} intensity={1.6} color="#ffffff" />
      <directionalLight position={[0.6, -0.5, 0.6]} intensity={0.55} color="#a8e2c5" />

      {/* A small liquid-glass orb: clearcoat and a faint iridescent film. */}
      <mesh ref={sphereRef} scale={0.62}>
        <sphereGeometry args={[9, 48, 32]} />
        <meshPhysicalMaterial
          color="#a8e2c5"
          metalness={0.35}
          roughness={0.16}
          clearcoat={1}
          clearcoatRoughness={0.06}
          iridescence={0.55}
          iridescenceIOR={1.35}
          emissive="#a8e2c5"
          emissiveIntensity={0.12}
        />
        {/* Dark backing that moves and scales with the orb: it keeps the pale
            orb visible over light surfaces such as the primary button. */}
        <mesh position-z={-10}>
          <circleGeometry args={[12, 48]} />
          <meshBasicMaterial color="#0b0e10" transparent opacity={0.3} depthWrite={false} />
        </mesh>
      </mesh>

      <mesh ref={outerRingRef} scale={0.8} visible={false}>
        <ringGeometry args={[11, 17, 32]} />
        <meshBasicMaterial
          color="#a8e2c5"
          transparent
          opacity={0}
          depthWrite={false}
        />
      </mesh>

      <mesh ref={innerRingRef} scale={0.86}>
        <ringGeometry args={[6, 8.5, 24]} />
        <meshBasicMaterial
          color="#a8e2c5"
          transparent
          opacity={0.3}
          depthWrite={false}
        />
      </mesh>

      <mesh ref={pulseRef}>
        <ringGeometry args={[0, 6, 32]} />
        <meshBasicMaterial
          color="#a8e2c5"
          transparent
          opacity={0}
          depthWrite={false}
        />
      </mesh>

      <primitive object={particlesMesh} ref={particlesRef} />
    </>
    );
  }
);
InnerCursor.displayName = "InnerCursor";

CursorScene.displayName = "CursorScene";

export default CursorScene;
