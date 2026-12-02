"use client";

import { Component, lazy, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { adaptiveCursorConfig } from "@/lib/cursor/config";
import { resolveCursorDescriptor, shouldEnableAdaptiveCursor } from "@/lib/cursor/interaction";
import type { CursorSceneControls } from "@/components/cursor-scene";

// Three.js and React Three Fiber are only downloaded once a mouse or pen first
// moves over the page, so touch devices and reduced-motion users never load them.
const CursorScene = lazy(() => import("@/components/cursor-scene"));

const activeClass = "has-adaptive-cursor";

/** A failure in the decorative cursor must never take the page down with it. */
class CursorSceneBoundary extends Component<{ children: ReactNode; onError: () => void }, { failed: boolean }> {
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

export default function AdaptiveCursor() {
  const sceneRef = useRef<CursorSceneControls | null>(null);
  const labelRef = useRef<HTMLSpanElement>(null);
  const sceneDisabledRef = useRef(false);
  const [sceneRequested, setSceneRequested] = useState(false);

  const setSceneControls = useCallback((controls: CursorSceneControls | null) => {
    sceneRef.current = controls;
  }, []);

  // WebGL failed or the context was lost: hand back the system cursor for the rest of the session.
  const disableScene = useCallback(() => {
    sceneDisabledRef.current = true;
    sceneRef.current = null;
    document.body.classList.remove(activeClass);
    if (labelRef.current) labelRef.current.dataset.visible = "false";
    setSceneRequested(false);
  }, []);

  useEffect(() => {
    if (!adaptiveCursorConfig.enabled) return;

    const finePointer = window.matchMedia("(any-pointer: fine) and (any-hover: hover)");
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let visible = false;
    let magneticTarget: HTMLElement | null = null;
    let lastX = 0;
    let lastY = 0;
    // Where the mouse is, while it is over the page and in use (not after Tab or leaving).
    let pointerInPage = false;
    let pointerX = 0;
    let pointerY = 0;
    let scrollFrame = 0;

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
      sceneRef.current?.setVisible(false);
      visible = false;
      clearMagnet();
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

    /** The pointer left, or the keyboard took over: hide until the mouse moves again. */
    const releaseCursor = () => {
      pointerInPage = false;
      hideCursor();
    };

    // The 3D cursor replaces the system pointer everywhere on the page, in a mode
    // that fits what is under it. Only text fields, disabled controls and areas
    // marked data-cursor="native" keep the system cursor.
    const showCursorAt = (target: Element | null, x: number, y: number) => {
      const descriptor = resolveCursorDescriptor(target);
      if (descriptor.mode === "native") {
        hideCursor();
        return;
      }

      const scene = sceneRef.current;
      if (!scene) {
        // Keep the system cursor until the WebGL scene has loaded and mounted.
        if (!sceneDisabledRef.current) setSceneRequested(true);
        return;
      }

      // Start from rest when the cursor appears, or the jump from wherever it
      // was last hidden would be read as a fast movement.
      if (!visible) {
        lastX = x;
        lastY = y;
      }

      scene.setTarget(x, y);
      scene.setMode(descriptor.mode);
      scene.setLabel(descriptor.label);
      scene.setVelocity(x - lastX, y - lastY);
      lastX = x;
      lastY = y;
      document.body.classList.add(activeClass);
      visible = true;
      applyMagnet(descriptor.magneticElement, x, y);
    };

    const onPointerMove = (event: PointerEvent) => {
      if ((event.pointerType !== "mouse" && event.pointerType !== "pen") || !canEnhance()) {
        releaseCursor();
        return;
      }
      pointerInPage = true;
      pointerX = event.clientX;
      pointerY = event.clientY;
      showCursorAt(event.target instanceof Element ? event.target : null, pointerX, pointerY);
    };

    // Scrolling moves the page under a still mouse without a pointermove, so
    // check again what is under it: a text field may have scrolled in, or out.
    const onScroll = () => {
      if (!pointerInPage || scrollFrame) return;
      scrollFrame = window.requestAnimationFrame(() => {
        scrollFrame = 0;
        if (!pointerInPage || !canEnhance()) return;
        showCursorAt(document.elementFromPoint(pointerX, pointerY), pointerX, pointerY);
      });
    };

    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType !== "mouse" && event.pointerType !== "pen") return;
      const target = event.target instanceof Element ? event.target : null;
      if (resolveCursorDescriptor(target).mode === "native") {
        hideCursor();
        return;
      }
      sceneRef.current?.setPressed(true);
    };

    const onPointerUp = () => {
      sceneRef.current?.setPressed(false);
    };

    const onPointerOut = (event: PointerEvent) => {
      if (event.relatedTarget === null) releaseCursor();
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;
      releaseCursor();
    };

    const onVisibilityChange = () => {
      if (document.hidden) releaseCursor();
    };

    const onPreferenceChange = () => {
      releaseCursor();
      // Release the WebGL context when reduced motion turns on or the fine pointer goes away.
      if (!canEnhance()) setSceneRequested(false);
    };

    document.addEventListener("pointermove", onPointerMove, { capture: true, passive: true });
    document.addEventListener("scroll", onScroll, { capture: true, passive: true });
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("pointerup", onPointerUp, true);
    document.addEventListener("pointerout", onPointerOut, true);
    document.addEventListener("keydown", onKeyDown, true);
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("blur", releaseCursor);
    finePointer.addEventListener("change", onPreferenceChange);
    reducedMotion.addEventListener("change", onPreferenceChange);

    return () => {
      releaseCursor();
      if (scrollFrame) window.cancelAnimationFrame(scrollFrame);
      document.removeEventListener("pointermove", onPointerMove, true);
      document.removeEventListener("scroll", onScroll, true);
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("pointerup", onPointerUp, true);
      document.removeEventListener("pointerout", onPointerOut, true);
      document.removeEventListener("keydown", onKeyDown, true);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("blur", releaseCursor);
      finePointer.removeEventListener("change", onPreferenceChange);
      reducedMotion.removeEventListener("change", onPreferenceChange);
    };
  }, []);

  return (
    <div className="adaptive-cursor-host" aria-hidden="true">
      {sceneRequested ? (
        <CursorSceneBoundary onError={disableScene}>
          <Suspense fallback={null}>
            <CursorScene ref={setSceneControls} labelRef={labelRef} onContextLost={disableScene} />
          </Suspense>
        </CursorSceneBoundary>
      ) : null}
      <span ref={labelRef} className="adaptive-cursor-label" data-visible="false" />
    </div>
  );
}
