"use client";

import dynamic from "next/dynamic";
import {
  Component,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import type { StagePointer } from "./incident-model-canvas";
import {
  DEFAULT_SELECTED_ID,
  MODEL_LINKS,
  MODEL_NODES,
  PLINTH_RADIUS,
  STATUS_COLORS,
  STATUS_LABELS,
  TOWER_RADIUS,
  attachPoint,
  isTower,
  pathPoint,
  projectToStage,
  type ModelNode,
  type Vec3,
} from "./model-data";

// Three.js is fetched only when the stage scrolls into view.
const IncidentModelCanvas = dynamic(() => import("./incident-model-canvas"), { ssr: false, loading: () => null });

type Phase = "static" | "loading" | "live" | "failed";

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

function subscribeReducedMotion(onChange: () => void) {
  const query = window.matchMedia(REDUCED_MOTION);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function usePrefersReducedMotion() {
  return useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia(REDUCED_MOTION).matches,
    () => false,
  );
}

/** Probes for WebGL once, then releases the probe context. */
function supportsWebGL() {
  try {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("webgl2") ?? canvas.getContext("webgl");
    if (!context) return false;
    context.getExtension("WEBGL_lose_context")?.loseContext();
    return true;
  } catch {
    return false;
  }
}

/** If WebGL fails, the static drawing and the labels stay. */
class SceneBoundary extends Component<{ children: ReactNode; onError: () => void }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    this.props.onError();
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** Stage coordinates (0–100) of a model-space point, at rest. */
function toStage(point: Vec3) {
  const { x, y } = projectToStage(point, 1);
  return { x: x * 100, y: y * 100 };
}

function polyline(points: Vec3[]) {
  return points
    .map((point) => {
      const { x, y } = toStage(point);
      return `${x.toFixed(2)},${y.toFixed(2)}`;
    })
    .join(" ");
}

/**
 * The same model drawn flat with SVG, from the same camera. It is the
 * server-rendered first paint, the no-WebGL fallback, and what is left if the
 * GPU context is lost.
 */
function StaticModel() {
  const drawing = useMemo(() => {
    const ring = (radius: number, y: number, from = 0, to = Math.PI * 2, steps = 96): Vec3[] =>
      Array.from({ length: steps + 1 }, (_, step) => {
        const angle = from + ((to - from) * step) / steps;
        return [Math.cos(angle) * radius, y, Math.sin(angle) * radius] as Vec3;
      });
    const top = ring(PLINTH_RADIUS, 0);
    // The front half of the plinth's side, between its top and bottom edges.
    const side = [...ring(PLINTH_RADIUS, 0, 0, Math.PI, 48), ...ring(PLINTH_RADIUS + 0.07, -0.26, Math.PI, 0, 48)];
    const nodeById = new Map(MODEL_NODES.map((node) => [node.id, node]));
    const paths = MODEL_LINKS.filter((link) => link.kind !== "citation").flatMap((link) => {
      const from = nodeById.get(link.from);
      const to = nodeById.get(link.to);
      if (!from || !to) return [];
      const start: Vec3 = [from.position[0], 0.02, from.position[2]];
      const end: Vec3 = [to.position[0], 0.02, to.position[2]];
      return [{ key: `${link.from}-${link.to}`, affected: link.kind === "affected", points: polyline(Array.from({ length: 25 }, (_, step) => pathPoint(start, end, step / 24))) }];
    });
    const threads = MODEL_LINKS.filter((link) => link.kind === "citation").flatMap((link) => {
      const from = nodeById.get(link.from);
      const to = nodeById.get(link.to);
      return from && to ? [{ key: `${link.from}-${link.to}`, points: polyline([attachPoint(from), attachPoint(to)]) }] : [];
    });
    // The hypothesis beam, down to the middle of the connection it is about.
    const pressure = nodeById.get("pressure");
    const checkout = nodeById.get("checkout");
    const postgres = nodeById.get("postgres");
    const beam =
      pressure && checkout && postgres
        ? polyline([pressure.position, pathPoint([checkout.position[0], 0.02, checkout.position[2]], [postgres.position[0], 0.02, postgres.position[2]], 0.5)])
        : "";
    return { top: polyline(top), side: polyline(side), paths, threads, beam };
  }, []);

  return (
    <svg className="model-static" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      <defs>
        <radialGradient id="model-static-top" cx="50%" cy="45%" r="60%">
          <stop offset="0" stopColor="#15201f" />
          <stop offset="1" stopColor="#0c1113" />
        </radialGradient>
      </defs>
      <polygon points={drawing.side} fill="#141b1f" />
      <polygon points={drawing.top} fill="url(#model-static-top)" stroke="#a8e2c5" strokeOpacity=".4" strokeWidth=".25" />
      {drawing.paths.map((path) => (
        <polyline key={path.key} points={path.points} fill="none" stroke={path.affected ? STATUS_COLORS.affected : "#4d6672"} strokeWidth={path.affected ? ".55" : ".3"} strokeLinecap="round" />
      ))}
      {drawing.threads.map((thread) => (
        <polyline key={thread.key} points={thread.points} fill="none" stroke={STATUS_COLORS.verified} strokeOpacity=".6" strokeWidth=".2" strokeDasharray=".9 .7" />
      ))}
      {drawing.beam && <polyline points={drawing.beam} fill="none" stroke={STATUS_COLORS.review} strokeOpacity=".7" strokeWidth=".2" strokeDasharray=".9 .7" />}
      {MODEL_NODES.map((node) => (
        <StaticNode key={node.id} node={node} />
      ))}
    </svg>
  );
}

function StaticNode({ node }: { node: ModelNode }) {
  const color = STATUS_COLORS[node.status];
  if (isTower(node.kind)) {
    const base = toStage([node.position[0], 0, node.position[2]]);
    const top = toStage([node.position[0], node.height, node.position[2]]);
    const edge = toStage([node.position[0] + TOWER_RADIUS, node.height, node.position[2]]);
    const width = Math.abs(edge.x - top.x);
    return (
      <g>
        <ellipse cx={base.x} cy={base.y} rx={width} ry={width * 0.42} fill="#182025" />
        <rect x={top.x - width} y={top.y} width={width * 2} height={Math.max(0, base.y - top.y)} fill="#182025" />
        <ellipse cx={top.x} cy={top.y} rx={width} ry={width * 0.42} fill={color} opacity=".9" />
      </g>
    );
  }
  const centre = toStage(node.position);
  if (node.kind === "hypothesis") {
    return (
      <g>
        <circle cx={centre.x} cy={centre.y} r="6" fill={color} opacity=".1" />
        <ellipse cx={centre.x} cy={centre.y} rx="4.2" ry="1.6" fill="none" stroke={color} strokeWidth=".35" />
        <circle cx={centre.x} cy={centre.y} r="1.4" fill={color} />
      </g>
    );
  }
  return <rect x={centre.x - 5.4} y={centre.y - 3} width="10.8" height="6" rx=".6" fill="#111a1d" stroke={color} strokeOpacity=".6" strokeWidth=".25" />;
}

export default function IncidentModel() {
  const stageRef = useRef<HTMLDivElement>(null);
  const labelAnchors = useRef(new Map<string, HTMLElement>());
  const pointer = useRef<StagePointer>({ x: 0, y: 0, inside: false });
  const [phase, setPhase] = useState<Phase>("static");
  const [running, setRunning] = useState(false);
  const [selectedId, setSelectedId] = useState(DEFAULT_SELECTED_ID);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const reducedMotion = usePrefersReducedMotion();
  const selected = MODEL_NODES.find((node) => node.id === selectedId) ?? MODEL_NODES[0];

  const restingLabels = useMemo(
    () => new Map(MODEL_NODES.map((node) => [node.id, toStage(node.labelAnchor)])),
    [],
  );

  // Load the scene when the stage is near the viewport; pause it when it leaves.
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || !("IntersectionObserver" in window)) return;
    let webgl: boolean | undefined;
    const observer = new IntersectionObserver(
      ([entry]) => {
        setRunning(entry.isIntersecting);
        if (!entry.isIntersecting) return;
        // Without WebGL, keep the static drawing and never download Three.js.
        webgl ??= supportsWebGL();
        setPhase((current) => (current === "static" ? (webgl ? "loading" : "failed") : current));
      },
      { rootMargin: "160px" },
    );
    observer.observe(stage);
    return () => observer.disconnect();
  }, []);

  const handleReady = useCallback(() => setPhase("live"), []);

  // Put the labels back on the static drawing when WebGL is unavailable or lost.
  const handleFailure = useCallback(() => {
    for (const [id, element] of labelAnchors.current) {
      const resting = restingLabels.get(id);
      if (!resting) continue;
      delete element.dataset.live;
      element.style.removeProperty("transform");
      element.style.left = `${resting.x}%`;
      element.style.top = `${resting.y}%`;
    }
    setHoveredId(null);
    setPhase("failed");
  }, [restingLabels]);

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "touch") return;
    const bounds = event.currentTarget.getBoundingClientRect();
    pointer.current.x = ((event.clientX - bounds.left) / bounds.width) * 2 - 1;
    pointer.current.y = ((event.clientY - bounds.top) / bounds.height) * 2 - 1;
    pointer.current.inside = true;
  };

  const handlePointerLeave = () => {
    pointer.current.inside = false;
  };

  const showCanvas = phase === "loading" || phase === "live";

  return (
    <>
      <div
        ref={stageRef}
        className="model-stage"
        data-phase={phase}
        data-hovering={hoveredId ? "true" : undefined}
        data-cursor="view"
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
      >
        <StaticModel />
        {showCanvas && (
          <SceneBoundary onError={handleFailure}>
            <IncidentModelCanvas
              nodes={MODEL_NODES}
              selectedId={selectedId}
              hoveredId={hoveredId}
              onSelect={setSelectedId}
              onHover={setHoveredId}
              labelAnchors={labelAnchors}
              pointer={pointer}
              animate={!reducedMotion}
              running={running}
              onReady={handleReady}
              onContextLost={handleFailure}
            />
          </SceneBoundary>
        )}

        <div className="model-labels" role="group" aria-label="Parts of the demo trace">
          {MODEL_NODES.map((node) => {
            const resting = restingLabels.get(node.id)!;
            const isSelected = node.id === selectedId;
            // Evidence: the ID above its excerpt. Hypothesis: its kind above its name.
            const [eyebrow, main] =
              node.kind === "hypothesis" ? [node.note, node.label] : node.note ? [node.label, node.note] : [undefined, node.label];
            return (
              <div
                key={node.id}
                ref={(element) => {
                  if (!element) return;
                  labelAnchors.current.set(node.id, element);
                  return () => {
                    labelAnchors.current.delete(node.id);
                  };
                }}
                className="model-label-anchor"
                style={{ left: `${resting.x}%`, top: `${resting.y}%` }}
              >
                <button
                  type="button"
                  className="model-label"
                  data-side={node.labelSide}
                  data-kind={node.kind}
                  data-cursor="button"
                  data-selected={isSelected ? "true" : undefined}
                  data-hovered={node.id === hoveredId ? "true" : undefined}
                  style={{ ["--status" as string]: STATUS_COLORS[node.status] }}
                  aria-pressed={isSelected}
                  aria-label={`${node.kindLabel}: ${node.label}${node.note && node.kind !== "hypothesis" ? `, ${node.note}` : ""} (${STATUS_LABELS[node.status]})`}
                  onClick={() => setSelectedId(node.id)}
                  onPointerEnter={() => setHoveredId(node.id)}
                  onPointerLeave={() => setHoveredId(null)}
                  onFocus={() => setHoveredId(node.id)}
                  onBlur={() => setHoveredId(null)}
                >
                  <span className="model-label-dot" aria-hidden="true" />
                  <span className="model-label-text">
                    {eyebrow && <span className="model-label-eyebrow">{eyebrow}</span>}
                    <span className="model-label-main">{main}</span>
                  </span>
                </button>
              </div>
            );
          })}
        </div>
      </div>

      <div className="model-readout" aria-live="polite" style={{ ["--status" as string]: STATUS_COLORS[selected.status] }}>
        <span className="model-readout-meta">
          <i aria-hidden="true" />
          {selected.kindLabel} · {STATUS_LABELS[selected.status]}
        </span>
        <span className="model-readout-body">
          <strong>{selected.label}</strong> {selected.detail}
        </span>
      </div>

      <ul className="sr-only" aria-label="Relationships in the demo trace">
        {MODEL_LINKS.map((link) => {
          const from = MODEL_NODES.find((node) => node.id === link.from);
          const to = MODEL_NODES.find((node) => node.id === link.to);
          if (!from || !to) return null;
          return (
            <li key={`${link.from}-${link.to}`}>
              {link.kind === "citation"
                ? `${from.label} is cited as evidence for ${to.label}.`
                : `${from.label} connects to ${to.label}${link.kind === "affected" ? ", on the affected path" : ""}.`}
            </li>
          );
        })}
        <li>The connection pressure hypothesis concerns the link between checkout-api and postgres-primary.</li>
      </ul>
    </>
  );
}
