# Adaptive 3D cursor

SignalDesk enhances mouse and pen pointers with a small glass-like 3D cursor. The effect is created with Three.js only after an eligible pointer moves, then rendered on demand. The canvas is shared across the app, does not receive pointer events, and is disposed when the component unmounts or the user enables reduced motion.

## Behavior

- Fine hover pointers get a globe, orbit ring, subtle motion trail, click pulse, and short semantic labels.
- Links, buttons, and explicitly tagged targets select the matching cursor mode. `data-cursor-label` adds a short label.
- `data-cursor="magnetic"` enables the restrained magnetic offset. `data-cursor-magnetic` can be used as a magnetic marker.
- Inputs, editable content, disabled controls, explicit native targets, text selection, keyboard navigation, touch pointers, and reduced-motion preferences keep the native cursor behavior.
- A missing WebGL 2 context or a lost context leaves the system cursor available.
- The cursor returns to the system pointer after 2.4 seconds without movement.

## Marking up targets

```tsx
<a href="/app" data-cursor="magnetic" data-cursor-label="OPEN">
  Launch command center
</a>
```

Use `data-cursor="native"` for an element or region that should retain the system cursor. Use `data-cursor="none"` when the target should not receive an enhanced cursor mode. Avoid adding labels to dense or text-heavy controls.

## Implementation

- `src/components/adaptive-cursor.tsx` owns global pointer, keyboard, selection, visibility, and preference handling.
- `src/lib/cursor/interaction.ts` resolves semantic modes and capability gates; it has unit coverage in `interaction.test.ts`.
- `src/lib/cursor/three-cursor-engine.ts` owns the WebGL scene, animation loop, pooled trail, and resource cleanup.
- `src/lib/cursor/config.ts` keeps quality, timing, and color settings together.

The engine is dynamically imported, has a capped device-pixel ratio and pooled particles, and renders only while moving or animating. No cursor-specific dependency was added; the project already uses Three.js.
