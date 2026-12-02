import { PerspectiveCamera, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { MODEL_CAMERA, MODEL_LINKS, MODEL_NODES, PLINTH_RADIUS, projectToStage, type ModelNode } from "./model-data";

function threeProjection(point: readonly [number, number, number], aspect: number) {
  const camera = new PerspectiveCamera(MODEL_CAMERA.fov, aspect, 0.1, 60);
  camera.position.set(...MODEL_CAMERA.position);
  camera.lookAt(...MODEL_CAMERA.target);
  camera.updateMatrixWorld();
  const projected = new Vector3(...point).project(camera);
  return { x: (projected.x + 1) / 2, y: (1 - projected.y) / 2 };
}

/** Rough on-screen box of a label, mirroring the CSS in globals.css. */
function labelBox(node: ModelNode, stage: number, compact: boolean) {
  const anchor = projectToStage(node.labelAnchor, 1);
  const x = anchor.x * stage;
  const y = anchor.y * stage;
  const floating = node.kind === "log" || node.kind === "runbook" || node.kind === "hypothesis";
  // Compact stages show one line (the ID or name); wide ones add the note.
  const lines = compact || !floating ? [node.label] : [node.note ?? "", node.label];
  const charWidth = compact ? 6 : 7;
  const width = Math.max(...lines.map((line) => line.length)) * charWidth + 32;
  const height = compact ? 22 : lines.length > 1 ? 40 : 26;
  const gap = 8;
  switch (node.labelSide) {
    case "below":
      return { left: x - width / 2, top: y + gap, width, height };
    case "above":
      return { left: x - width / 2, top: y - gap - height, width, height };
    case "left":
      return { left: x - gap - width, top: y - height / 2, width, height };
    case "right":
      return { left: x + gap, top: y - height / 2, width, height };
  }
}

type Box = ReturnType<typeof labelBox>;

function overlaps(a: Box, b: Box) {
  return a.left < b.left + b.width && b.left < a.left + a.width && a.top < b.top + b.height && b.top < a.top + a.height;
}

describe("incident model layout", () => {
  it("projects exactly like the Three.js camera used by the scene", () => {
    const points: [number, number, number][] = [
      [0, 0, 0],
      [PLINTH_RADIUS, 0, 0],
      [-1.6, 0.46, -0.5],
      [1.78, 1.5, -0.85],
    ];
    for (const aspect of [1, 1.6]) {
      for (const point of points) {
        const ours = projectToStage(point, aspect);
        const theirs = threeProjection(point, aspect);
        expect(ours.x).toBeCloseTo(theirs.x, 6);
        expect(ours.y).toBeCloseTo(theirs.y, 6);
      }
    }
  });

  it("keeps the whole plinth and every label anchor inside the square stage", () => {
    for (let step = 0; step < 32; step++) {
      const angle = (step / 32) * Math.PI * 2;
      const rim = projectToStage([Math.cos(angle) * PLINTH_RADIUS, 0, Math.sin(angle) * PLINTH_RADIUS], 1);
      expect(rim.x).toBeGreaterThan(0.02);
      expect(rim.x).toBeLessThan(0.98);
      expect(rim.y).toBeGreaterThan(0.02);
      expect(rim.y).toBeLessThan(0.98);
    }
    for (const node of MODEL_NODES) {
      const anchor = projectToStage(node.labelAnchor, 1);
      expect(anchor.x, node.id).toBeGreaterThan(0.05);
      expect(anchor.x, node.id).toBeLessThan(0.95);
      expect(anchor.y, node.id).toBeGreaterThan(0.05);
      expect(anchor.y, node.id).toBeLessThan(0.95);
    }
  });

  it.each([
    { stage: 620, compact: false },
    { stage: 520, compact: false },
    { stage: 340, compact: true },
  ])("labels do not overlap each other on a $stage px stage", ({ stage, compact }) => {
    const boxes = MODEL_NODES.map((node) => ({ id: node.id, box: labelBox(node, stage, compact) }));
    for (const { id, box } of boxes) {
      expect(box.left, `${id} left edge`).toBeGreaterThanOrEqual(0);
      expect(box.left + box.width, `${id} right edge`).toBeLessThanOrEqual(stage);
    }
    for (let a = 0; a < boxes.length; a++) {
      for (let b = a + 1; b < boxes.length; b++) {
        expect(overlaps(boxes[a].box, boxes[b].box), `${boxes[a].id} overlaps ${boxes[b].id}`).toBe(false);
      }
    }
  });

  it("only links nodes that exist", () => {
    const ids = new Set(MODEL_NODES.map((node) => node.id));
    for (const link of MODEL_LINKS) {
      expect(ids.has(link.from), link.from).toBe(true);
      expect(ids.has(link.to), link.to).toBe(true);
    }
  });
});
