"use client";

import { useEffect, useRef } from "react";
import { adaptiveCursorConfig } from "@/lib/cursor/config";
import { resolveCursorDescriptor, shouldEnableAdaptiveCursor } from "@/lib/cursor/interaction";

const activeClass = "has-adaptive-cursor";

export default function AdaptiveCursor() {
  const ringRef = useRef<HTMLSpanElement>(null);
  const dotRef = useRef<HTMLSpanElement>(null);
  const labelRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const ring = ringRef.current;
    const dot = dotRef.current;
    const label = labelRef.current;
    if (!ring || !dot || !label || !adaptiveCursorConfig.enabled) return;

    const finePointer = window.matchMedia("(any-pointer: fine) and (any-hover: hover)");
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let visible = false;
    let enterFrame = 0;
    let magneticTarget: HTMLElement | null = null;

    const canEnhance = () => shouldEnableAdaptiveCursor({
      enabled: adaptiveCursorConfig.enabled,
      hasFineHoverPointer: finePointer.matches,
      prefersReducedMotion: reducedMotion.matches,
    });

    const clearMagnet = () => {
      if (!magneticTarget) return;
      magneticTarget.classList.remove("is-cursor-magnetized");
      magneticTarget.style.removeProperty("--cursor-magnet-x");
      magneticTarget.style.removeProperty("--cursor-magnet-y");
      magneticTarget = null;
    };

    const hideCursor = () => {
      document.body.classList.remove(activeClass);
      ring.dataset.visible = "false";
      ring.dataset.pressed = "false";
      dot.dataset.visible = "false";
      label.dataset.visible = "false";
      label.textContent = "";
      clearMagnet();
      visible = false;
      if (enterFrame) {
        window.cancelAnimationFrame(enterFrame);
        enterFrame = 0;
      }
    };

    const applyMagnet = (target: HTMLElement | null, x: number, y: number) => {
      if (!target) {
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

    const setPosition = (element: HTMLElement, x: number, y: number) => {
      element.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0) translate(-50%, -50%)`;
    };

    const onPointerMove = (event: PointerEvent) => {
      if ((event.pointerType !== "mouse" && event.pointerType !== "pen") || !canEnhance()) {
        hideCursor();
        return;
      }
      const target = event.target instanceof Element ? event.target : null;
      const descriptor = resolveCursorDescriptor(target);
      if (descriptor.mode === "native" || descriptor.mode === "default") {
        hideCursor();
        return;
      }

      const entering = !visible;
      if (entering) {
        ring.dataset.entering = "true";
        dot.dataset.entering = "true";
        if (enterFrame) window.cancelAnimationFrame(enterFrame);
        enterFrame = window.requestAnimationFrame(() => {
          ring.dataset.entering = "false";
          dot.dataset.entering = "false";
          enterFrame = 0;
        });
      }

      setPosition(ring, event.clientX, event.clientY);
      setPosition(dot, event.clientX, event.clientY);
      ring.dataset.mode = descriptor.mode;
      ring.dataset.visible = "true";
      dot.dataset.visible = "true";
      label.textContent = descriptor.label;
      label.dataset.visible = descriptor.label ? "true" : "false";
      document.body.classList.add(activeClass);
      visible = true;
      applyMagnet(descriptor.magneticElement, event.clientX, event.clientY);
    };

    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType !== "mouse" && event.pointerType !== "pen") return;
      const target = event.target instanceof Element ? event.target : null;
      const descriptor = resolveCursorDescriptor(target);
      if (descriptor.mode === "native" || descriptor.mode === "default") {
        hideCursor();
        return;
      }
      ring.dataset.pressed = "true";
    };

    const onPointerUp = (event: PointerEvent) => {
      if (event.pointerType === "mouse" || event.pointerType === "pen") ring.dataset.pressed = "false";
    };

    const onPointerOut = (event: PointerEvent) => {
      if (event.relatedTarget === null) hideCursor();
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;
      hideCursor();
    };

    const onVisibilityChange = () => {
      if (document.hidden) hideCursor();
    };

    const onPreferenceChange = () => {
      hideCursor();
    };

    document.addEventListener("pointermove", onPointerMove, { capture: true, passive: true });
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("pointerup", onPointerUp, true);
    document.addEventListener("pointerout", onPointerOut, true);
    document.addEventListener("keydown", onKeyDown, true);
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("blur", hideCursor);
    finePointer.addEventListener("change", onPreferenceChange);
    reducedMotion.addEventListener("change", onPreferenceChange);

    return () => {
      hideCursor();
      document.removeEventListener("pointermove", onPointerMove, true);
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("pointerup", onPointerUp, true);
      document.removeEventListener("pointerout", onPointerOut, true);
      document.removeEventListener("keydown", onKeyDown, true);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("blur", hideCursor);
      finePointer.removeEventListener("change", onPreferenceChange);
      reducedMotion.removeEventListener("change", onPreferenceChange);
    };
  }, []);

  return (
    <div className="adaptive-cursor-overlay" aria-hidden="true">
      <span ref={ringRef} className="adaptive-cursor-ring" data-visible="false" data-mode="default" data-pressed="false">
        <span ref={labelRef} className="adaptive-cursor-label" data-visible="false" />
      </span>
      <span ref={dotRef} className="adaptive-cursor-dot" data-visible="false" />
    </div>
  );
}
