"use client";

import { Canvas } from "@react-three/fiber";
import { PerspectiveCamera, Quaternion, Vector3 } from "three";
import { useEffect, useMemo, useRef, useState } from "react";

export type TopologyPosition = [number, number, number];

export interface TopologyNode {
  id: string;
  label: string;
  kind: string;
  status: string;
  position: TopologyPosition;
}

export interface TopologyEdge {
  source: string;
  target: string;
  active?: boolean;
}

export interface TopologyCanvasProps {
  nodes: TopologyNode[];
  edges: TopologyEdge[];
  selectedId?: string;
  onSelect: (id: string) => void;
}

interface ProjectedPoint {
  x: number;
  y: number;
}

const CAMERA_POSITION: TopologyPosition = [0, 0, 8];
const CAMERA_FOV = 38;
const UP = new Vector3(0, 1, 0);

function statusColor(status: string): string {
  switch (status.toLowerCase()) {
    case "verified":
    case "healthy":
    case "resolved":
    case "ok":
      return "#55d6b0";
    case "review":
    case "needs_review":
    case "warning":
    case "degraded":
      return "#f3b65e";
    case "affected":
    case "critical":
    case "error":
    case "down":
      return "#f27c79";
    case "active":
    case "investigating":
      return "#77b8f4";
    default:
      return "#9baab5";
  }
}

function nodeRadius(kind: string): number {
  switch (kind.toLowerCase()) {
    case "incident":
      return 0.23;
    case "evidence":
      return 0.14;
    case "runbook":
      return 0.16;
    default:
      return 0.19;
  }
}

function Edge({
  from,
  to,
  active,
}: {
  from: TopologyPosition;
  to: TopologyPosition;
  active?: boolean;
}) {
  const { midpoint, orientation, length } = useMemo(() => {
    const start = new Vector3(...from);
    const end = new Vector3(...to);
    const delta = end.clone().sub(start);
    const length = delta.length();
    const orientation = new Quaternion().setFromUnitVectors(
      UP,
      length > 0 ? delta.normalize() : UP,
    );

    return {
      midpoint: start.add(end).multiplyScalar(0.5),
      orientation,
      length,
    };
  }, [from, to]);

  if (length === 0) return null;

  return (
    <mesh position={midpoint} quaternion={orientation}>
      <cylinderGeometry args={[active ? 0.012 : 0.008, active ? 0.012 : 0.008, length, 5]} />
      <meshBasicMaterial
        color={active ? "#6eabc2" : "#526c7a"}
        transparent
        opacity={active ? 0.82 : 0.34}
        depthWrite={false}
      />
    </mesh>
  );
}

function Node({
  node,
  selected,
  onSelect,
}: {
  node: TopologyNode;
  selected: boolean;
  onSelect: (id: string) => void;
}) {
  const [hovered, setHovered] = useState(false);
  const color = statusColor(node.status);
  const radius = nodeRadius(node.kind);
  const kind = node.kind.toLowerCase();

  const handleClick = (event: { stopPropagation: () => void }) => {
    event.stopPropagation();
    onSelect(node.id);
  };

  return (
    <group position={node.position} scale={hovered ? 1.1 : 1}>
      <mesh
        onClick={handleClick}
        onPointerOver={(event) => {
          event.stopPropagation();
          setHovered(true);
        }}
        onPointerOut={() => setHovered(false)}
        onPointerDown={(event) => event.stopPropagation()}
      >
        {kind === "incident" ? (
          <icosahedronGeometry args={[radius, 1]} />
        ) : kind === "evidence" ? (
          <octahedronGeometry args={[radius, 0]} />
        ) : kind === "runbook" ? (
          <boxGeometry args={[radius * 1.65, radius * 1.65, radius * 1.65]} />
        ) : (
          <sphereGeometry args={[radius, 16, 12]} />
        )}
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={selected ? 0.35 : 0.12}
          roughness={0.38}
          metalness={0.12}
        />
      </mesh>

      <mesh scale={selected ? 1.7 : 1.42}>
        <sphereGeometry args={[radius, 16, 12]} />
        <meshBasicMaterial
          color={color}
          transparent
          opacity={selected ? 0.14 : 0.07}
          depthWrite={false}
        />
      </mesh>

      {selected && (
        <mesh rotation={[0, 0, 0]}>
          <torusGeometry args={[radius * 1.62, 0.012, 6, 28]} />
          <meshBasicMaterial color="#eaf5f7" transparent opacity={0.9} />
        </mesh>
      )}
    </group>
  );
}

export function TopologyCanvas({
  nodes,
  edges,
  selectedId,
  onSelect,
}: TopologyCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [projected, setProjected] = useState<Map<string, ProjectedPoint>>(
    () => new Map(),
  );

  const nodeById = useMemo(
    () => new Map(nodes.map((node) => [node.id, node])),
    [nodes],
  );

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const updateLabels = () => {
      const { width, height } = container.getBoundingClientRect();
      if (!width || !height) return;

      const camera = new PerspectiveCamera(CAMERA_FOV, width / height, 0.1, 100);
      camera.position.set(...CAMERA_POSITION);
      camera.lookAt(0, 0, 0);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();

      const next = new Map<string, ProjectedPoint>();
      for (const node of nodes) {
        const point = new Vector3(...node.position).project(camera);
        if (
          point.z < -1 ||
          point.z > 1 ||
          point.x < -1.15 ||
          point.x > 1.15 ||
          point.y < -1.15 ||
          point.y > 1.15
        ) {
          continue;
        }

        next.set(node.id, {
          x: (point.x * 0.5 + 0.5) * width,
          y: (1 - (point.y * 0.5 + 0.5)) * height,
        });
      }
      setProjected(next);
    };

    updateLabels();
    const resizeObserver = new ResizeObserver(updateLabels);
    resizeObserver.observe(container);
    return () => resizeObserver.disconnect();
  }, [nodes]);

  return (
    <div
      ref={containerRef}
      style={{
        position: "relative",
        width: "100%",
        height: "100%",
        minHeight: 288,
        overflow: "hidden",
      }}
    >
      <Canvas
        aria-hidden="true"
        dpr={[1, 1.5]}
        frameloop="demand"
        camera={{ position: CAMERA_POSITION, fov: CAMERA_FOV, near: 0.1, far: 100 }}
        gl={{ alpha: true, antialias: false, powerPreference: "low-power" }}
        fallback={
          <div
            style={{
              position: "absolute",
              inset: 0,
              display: "grid",
              placeItems: "center",
              color: "#9baab5",
              fontSize: 12,
            }}
          >
            3D view unavailable. Use the node controls to inspect the topology.
          </div>
        }
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}
      >
        <ambientLight intensity={1.15} />
        <directionalLight position={[4, 6, 7]} intensity={1.05} color="#eaf5ff" />

        <group>
          {edges.map((edge, index) => {
            const source = nodeById.get(edge.source);
            const target = nodeById.get(edge.target);
            if (!source || !target) return null;

            return (
              <Edge
                key={`${edge.source}-${edge.target}-${index}`}
                from={source.position}
                to={target.position}
                active={edge.active}
              />
            );
          })}

          {nodes.map((node) => (
            <Node
              key={node.id}
              node={node}
              selected={node.id === selectedId}
              onSelect={onSelect}
            />
          ))}
        </group>
      </Canvas>

      <div
        aria-label="Topology nodes"
        role="group"
        style={{ position: "absolute", inset: 0, pointerEvents: "none" }}
      >
        {nodes.map((node) => {
          const point = projected.get(node.id);
          if (!point) return null;
          const color = statusColor(node.status);
          const selected = node.id === selectedId;

          return (
            <button
              key={node.id}
              type="button"
              data-cursor="button"
              aria-pressed={selected}
              aria-label={`Select ${node.kind}: ${node.label} (${node.status})`}
              title={`${node.label} · ${node.status}`}
              onClick={() => onSelect(node.id)}
              style={{
                position: "absolute",
                left: point.x,
                top: point.y,
                transform: "translate(-50%, -155%)",
                maxWidth: 156,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
                minHeight: 28,
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                padding: "4px 7px",
                border: selected
                  ? `1px solid ${color}`
                  : "1px solid rgba(133, 157, 171, 0.3)",
                borderRadius: 4,
                background: "rgba(10, 16, 21, 0.9)",
                color: "#dce8ee",
                fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
                fontSize: 10,
                lineHeight: 1.2,
                letterSpacing: "0.01em",
                cursor: "pointer",
                pointerEvents: "auto",
                boxShadow: selected ? `0 0 18px ${color}26` : "none",
              }}
            >
              <span
                aria-hidden="true"
                style={{
                  width: 6,
                  height: 6,
                  flex: "0 0 6px",
                  borderRadius: 999,
                  background: color,
                  boxShadow: `0 0 7px ${color}80`,
                }}
              />
              {node.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
