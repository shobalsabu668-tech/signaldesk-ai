"use client";

import dynamic from "next/dynamic";
import { Component, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import type { TopologyEdge, TopologyNode } from "./topology-canvas";

const TopologyCanvas = dynamic(
  () => import("./topology-canvas").then((module) => module.TopologyCanvas),
  { ssr: false, loading: () => null },
);

type TopologySceneProps = {
  nodes: TopologyNode[];
  edges: TopologyEdge[];
  label: string;
};

type BoundaryState = { failed: boolean };

class WebGLErrorBoundary extends Component<
  { children: ReactNode },
  BoundaryState
> {
  state: BoundaryState = { failed: false };

  static getDerivedStateFromError(): BoundaryState {
    return { failed: true };
  }

  render() {
    if (this.state.failed) return null;
    return this.props.children;
  }
}

function statusColor(status: string) {
  switch (status.toLowerCase()) {
    case "verified":
    case "healthy":
    case "resolved":
      return "#6bc99c";
    case "affected":
    case "critical":
    case "error":
    case "down":
      return "#ee817a";
    case "review":
    case "needs_review":
    case "warning":
    case "degraded":
      return "#e5b56e";
    default:
      return "#8cb9d4";
  }
}

function StaticTopology({ nodes, edges }: Pick<TopologySceneProps, "nodes" | "edges">) {
  const points = useMemo(() => {
    const positions = new Map<string, { x: number; y: number }>();
    for (const node of nodes) {
      positions.set(node.id, {
        x: ((node.position[0] + 1.4) / 2.8) * 100,
        y: 100 - ((node.position[1] + 1.15) / 2.3) * 100,
      });
    }
    return positions;
  }, [nodes]);

  return (
    <svg
      aria-hidden="true"
      className="absolute inset-0 h-full w-full opacity-90"
      viewBox="0 0 100 100"
      preserveAspectRatio="xMidYMid meet"
    >
      <defs>
        <radialGradient id="topology-glow">
          <stop offset="0" stopColor="#a8e2c5" stopOpacity=".16" />
          <stop offset="1" stopColor="#a8e2c5" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="50" cy="50" r="49" fill="url(#topology-glow)" />
      {edges.map((edge) => {
        const from = points.get(edge.source);
        const to = points.get(edge.target);
        if (!from || !to) return null;
        return (
          <line
            key={`${edge.source}-${edge.target}`}
            x1={from.x}
            y1={from.y}
            x2={to.x}
            y2={to.y}
            stroke={edge.active ? "#87b8ae" : "#62757a"}
            strokeOpacity={edge.active ? ".74" : ".3"}
            strokeWidth={edge.active ? ".38" : ".25"}
          />
        );
      })}
      {nodes.map((node) => {
        const point = points.get(node.id);
        if (!point) return null;
        const color = statusColor(node.status);
        return (
          <g key={node.id}>
            <circle cx={point.x} cy={point.y} r="3.6" fill={color} opacity=".09" />
            <circle cx={point.x} cy={point.y} r="1.05" fill={color} />
          </g>
        );
      })}
    </svg>
  );
}

export default function TopologyScene({ nodes, edges, label }: TopologySceneProps) {
  const sceneRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [selectedId, setSelectedId] = useState<string | undefined>(nodes[0]?.id);
  const selectedNode = nodes.find((node) => node.id === selectedId);
  const handleSelect = useCallback((id: string) => setSelectedId(id), []);

  useEffect(() => {
    const element = sceneRef.current;
    if (!element) return;
    if (!("IntersectionObserver" in window)) {
      const timer = setTimeout(() => setVisible(true), 0);
      return () => window.clearTimeout(timer);
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "120px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={sceneRef}
      className="absolute inset-0"
      role="group"
      aria-label={label}
    >
      <StaticTopology nodes={nodes} edges={edges} />
      {visible && (
        <WebGLErrorBoundary>
          <TopologyCanvas
            nodes={nodes}
            edges={edges}
            selectedId={selectedId}
            onSelect={handleSelect}
          />
        </WebGLErrorBoundary>
      )}
      <span className="sr-only" aria-live="polite">
        {selectedNode ? `Selected ${selectedNode.kind}: ${selectedNode.label}, ${selectedNode.status}.` : ""}
      </span>
      <ul className="sr-only" aria-label="Service and evidence relationships">
        {edges.map((edge) => {
          const from = nodes.find((node) => node.id === edge.source);
          const to = nodes.find((node) => node.id === edge.target);
          return from && to ? <li key={`${edge.source}-${edge.target}`}>{from.label} connects to {to.label}{edge.active ? ", on the affected path" : ""}.</li> : null;
        })}
      </ul>
    </div>
  );
}
