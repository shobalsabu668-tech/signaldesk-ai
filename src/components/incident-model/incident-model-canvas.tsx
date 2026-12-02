"use client";

import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";
import { StudioEnvironment } from "@/components/three/studio-environment";
import {
  MODEL_CAMERA,
  MODEL_LINKS,
  PLINTH_RADIUS,
  STATUS_COLORS,
  TOWER_RADIUS,
  attachPoint,
  pathPoint,
  type ModelLink,
  type ModelNode,
  type Vec3,
} from "./model-data";

export interface StagePointer {
  /** -1 (left / top) to 1 (right / bottom). */
  x: number;
  y: number;
  inside: boolean;
}

export interface IncidentModelCanvasProps {
  nodes: readonly ModelNode[];
  selectedId: string;
  hoveredId: string | null;
  onSelect: (id: string) => void;
  onHover: (id: string | null) => void;
  /** Label anchor elements owned by the wrapper; positioned here every frame. */
  labelAnchors: RefObject<Map<string, HTMLElement>>;
  pointer: RefObject<StagePointer>;
  /** False when the user prefers reduced motion: no intro, drift, or pulses. */
  animate: boolean;
  /** False while the stage is off screen, so the render loop can stop. */
  running: boolean;
  onReady: () => void;
  onContextLost: () => void;
}

/* ------------------------------------------------------------------ */
/* Motion                                                              */
/* ------------------------------------------------------------------ */

const INTRO_SECONDS = 1.7;
const GRAPHITE = "#182025";
const PATH_IDLE = "#4d6672";

function clamp01(value: number) {
  return Math.min(1, Math.max(0, value));
}

function easeOutCubic(value: number) {
  return 1 - (1 - value) ** 3;
}

/** 0 → 1 over the opening assembly; always 1 when motion is reduced. */
function introAt(time: number, animate: boolean) {
  return animate ? clamp01(time / INTRO_SECONDS) : 1;
}

function stagger(intro: number, start: number, span: number) {
  return easeOutCubic(clamp01((intro - start) / span));
}

/** Gentle vertical drift for floating items, shared by their meshes and labels. */
function floatOffset(index: number, time: number, animate: boolean) {
  return animate ? Math.sin(time * 0.85 + index * 1.7) * 0.035 : 0;
}

/* ------------------------------------------------------------------ */
/* Procedural textures (no external assets)                            */
/* ------------------------------------------------------------------ */

function radialTexture(inner: string, outer: string) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const context = canvas.getContext("2d")!;
  const gradient = context.createRadialGradient(64, 64, 0, 64, 64, 64);
  gradient.addColorStop(0, inner);
  gradient.addColorStop(1, outer);
  context.fillStyle = gradient;
  context.fillRect(0, 0, 128, 128);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** The face of an evidence tile: a tiny log excerpt or runbook checklist. */
function documentTexture(node: ModelNode) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 320;
  const context = canvas.getContext("2d")!;
  const background = context.createLinearGradient(0, 0, 0, 320);
  background.addColorStop(0, "#152025");
  background.addColorStop(1, "#0b1114");
  context.fillStyle = background;
  context.fillRect(0, 0, 512, 320);

  const accent = STATUS_COLORS[node.status];
  context.fillStyle = accent;
  context.beginPath();
  context.arc(40, 46, 8, 0, Math.PI * 2);
  context.fill();
  context.font = "600 30px 'Cascadia Code', Consolas, 'SFMono-Regular', monospace";
  context.fillStyle = "#e3eee9";
  context.fillText(node.label, 62, 57);
  context.fillStyle = "rgba(168, 226, 197, .16)";
  context.fillRect(28, 86, 456, 2);

  if (node.kind === "log") {
    const widths = [300, 250, 340, 210, 280];
    widths.forEach((width, row) => {
      const y = 116 + row * 38;
      const cited = row === 2;
      if (cited) {
        context.fillStyle = "rgba(229, 181, 110, .14)";
        context.fillRect(22, y - 12, 468, 30);
        context.fillStyle = "#e5b56e";
        context.fillRect(22, y - 12, 4, 30);
      }
      context.fillStyle = "rgba(140, 153, 157, .55)";
      context.fillRect(40, y, 74, 8);
      context.fillStyle = cited ? "#f0c98e" : "rgba(192, 204, 200, .5)";
      context.fillRect(130, y, width, 8);
    });
  } else {
    [true, true, false, false].forEach((done, row) => {
      const y = 112 + row * 46;
      context.strokeStyle = done ? accent : "rgba(140, 153, 157, .6)";
      context.lineWidth = 3;
      context.strokeRect(40, y - 4, 20, 20);
      if (done) {
        context.fillStyle = accent;
        context.fillRect(45, y + 1, 10, 10);
      }
      context.fillStyle = done ? "rgba(214, 232, 224, .7)" : "rgba(192, 204, 200, .42)";
      context.fillRect(78, y + 2, [320, 280, 350, 240][row], 9);
    });
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

interface SharedTextures {
  glow: THREE.Texture;
  shadow: THREE.Texture;
}

/**
 * Additive light that leaves the canvas alpha alone. Three's AdditiveBlending
 * also adds to alpha, and on a transparent canvas that dims the page behind
 * the glow instead of brightening it.
 */
const glowBlending = {
  transparent: true,
  depthWrite: false,
  toneMapped: false,
  blending: THREE.CustomBlending,
  blendEquation: THREE.AddEquation,
  blendSrc: THREE.SrcAlphaFactor,
  blendDst: THREE.OneFactor,
  blendSrcAlpha: THREE.ZeroFactor,
  blendDstAlpha: THREE.OneFactor,
} as const;

/* ------------------------------------------------------------------ */
/* Environment and plinth                                              */
/* ------------------------------------------------------------------ */

const gridVertexShader = /* glsl */ `
  varying vec2 vPosition;
  void main() {
    vPosition = position.xy;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// Anti-aliased engraved grid and range rings, fading toward the plinth edge.
const gridFragmentShader = /* glsl */ `
  uniform vec3 uColor;
  uniform float uRadius;
  uniform float uReveal;
  varying vec2 vPosition;

  float line(float coordinate, float spacing) {
    float scaled = coordinate / spacing;
    float distanceToLine = abs(fract(scaled - 0.5) - 0.5) / fwidth(scaled);
    return 1.0 - min(distanceToLine, 1.0);
  }

  void main() {
    float radius = length(vPosition);
    float grid = max(line(vPosition.x, 0.3), line(vPosition.y, 0.3)) * 0.22;
    float rings = line(radius, 0.78) * 0.5;
    float fade = smoothstep(uRadius, uRadius * 0.35, radius);
    float reveal = smoothstep(uReveal * uRadius * 1.1, uReveal * uRadius * 1.1 - 0.4, radius);
    gl_FragColor = vec4(uColor, max(grid, rings) * fade * reveal * 0.55);
    #include <colorspace_fragment>
  }
`;

function Plinth({ animate }: { animate: boolean }) {
  const group = useRef<THREE.Group>(null);
  const grid = useRef<THREE.ShaderMaterial>(null);
  // Created once; the reveal uniform is then driven every frame through the ref.
  const gridUniforms = useMemo(
    () => ({
      uColor: { value: new THREE.Color("#a8e2c5") },
      uRadius: { value: PLINTH_RADIUS - 0.06 },
      uReveal: { value: 0 },
    }),
    [],
  );

  // A dial of fine ticks around the rim, like an instrument bezel.
  const ticks = useMemo(() => {
    const count = 144;
    const geometry = new THREE.BoxGeometry(0.007, 0.004, 1);
    const material = new THREE.MeshBasicMaterial({ color: "#a8e2c5", transparent: true, opacity: 0.38, toneMapped: false });
    const mesh = new THREE.InstancedMesh(geometry, material, count);
    const matrix = new THREE.Matrix4();
    const position = new THREE.Vector3();
    const rotation = new THREE.Quaternion();
    const scale = new THREE.Vector3();
    const axis = new THREE.Vector3(0, 1, 0);
    for (let index = 0; index < count; index++) {
      const angle = (index / count) * Math.PI * 2;
      const major = index % 12 === 0;
      const length = major ? 0.13 : 0.055;
      const radius = PLINTH_RADIUS - 0.1 - length / 2;
      position.set(Math.cos(angle) * radius, 0.006, Math.sin(angle) * radius);
      rotation.setFromAxisAngle(axis, Math.PI / 2 - angle);
      scale.set(major ? 1.6 : 1, 1, length);
      matrix.compose(position, rotation, scale);
      mesh.setMatrixAt(index, matrix);
    }
    return mesh;
  }, []);

  useEffect(
    () => () => {
      // <primitive> objects are not disposed by React Three Fiber.
      ticks.geometry.dispose();
      (ticks.material as THREE.Material).dispose();
      ticks.dispose();
    },
    [ticks],
  );

  useFrame((state) => {
    const intro = introAt(state.clock.elapsedTime, animate);
    if (grid.current) grid.current.uniforms.uReveal.value = stagger(intro, 0.05, 0.6);
    if (group.current) group.current.position.y = -0.12 * (1 - stagger(intro, 0, 0.35));
  });

  return (
    <group ref={group}>
      <mesh position-y={-0.13}>
        <cylinderGeometry args={[PLINTH_RADIUS, PLINTH_RADIUS + 0.07, 0.26, 128, 1]} />
        <meshPhysicalMaterial color="#121a1e" metalness={0.78} roughness={0.32} clearcoat={0.8} clearcoatRoughness={0.25} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={0.002}>
        <circleGeometry args={[PLINTH_RADIUS - 0.015, 128]} />
        <meshStandardMaterial color="#0c1214" roughness={0.82} metalness={0.3} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={0.004}>
        <circleGeometry args={[PLINTH_RADIUS - 0.06, 128]} />
        <shaderMaterial
          ref={grid}
          uniforms={gridUniforms}
          vertexShader={gridVertexShader}
          fragmentShader={gridFragmentShader}
          transparent
          depthWrite={false}
        />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={0.005}>
        <ringGeometry args={[PLINTH_RADIUS - 0.03, PLINTH_RADIUS - 0.012, 192]} />
        <meshBasicMaterial color="#a8e2c5" transparent opacity={0.42} toneMapped={false} />
      </mesh>
      <primitive object={ticks} />
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Services, database, hypothesis, evidence                            */
/* ------------------------------------------------------------------ */

interface NodeVisualProps {
  node: ModelNode;
  index: number;
  selected: boolean;
  hovered: boolean;
  animate: boolean;
  textures: SharedTextures;
  onSelect: (id: string) => void;
  onHover: (id: string | null) => void;
}

function useNodeHandlers(id: string, onSelect: (id: string) => void, onHover: (id: string | null) => void) {
  return useMemo(
    () => ({
      onClick: (event: ThreeEvent<MouseEvent>) => {
        event.stopPropagation();
        onSelect(id);
      },
      onPointerOver: (event: ThreeEvent<PointerEvent>) => {
        event.stopPropagation();
        onHover(id);
      },
      onPointerOut: () => onHover(null),
    }),
    [id, onSelect, onHover],
  );
}

/** A ring on the plinth around the selected or hovered tower. */
function BaseRing({ radius, color, selected, hovered }: { radius: number; color: string; selected: boolean; hovered: boolean }) {
  if (!selected && !hovered) return null;
  return (
    <mesh rotation-x={-Math.PI / 2} position-y={0.008}>
      <ringGeometry args={[radius + 0.07, radius + 0.09, 72]} />
      <meshBasicMaterial color={selected ? "#eef6f2" : color} transparent opacity={selected ? 0.85 : 0.55} toneMapped={false} depthWrite={false} />
    </mesh>
  );
}

function Tower({ node, index, selected, hovered, animate, textures, onSelect, onHover }: NodeVisualProps) {
  const body = useRef<THREE.Group>(null);
  const glowMaterial = useRef<THREE.MeshBasicMaterial>(null);
  /** Holds only the lit status parts (band, cap, platter seams). */
  const accents = useRef<THREE.Group>(null);
  const handlers = useNodeHandlers(node.id, onSelect, onHover);
  const color = STATUS_COLORS[node.status];
  const affected = node.status === "affected";
  const radius = TOWER_RADIUS;
  const height = node.height;
  const sides = node.kind === "gateway" ? 6 : 64;

  useFrame((state) => {
    const time = state.clock.elapsedTime;
    // Every intro stagger finishes before the intro clock reaches 1.
    const rise = stagger(introAt(time, animate), 0.1 + index * 0.07, 0.35);
    if (body.current) body.current.scale.set(1, Math.max(0.04, rise), 1);
    const pulse = affected && animate ? 0.5 + 0.5 * Math.sin(time * 2.2 + index) : 0.5;
    const emphasis = selected ? 0.25 : hovered ? 0.15 : 0;
    // Around 1 the status colour reads true; affected parts breathe above it.
    const intensity = (affected ? 0.8 + pulse * 0.4 : 0.9) + emphasis;
    accents.current?.children.forEach((child) => {
      ((child as THREE.Mesh).material as THREE.MeshStandardMaterial).emissiveIntensity = intensity;
    });
    if (glowMaterial.current) glowMaterial.current.opacity = (affected ? 0.22 + pulse * 0.2 : 0.12) + emphasis * 0.25;
  });

  const shell = (
    <meshPhysicalMaterial color={GRAPHITE} metalness={0.62} roughness={0.3} clearcoat={1} clearcoatRoughness={0.18} />
  );
  // A near-black base, so the emissive status colour is not washed out by the lights.
  const lit = <meshStandardMaterial color="#07090a" emissive={color} emissiveIntensity={1} toneMapped={false} side={THREE.DoubleSide} />;
  const platter = 0.13;
  const seam = 0.045;

  return (
    <group position={[node.position[0], 0, node.position[2]]} {...handlers}>
      {/* Contact shadow and coloured light pool on the plinth. */}
      <mesh rotation-x={-Math.PI / 2} position-y={0.006} renderOrder={1}>
        <planeGeometry args={[1.15, 1.15]} />
        <meshBasicMaterial map={textures.shadow} transparent opacity={0.75} depthWrite={false} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={0.007} renderOrder={2}>
        <planeGeometry args={[1.5, 1.5]} />
        <meshBasicMaterial ref={glowMaterial} map={textures.glow} color={color} opacity={0.15} {...glowBlending} />
      </mesh>
      <BaseRing radius={radius * (node.kind === "database" ? 1.08 : 1)} color={color} selected={selected} hovered={hovered} />

      <group ref={body}>
        {node.kind === "database" ? (
          // Three stacked platters, the classic database form, with lit seams.
          <>
            {[0, 1, 2].map((slot) => (
              <mesh key={slot} position-y={platter / 2 + slot * (platter + seam)}>
                <cylinderGeometry args={[radius * 1.08, radius * 1.08, platter, 64]} />
                {shell}
              </mesh>
            ))}
            <group ref={accents}>
              {[0, 1, 2].map((slot) => (
                <mesh key={slot} position-y={platter + seam / 2 + slot * (platter + seam)}>
                  <cylinderGeometry args={[radius * 0.98, radius * 0.98, seam, 64, 1, true]} />
                  {lit}
                </mesh>
              ))}
            </group>
          </>
        ) : (
          <>
            <mesh position-y={height / 2}>
              <cylinderGeometry args={[radius, radius * 1.05, height, sides]} />
              {shell}
            </mesh>
            {/* Lit status band and cap. */}
            <group ref={accents}>
              {/* Same segment count as the body, so the band follows a hexagonal gateway's faces. */}
              <mesh position-y={height * 0.64}>
                <cylinderGeometry args={[radius * 1.026, radius * 1.026, 0.02, sides, 1, true]} />
                {lit}
              </mesh>
              <mesh position-y={height + 0.008}>
                <cylinderGeometry args={[radius * 0.9, radius * 0.9, 0.016, sides]} />
                {lit}
              </mesh>
            </group>
          </>
        )}
      </group>
    </group>
  );
}

function Hypothesis({ node, index, selected, hovered, animate, textures, onSelect, onHover }: NodeVisualProps) {
  const group = useRef<THREE.Group>(null);
  const outer = useRef<THREE.Mesh>(null);
  const inner = useRef<THREE.Mesh>(null);
  const handlers = useNodeHandlers(node.id, onSelect, onHover);
  const color = STATUS_COLORS[node.status];

  useFrame((state) => {
    const time = state.clock.elapsedTime;
    const arrive = stagger(introAt(time, animate), 0.5, 0.4);
    const emphasis = selected ? 1.12 : hovered ? 1.06 : 1;
    if (group.current) {
      group.current.position.set(node.position[0], node.position[1] + floatOffset(index, time, animate) + (1 - arrive) * 0.35, node.position[2]);
      group.current.scale.setScalar(Math.max(0.01, arrive) * emphasis);
    }
    const spin = animate ? time : 0;
    if (outer.current) outer.current.rotation.set(1.15, 0, spin * 0.55);
    if (inner.current) inner.current.rotation.set(0.35, spin * 0.9, 0.4);
  });

  return (
    <group ref={group} {...handlers}>
      <sprite scale={1.15}>
        <spriteMaterial map={textures.glow} color={color} opacity={0.42} {...glowBlending} />
      </sprite>
      <mesh>
        <sphereGeometry args={[0.1, 48, 32]} />
        <meshPhysicalMaterial color={color} emissive={color} emissiveIntensity={0.55} metalness={0.2} roughness={0.15} clearcoat={1} />
      </mesh>
      <mesh ref={outer}>
        <torusGeometry args={[0.27, 0.011, 12, 128]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={1.1} toneMapped={false} />
      </mesh>
      <mesh ref={inner}>
        <torusGeometry args={[0.19, 0.006, 10, 96]} />
        <meshStandardMaterial color="#f6e3c4" emissive={color} emissiveIntensity={0.6} transparent opacity={0.75} />
      </mesh>
      {/* Generous invisible hit area, so the small object is easy to pick. */}
      <mesh visible={false}>
        <sphereGeometry args={[0.34, 12, 8]} />
      </mesh>
    </group>
  );
}

function EvidenceTile({ node, index, selected, hovered, animate, textures, onSelect, onHover }: NodeVisualProps) {
  const group = useRef<THREE.Group>(null);
  const handlers = useNodeHandlers(node.id, onSelect, onHover);
  const color = STATUS_COLORS[node.status];

  const { slab, edges, face } = useMemo(() => {
    const slab = new THREE.BoxGeometry(0.72, 0.45, 0.024);
    return { slab, edges: new THREE.EdgesGeometry(slab), face: documentTexture(node) };
  }, [node]);
  useEffect(
    () => () => {
      slab.dispose();
      edges.dispose();
      face.dispose();
    },
    [slab, edges, face],
  );

  useFrame((state) => {
    const time = state.clock.elapsedTime;
    const arrive = stagger(introAt(time, animate), Math.min(0.6, 0.3 + index * 0.05), 0.35);
    const emphasis = selected ? 1.08 : hovered ? 1.04 : 1;
    if (group.current) {
      group.current.position.set(node.position[0], node.position[1] + floatOffset(index, time, animate) + (1 - arrive) * 0.3, node.position[2]);
      group.current.scale.setScalar(Math.max(0.01, arrive) * emphasis);
    }
  });

  // Tilted back toward the camera and turned slightly toward the centre.
  return (
    <group ref={group} {...handlers}>
      <group rotation={[-0.46, -node.position[0] * 0.14, 0]}>
        <sprite scale={[1.5, 1.1, 1]} position-z={-0.05}>
          <spriteMaterial map={textures.glow} color={color} opacity={selected ? 0.32 : 0.16} {...glowBlending} />
        </sprite>
        <mesh geometry={slab}>
          <meshPhysicalMaterial
            color="#ffffff"
            map={face}
            emissiveMap={face}
            emissive="#ffffff"
            emissiveIntensity={selected ? 0.85 : hovered ? 0.7 : 0.55}
            metalness={0.1}
            roughness={0.22}
            clearcoat={1}
            clearcoatRoughness={0.08}
          />
        </mesh>
        <lineSegments geometry={edges}>
          <lineBasicMaterial color={selected ? "#eef6f2" : color} transparent opacity={selected ? 0.95 : 0.55} toneMapped={false} />
        </lineSegments>
      </group>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Paths and citation threads                                          */
/* ------------------------------------------------------------------ */

function DependencyPath({ link, from, to, animate, textures }: { link: ModelLink; from: ModelNode; to: ModelNode; animate: boolean; textures: SharedTextures }) {
  const affected = link.kind === "affected";
  const pulses = useRef<(THREE.Group | null)[]>([]);
  const color = affected ? STATUS_COLORS.affected : PATH_IDLE;

  const { curve, geometry } = useMemo(() => {
    const start: Vec3 = [from.position[0], 0.02, from.position[2]];
    const end: Vec3 = [to.position[0], 0.02, to.position[2]];
    const points = Array.from({ length: 33 }, (_, step) => new THREE.Vector3(...pathPoint(start, end, step / 32)));
    const curve = new THREE.CatmullRomCurve3(points);
    return { curve, geometry: new THREE.TubeGeometry(curve, 72, affected ? 0.017 : 0.009, 10, false) };
  }, [from, to, affected]);
  useEffect(() => () => geometry.dispose(), [geometry]);

  const point = useMemo(() => new THREE.Vector3(), []);
  useFrame((state) => {
    const time = state.clock.elapsedTime;
    const reveal = stagger(introAt(time, animate), 0.35, 0.35);
    const segments = geometry.index ? geometry.index.count / 6 : 0;
    geometry.setDrawRange(0, Math.floor(segments * reveal) * 6);
    pulses.current.forEach((pulse, slot) => {
      if (!pulse) return;
      pulse.visible = animate && reveal >= 1;
      if (!pulse.visible) return;
      curve.getPointAt((time * 0.3 + slot / 3) % 1, point);
      pulse.position.copy(point);
    });
  });

  return (
    <group>
      <mesh geometry={geometry}>
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={affected ? 1.1 : 0.35} metalness={0.3} roughness={0.4} toneMapped={!affected} />
      </mesh>
      {affected &&
        [0, 1, 2].map((slot) => (
          <group key={slot} ref={(pulse) => { pulses.current[slot] = pulse; }} visible={false}>
            <mesh>
              <sphereGeometry args={[0.028, 16, 12]} />
              <meshBasicMaterial color="#ffe0d8" toneMapped={false} />
            </mesh>
            <sprite scale={0.36}>
              <spriteMaterial map={textures.glow} color={color} opacity={0.75} {...glowBlending} />
            </sprite>
          </group>
        ))}
    </group>
  );
}

const threadVertexShader = /* glsl */ `
  attribute float lineDistance;
  varying float vDistance;
  void main() {
    vDistance = lineDistance;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// Dashes that flow from the source of evidence toward the claim it supports.
const threadFragmentShader = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOffset;
  uniform float uOpacity;
  varying float vDistance;
  void main() {
    if (fract((vDistance - uOffset) / 0.08) > 0.55) discard;
    gl_FragColor = vec4(uColor, uOpacity);
    #include <colorspace_fragment>
  }
`;

interface ThreadSpec {
  key: string;
  from: Vec3;
  to: Vec3;
  color: string;
  /** When in the intro the thread appears (0–1). */
  delay: number;
  /** Set when the source end floats, so the thread follows it. */
  floatIndex?: number;
}

function Thread({ spec, animate }: { spec: ThreadSpec; animate: boolean }) {
  const { from, to, color, delay, floatIndex } = spec;
  const lineRef = useRef<THREE.Line>(null);
  const line = useMemo(() => {
    const start = new THREE.Vector3(...from);
    const end = new THREE.Vector3(...to);
    const points = Array.from({ length: 2 }, (_, step) => start.clone().lerp(end, step));
    const geometry = new THREE.BufferGeometry().setFromPoints(points);
    geometry.setAttribute("lineDistance", new THREE.Float32BufferAttribute([0, start.distanceTo(end)], 1));
    const material = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(color) },
        uOffset: { value: 0 },
        uOpacity: { value: 0 },
      },
      vertexShader: threadVertexShader,
      fragmentShader: threadFragmentShader,
      transparent: true,
      depthWrite: false,
    });
    return new THREE.Line(geometry, material);
  }, [from, to, color]);
  useEffect(
    () => () => {
      line.geometry.dispose();
      (line.material as THREE.Material).dispose();
    },
    [line],
  );

  useFrame((state) => {
    const current = lineRef.current;
    if (!current) return;
    const time = state.clock.elapsedTime;
    const material = current.material as THREE.ShaderMaterial;
    material.uniforms.uOpacity.value = 0.75 * stagger(introAt(time, animate), delay, 0.3);
    material.uniforms.uOffset.value = animate ? time * 0.12 : 0;
    // The source end rides along with its floating item.
    if (floatIndex !== undefined) {
      const position = current.geometry.getAttribute("position") as THREE.BufferAttribute;
      position.setY(0, from[1] + floatOffset(floatIndex, time, animate));
      position.needsUpdate = true;
    }
  });

  return <primitive ref={lineRef} object={line} />;
}

/* ------------------------------------------------------------------ */
/* Scene                                                               */
/* ------------------------------------------------------------------ */

function Scene({ nodes, selectedId, hoveredId, onSelect, onHover, labelAnchors, pointer, animate }: IncidentModelCanvasProps) {
  const rig = useRef<THREE.Group>(null);
  const tilt = useRef({ yaw: 0, pitch: 0 });
  const projected = useMemo(() => new THREE.Vector3(), []);
  const { invalidate } = useThree();

  const textures = useMemo<SharedTextures>(
    () => ({
      glow: radialTexture("rgba(255,255,255,1)", "rgba(255,255,255,0)"),
      shadow: radialTexture("rgba(0,0,0,.85)", "rgba(0,0,0,0)"),
    }),
    [],
  );
  useEffect(
    () => () => {
      textures.glow.dispose();
      textures.shadow.dispose();
    },
    [textures],
  );

  // With frameloop="demand" (reduced motion or off screen) state changes still need a frame.
  useEffect(() => invalidate(), [selectedId, hoveredId, invalidate]);

  const nodeById = useMemo(() => new Map(nodes.map((node) => [node.id, node])), [nodes]);
  const floatIndex = useMemo(() => {
    const indices = new Map<string, number>();
    nodes.forEach((node, index) => indices.set(node.id, index));
    return indices;
  }, [nodes]);

  useFrame((state, delta) => {
    const group = rig.current;
    if (!group) return;
    const time = state.clock.elapsedTime;
    const current = pointer.current;

    // Slow drift plus a restrained lean toward the pointer, smoothed so it
    // settles naturally at any frame rate.
    const targetYaw = animate ? Math.sin(time * 0.17) * 0.06 + (current?.inside ? current.x * 0.14 : 0) : 0;
    const targetPitch = animate && current?.inside ? current.y * 0.045 : 0;
    const smoothing = 1 - Math.exp(-Math.min(delta, 0.1) * 3);
    tilt.current.yaw += (targetYaw - tilt.current.yaw) * smoothing;
    tilt.current.pitch += (targetPitch - tilt.current.pitch) * smoothing;
    group.rotation.set(tilt.current.pitch, tilt.current.yaw, 0);
    group.updateMatrixWorld();

    // Keep each DOM label pinned to its point on the model.
    const anchors = labelAnchors.current;
    if (!anchors) return;
    const { width, height } = state.size;
    for (const node of nodes) {
      const element = anchors.get(node.id);
      if (!element) continue;
      const floating = node.kind === "hypothesis" || node.kind === "log" || node.kind === "runbook";
      projected.set(
        node.labelAnchor[0],
        node.labelAnchor[1] + (floating ? floatOffset(floatIndex.get(node.id) ?? 0, time, animate) : 0),
        node.labelAnchor[2],
      );
      group.localToWorld(projected).project(state.camera);
      const x = ((projected.x + 1) / 2) * width;
      const y = ((1 - projected.y) / 2) * height;
      if (element.dataset.live !== "true") {
        element.dataset.live = "true";
        element.style.left = "0px";
        element.style.top = "0px";
      }
      element.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
    }
  });

  // Built once so the line geometry is not recreated on every hover or selection.
  const threads = useMemo<ThreadSpec[]>(() => {
    const specs: ThreadSpec[] = [];
    const floating = (node: ModelNode) => node.kind === "hypothesis" || node.kind === "log" || node.kind === "runbook";
    MODEL_LINKS.filter((link) => link.kind === "citation").forEach((link, slot) => {
      const from = nodeById.get(link.from);
      const to = nodeById.get(link.to);
      if (!from || !to) return;
      specs.push({
        key: `${link.from}-${link.to}`,
        from: attachPoint(from),
        to: attachPoint(to),
        color: STATUS_COLORS.verified,
        delay: 0.62 + slot * 0.06,
        floatIndex: floating(from) ? floatIndex.get(from.id) : undefined,
      });
    });
    // The hypothesis is a claim about the checkout → database connection.
    const pressure = nodeById.get("pressure");
    const checkout = nodeById.get("checkout");
    const postgres = nodeById.get("postgres");
    if (pressure && checkout && postgres) {
      specs.push({
        key: "pressure-beam",
        from: pressure.position,
        to: pathPoint([checkout.position[0], 0.02, checkout.position[2]], [postgres.position[0], 0.02, postgres.position[2]], 0.5),
        color: STATUS_COLORS.review,
        delay: 0.6,
        floatIndex: floatIndex.get(pressure.id),
      });
    }
    return specs;
  }, [nodeById, floatIndex]);

  return (
    <>
      <StudioEnvironment />
      <hemisphereLight args={["#dcebe6", "#0a0d0f", 0.45]} />
      <directionalLight position={[3.5, 6, 4.5]} intensity={1.5} color="#f4f8f6" />
      <directionalLight position={[-4.5, 2.5, -5]} intensity={1.1} color="#a8e2c5" />

      <group ref={rig}>
        <Plinth animate={animate} />

        {MODEL_LINKS.filter((link) => link.kind !== "citation").map((link) => {
          const from = nodeById.get(link.from);
          const to = nodeById.get(link.to);
          return from && to ? (
            <DependencyPath key={`${link.from}-${link.to}`} link={link} from={from} to={to} animate={animate} textures={textures} />
          ) : null;
        })}

        {threads.map((spec) => (
          <Thread key={spec.key} spec={spec} animate={animate} />
        ))}

        {nodes.map((node, index) => {
          const props: NodeVisualProps = {
            node,
            index,
            selected: node.id === selectedId,
            hovered: node.id === hoveredId,
            animate,
            textures,
            onSelect,
            onHover,
          };
          if (node.kind === "hypothesis") return <Hypothesis key={node.id} {...props} />;
          if (node.kind === "log" || node.kind === "runbook") return <EvidenceTile key={node.id} {...props} />;
          return <Tower key={node.id} {...props} />;
        })}
      </group>
    </>
  );
}

export default function IncidentModelCanvas(props: IncidentModelCanvasProps) {
  const { animate, running, onReady, onContextLost } = props;
  return (
    <Canvas
      className="model-canvas"
      dpr={[1, 2]}
      frameloop={animate && running ? "always" : "demand"}
      camera={{ position: [...MODEL_CAMERA.position], fov: MODEL_CAMERA.fov, near: 0.1, far: 60 }}
      gl={{ alpha: true, antialias: true, powerPreference: "high-performance" }}
      onCreated={({ gl, camera }) => {
        camera.lookAt(...MODEL_CAMERA.target);
        gl.domElement.setAttribute("aria-hidden", "true");
        gl.domElement.addEventListener(
          "webglcontextlost",
          (event) => {
            event.preventDefault();
            onContextLost();
          },
          { once: true },
        );
        onReady();
      }}
      style={{ position: "absolute", inset: 0 }}
    >
      <Scene {...props} />
    </Canvas>
  );
}
