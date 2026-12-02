/**
 * The illustrative demo trace shown in the landing-page hero, and the camera
 * that frames it. Kept free of Three.js so the server-rendered fallback and the
 * label layout can use the same numbers as the WebGL scene.
 *
 * Model space: x to the right, y up (the plinth's top surface is y = 0), z
 * toward the viewer.
 */

export type Vec3 = readonly [number, number, number];

export type ModelNodeKind = "gateway" | "service" | "database" | "hypothesis" | "log" | "runbook";
export type ModelStatus = "healthy" | "affected" | "review" | "verified";
export type LabelSide = "above" | "below" | "left" | "right";

export interface ModelNode {
  id: string;
  /** Primary label, e.g. a service name or an evidence ID. */
  label: string;
  /** Optional second line, hidden when the stage is narrow. */
  note?: string;
  kind: ModelNodeKind;
  /** Human-readable kind, used in the readout and for screen readers. */
  kindLabel: string;
  status: ModelStatus;
  /** Towers: centre of the base on the plinth. Floating items: their centre. */
  position: Vec3;
  /** Tower height. Unused for floating items. */
  height: number;
  /** Point the label attaches to, and which side of that point it sits on. */
  labelAnchor: Vec3;
  labelSide: LabelSide;
  /** One or two sentences for the readout when the node is selected. */
  detail: string;
}

export type ModelLinkKind = "dependency" | "affected" | "citation";

export interface ModelLink {
  from: string;
  to: string;
  kind: ModelLinkKind;
}

export const PLINTH_RADIUS = 2.35;
/** How high dependency paths arc above the plinth at their midpoint. */
export const PATH_LIFT = 0.2;
export const TOWER_RADIUS = 0.27;

export const MODEL_CAMERA = {
  position: [0, 4.15, 7.15] as Vec3,
  target: [0, 0.5, 0] as Vec3,
  fov: 36,
};

export const STATUS_COLORS: Record<ModelStatus, string> = {
  healthy: "#a8e2c5",
  verified: "#a8e2c5",
  affected: "#ee817a",
  review: "#e5b56e",
};

export const STATUS_LABELS: Record<ModelStatus, string> = {
  healthy: "Healthy",
  verified: "Verified",
  affected: "Affected",
  review: "Needs review",
};

// Layout, tuned with the stage-layout test so labels stay apart and on stage.
const edge: Vec3 = [-1.62, 0, -0.62];
const identity: Vec3 = [-0.98, 0, 1.08];
const checkout: Vec3 = [-0.38, 0, -0.3];
const postgres: Vec3 = [0.98, 0, 0.92];
const runbook: Vec3 = [-1.58, 1.16, -0.74];
const log: Vec3 = [1.66, 1.08, -0.52];

/** Where the hypothesis hovers: above the checkout → database connection. */
const pressureBase = midpoint(checkout, postgres);
const pressure: Vec3 = [pressureBase[0], 1.92, pressureBase[2]];

/** Label point just in front of a tower's base, on the plinth. */
function frontOf(base: Vec3, distance = TOWER_RADIUS + 0.1): Vec3 {
  return [base[0], 0, base[2] + distance];
}

export const MODEL_NODES: readonly ModelNode[] = [
  {
    id: "edge",
    label: "edge-gateway",
    kind: "gateway",
    kindLabel: "Gateway",
    status: "healthy",
    position: edge,
    height: 0.46,
    labelAnchor: [edge[0], 0.46 + 0.06, edge[2]],
    labelSide: "above",
    detail: "Healthy in this trace. No evidence points to it.",
  },
  {
    id: "identity",
    label: "identity-api",
    kind: "service",
    kindLabel: "Service",
    status: "healthy",
    position: identity,
    height: 0.38,
    labelAnchor: frontOf(identity),
    labelSide: "below",
    detail: "Healthy in this trace. It shares the gateway path, but no evidence implicates it.",
  },
  {
    id: "checkout",
    label: "checkout-api",
    kind: "service",
    kindLabel: "Affected service",
    status: "affected",
    position: checkout,
    height: 0.66,
    labelAnchor: [checkout[0] + 0.16, 0, checkout[2] + TOWER_RADIUS + 0.1],
    labelSide: "below",
    detail: "Affected. The sample log shows its connection pool at the configured limit of 25.",
  },
  {
    id: "postgres",
    label: "postgres-primary",
    kind: "database",
    kindLabel: "Database",
    status: "affected",
    position: postgres,
    height: 0.5,
    labelAnchor: frontOf(postgres, TOWER_RADIUS + 0.14),
    labelSide: "below",
    detail: "On the affected path, behind checkout-api's saturated pool.",
  },
  {
    id: "pressure",
    label: "connection pressure",
    note: "Hypothesis",
    kind: "hypothesis",
    kindLabel: "Hypothesis",
    status: "review",
    position: pressure,
    height: 0,
    labelAnchor: [pressure[0], pressure[1] + 0.34, pressure[2]],
    labelSide: "above",
    detail: "Needs review. LOG-004 supports it, but the cause is not established yet.",
  },
  {
    id: "log",
    label: "LOG-004",
    note: "pool wait exceeded 30s",
    kind: "log",
    kindLabel: "Log excerpt",
    status: "verified",
    position: log,
    height: 0,
    labelAnchor: [log[0], log[1] + 0.3, log[2]],
    labelSide: "above",
    detail: "Verified log excerpt: pool wait exceeded 30s. Cited by the connection-pressure hypothesis.",
  },
  {
    id: "runbook",
    label: "RUNBOOK-02",
    note: "pool saturation checks",
    kind: "runbook",
    kindLabel: "Runbook",
    status: "verified",
    position: runbook,
    height: 0,
    labelAnchor: [runbook[0], runbook[1] + 0.3, runbook[2]],
    labelSide: "above",
    detail: "Matched runbook: pool saturation checks. Linked to checkout-api.",
  },
];

export const MODEL_LINKS: readonly ModelLink[] = [
  { from: "edge", to: "identity", kind: "dependency" },
  { from: "edge", to: "checkout", kind: "dependency" },
  { from: "identity", to: "checkout", kind: "dependency" },
  { from: "checkout", to: "postgres", kind: "affected" },
  { from: "log", to: "pressure", kind: "citation" },
  { from: "runbook", to: "checkout", kind: "citation" },
];

export const DEFAULT_SELECTED_ID = "pressure";

export function isTower(kind: ModelNodeKind): boolean {
  return kind === "gateway" || kind === "service" || kind === "database";
}

export function midpoint(a: Vec3, b: Vec3): Vec3 {
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
}

/** Point on a dependency path: a quadratic arc from a to b that lifts by PATH_LIFT. */
export function pathPoint(a: Vec3, b: Vec3, t: number, lift = PATH_LIFT): Vec3 {
  const control = midpoint(a, b);
  const c: Vec3 = [control[0], control[1] + lift * 2, control[2]];
  const u = 1 - t;
  return [
    u * u * a[0] + 2 * u * t * c[0] + t * t * b[0],
    u * u * a[1] + 2 * u * t * c[1] + t * t * b[1],
    u * u * a[2] + 2 * u * t * c[2] + t * t * b[2],
  ];
}

/** Where a citation thread or beam attaches to a node. */
export function attachPoint(node: ModelNode): Vec3 {
  if (isTower(node.kind)) return [node.position[0], node.height + 0.02, node.position[2]];
  if (node.kind === "log" || node.kind === "runbook") {
    return [node.position[0], node.position[1] - 0.22, node.position[2]];
  }
  return node.position;
}

/**
 * Projects a model-space point with MODEL_CAMERA, matching Three.js's
 * PerspectiveCamera + lookAt. Returns coordinates from 0 to 1 across the
 * stage (0,0 is the top-left corner).
 */
export function projectToStage(point: Vec3, aspect: number): { x: number; y: number } {
  const [cx, cy, cz] = MODEL_CAMERA.position;
  const [tx, ty, tz] = MODEL_CAMERA.target;
  const forward = normalize([tx - cx, ty - cy, tz - cz]);
  const right = normalize(cross(forward, [0, 1, 0]));
  const up = cross(right, forward);
  const relative: Vec3 = [point[0] - cx, point[1] - cy, point[2] - cz];
  const depth = dot(relative, forward);
  const halfHeight = Math.tan(((MODEL_CAMERA.fov / 2) * Math.PI) / 180);
  const ndcX = dot(relative, right) / (depth * halfHeight * aspect);
  const ndcY = dot(relative, up) / (depth * halfHeight);
  return { x: (ndcX + 1) / 2, y: (1 - ndcY) / 2 };
}

function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function normalize(v: Vec3): Vec3 {
  const length = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / length, v[1] / length, v[2] / length];
}
