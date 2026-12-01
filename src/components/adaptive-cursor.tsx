"use client";

import { useEffect, useRef } from "react";
import { adaptiveCursorConfig } from "@/lib/cursor/config";
import { resolveCursorDescriptor, shouldEnableAdaptiveCursor } from "@/lib/cursor/interaction";
import type { ThreeCursorEngine } from "@/lib/cursor/three-cursor-engine";

const activeClass = "has-adaptive-cursor";

export default function AdaptiveCursor() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const labelRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const labelElement = labelRef.current;
    if (!canvas || !labelElement || !adaptiveCursorConfig.enabled) return;

    const finePointer = window.matchMedia("(any-pointer: fine) and (any-hover: hover)");
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let engine: ThreeCursorEngine | null = null;
    let enginePromise: Promise<ThreeCursorEngine | null> | null = null;
    let failed = false;
    let unmounted = false;
    let engineGeneration = 0;
    let keyboardMode = false;
    let selectingText = false;
    let moveSequence = 0;
    let idleTimer = 0;
    let lastX = 0;
    let lastY = 0;
    let lastMoveTime = 0;
    let lastSpeed = 0;
    let magneticTarget: HTMLElement | null = null;

    const canEnhance = () =>
      shouldEnableAdaptiveCursor({
        enabled: adaptiveCursorConfig.enabled,
        hasFineHoverPointer: finePointer.matches,
        prefersReducedMotion: reducedMotion.matches,
      }) &&
      !failed;

    const clearMagnet = () => {
      if (!magneticTarget) return;
      magneticTarget.classList.remove("is-cursor-magnetized");
      magneticTarget.style.removeProperty("--cursor-magnet-x");
      magneticTarget.style.removeProperty("--cursor-magnet-y");
      magneticTarget = null;
    };

    const applyMagnet = (
      target: HTMLElement | null,
      x: number,
      y: number,
    ) => {
      if (!adaptiveCursorConfig.effects.magneticTargets || !target) {
        clearMagnet();
        return;
      }
      if (magneticTarget !== target) {
        clearMagnet();
        magneticTarget = target;
        magneticTarget.classList.add("is-cursor-magnetized");
      }

      const bounds = target.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return;
      const horizontal = Math.max(-1, Math.min(1, (x - (bounds.left + bounds.width / 2)) / (bounds.width / 2)));
      const vertical = Math.max(-1, Math.min(1, (y - (bounds.top + bounds.height / 2)) / (bounds.height / 2)));
      magneticTarget.style.setProperty(
        "--cursor-magnet-x",
        `${(horizontal * adaptiveCursorConfig.maxMagnetOffset).toFixed(1)}px`,
      );
      magneticTarget.style.setProperty(
        "--cursor-magnet-y",
        `${(vertical * adaptiveCursorConfig.maxMagnetOffset).toFixed(1)}px`,
      );
    };

    const setLabel = (value: string, x: number, y: number) => {
      labelElement.textContent = value;
      labelElement.dataset.visible = value ? "true" : "false";
      const labelX = Math.max(8, Math.min(x + 16, window.innerWidth - 88));
      const labelY = Math.max(8, Math.min(y - 42, window.innerHeight - 32));
      labelElement.style.transform = `translate3d(${Math.round(labelX)}px, ${Math.round(labelY)}px, 0)`;
    };

    const hideCursor = () => {
      moveSequence += 1;
      if (idleTimer) window.clearTimeout(idleTimer);
      idleTimer = 0;
      document.body.classList.remove(activeClass);
      setLabel("", lastX, lastY);
      clearMagnet();
      engine?.hide();
    };

    const disposeEngine = () => {
      engineGeneration += 1;
      engine?.dispose();
      engine = null;
      enginePromise = null;
    };

    const getEngine = () => {
      if (engine) return Promise.resolve(engine);
      if (enginePromise) return enginePromise;

      const generation = engineGeneration;
      enginePromise = import("@/lib/cursor/three-cursor-engine")
        .then(({ createThreeCursorEngine }) => createThreeCursorEngine(canvas))
        .then((createdEngine) => {
          if (unmounted || generation !== engineGeneration || !canEnhance()) {
            createdEngine.dispose();
            return null;
          }
          engine = createdEngine;
          return createdEngine;
        })
        .catch(() => {
          if (generation === engineGeneration && canEnhance()) failed = true;
          return null;
        });
      return enginePromise;
    };

    const restoreAfterSelection = () => {
      if (document.getSelection()?.isCollapsed === false) {
        selectingText = true;
        hideCursor();
        return;
      }
      selectingText = false;
      const target = document.elementFromPoint(lastX, lastY);
      if (target) void updatePointer(lastX, lastY, target);
    };

    async function updatePointer(x: number, y: number, target: EventTarget | null) {
      const sequence = ++moveSequence;

      if (!canEnhance() || keyboardMode || selectingText) {
        hideCursor();
        return;
      }

      const descriptor = resolveCursorDescriptor(target);
      if (descriptor.mode === "native") {
        hideCursor();
        return;
      }

      const speed = lastSpeed;

      const createdEngine = await getEngine();
      if (!createdEngine || unmounted || sequence !== moveSequence || !canEnhance()) return;

      createdEngine.move({ x, y, mode: descriptor.mode, speed });
      setLabel(descriptor.label, x, y);
      applyMagnet(descriptor.magneticElement, x, y);
      document.body.classList.add(activeClass);
      if (idleTimer) window.clearTimeout(idleTimer);
      idleTimer = window.setTimeout(hideCursor, adaptiveCursorConfig.idleTimeoutMs);
    }

    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType !== "mouse" && event.pointerType !== "pen") {
        hideCursor();
        return;
      }
      keyboardMode = false;
      if (document.getSelection()?.isCollapsed === false) {
        selectingText = true;
        hideCursor();
        return;
      }
      selectingText = false;
      const x = event.clientX;
      const y = event.clientY;
      const now = performance.now();
      const delta = now - lastMoveTime;
      const speed = lastMoveTime > 0 && delta > 0
        ? (Math.hypot(x - lastX, y - lastY) / delta) * 1000
        : 0;
      lastSpeed = Math.min(speed, 2400);
      lastX = x;
      lastY = y;
      lastMoveTime = now;
      void updatePointer(x, y, event.target);
    };

    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType !== "mouse" && event.pointerType !== "pen") return;
      const descriptor = resolveCursorDescriptor(event.target);
      if (descriptor.mode === "default") {
        selectingText = true;
        hideCursor();
        return;
      }
      engine?.click();
    };

    const onPointerUp = (event: PointerEvent) => {
      if (!selectingText || (event.pointerType !== "mouse" && event.pointerType !== "pen")) return;
      window.setTimeout(restoreAfterSelection, 0);
    };

    const onPointerOut = (event: PointerEvent) => {
      if (event.relatedTarget === null) hideCursor();
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Tab") {
        keyboardMode = true;
        hideCursor();
      }
    };

    const onSelectionChange = () => {
      if (document.getSelection()?.isCollapsed === false) {
        selectingText = true;
        hideCursor();
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) hideCursor();
    };

    const onResize = () => engine?.resize();

    const onPreferenceChange = () => {
      hideCursor();
      if (!canEnhance()) disposeEngine();
    };

    const onContextLost = (event: Event) => {
      event.preventDefault();
      failed = true;
      hideCursor();
      disposeEngine();
    };

    canvas.addEventListener("webglcontextlost", onContextLost);
    document.addEventListener("pointermove", onPointerMove, { capture: true, passive: true });
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("pointerup", onPointerUp, true);
    document.addEventListener("pointerout", onPointerOut, true);
    document.addEventListener("keydown", onKeyDown, true);
    document.addEventListener("selectionchange", onSelectionChange);
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("blur", hideCursor);
    window.addEventListener("resize", onResize, { passive: true });
    finePointer.addEventListener("change", onPreferenceChange);
    reducedMotion.addEventListener("change", onPreferenceChange);

    return () => {
      unmounted = true;
      hideCursor();
      disposeEngine();
      canvas.removeEventListener("webglcontextlost", onContextLost);
      document.removeEventListener("pointermove", onPointerMove, true);
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("pointerup", onPointerUp, true);
      document.removeEventListener("pointerout", onPointerOut, true);
      document.removeEventListener("keydown", onKeyDown, true);
      document.removeEventListener("selectionchange", onSelectionChange);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("blur", hideCursor);
      window.removeEventListener("resize", onResize);
      finePointer.removeEventListener("change", onPreferenceChange);
      reducedMotion.removeEventListener("change", onPreferenceChange);
    };
  }, []);

  return (
    <div className="adaptive-cursor-overlay" aria-hidden="true">
      <canvas ref={canvasRef} className="adaptive-cursor-canvas" />
      <span ref={labelRef} className="adaptive-cursor-label" data-visible="false" />
    </div>
  );
}
