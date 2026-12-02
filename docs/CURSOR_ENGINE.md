# Adaptive 3D cursor

SignalDesk enhances mouse and pen pointers with a small 3D cursor built with Three.js and React Three Fiber. The scene is downloaded and created the first time a mouse or pen moves over the page, then rendered on demand. The canvas is shared across the app, does not receive pointer events, and is disposed when the component unmounts or the user enables reduced motion.

## Behavior

- Across the whole site the system pointer is replaced by a small glass orb with a thin halo. It follows the pointer closely, so clicks land where they appear to, while its rings trail behind with a little inertia. Fast movement leaves a short trail; a click sends out a pulse.
- Links, buttons, and explicitly tagged targets select a matching cursor mode, and the orb grows and changes colour to suit: links get a blue orb with a ring, buttons a larger mint orb, and the landing-page model the largest (`view`). Mode changes ease from one look to the next. `data-cursor-label` adds a short label.
- When the page scrolls under a still mouse, the cursor checks again what is under it.
- `data-cursor="magnetic"` enables the restrained magnetic offset. `data-cursor-magnetic` can be used as a magnetic marker.
- Text fields, editable content, disabled controls, and areas marked `data-cursor="native"` keep the system cursor, so typing and selecting text there work as usual. Keyboard navigation (Tab), leaving the window, touch pointers, and reduced-motion preferences hide the 3D cursor.
- The system cursor stays visible until the 3D scene has loaded. If WebGL is unavailable, the scene throws, or the context is lost, the system cursor returns for the rest of the session.

## Marking up targets

```tsx
<a href="/app" data-cursor="magnetic" data-cursor-label="OPEN">
  Launch command center
</a>
```

Use `data-cursor="native"` for an element or region that should retain the system cursor. Use `data-cursor="none"` when the target should not receive an enhanced cursor mode. Avoid adding labels to dense or text-heavy controls.

## Implementation

- `src/components/adaptive-cursor.tsx` owns global pointer, keyboard, visibility, and preference handling. It lazy-loads the scene, wraps it in an error boundary, and owns the DOM label element.
- `src/components/cursor-scene.tsx` owns the WebGL scene: sphere, rings, press pulse, pooled instanced trail, label positioning, and resource cleanup. Colors, sizes, and motion constants live at the top of this file.
- `src/lib/cursor/interaction.ts` resolves semantic modes and capability gates; it has unit coverage in `interaction.test.ts`.
- `src/lib/cursor/config.ts` turns the cursor on or off and sets the magnetic offset.

The scene is loaded with `React.lazy`, so pages do not ship Three.js until it is needed. It uses `frameloop="demand"`: pointer input requests frames, the orb breathes gently while the mouse is in use, and about two seconds after the mouse rests and the motion settles no more frames are drawn until the next input. Motion rates are scaled by frame time, so the cursor feels the same on 60 Hz and high-refresh screens. The trail uses a fixed pool of 24 instanced particles. No cursor-specific dependency was added; the project already uses Three.js and React Three Fiber for the landing-page model.

The orb is a clearcoated physical material with a faint iridescent film, lit by directional lights and a procedural studio environment (`src/components/three/studio-environment.tsx`, shared with the hero model; no HDR file is downloaded). A dark backing disc keeps it visible over light surfaces. The orthographic camera sits at z = 100: React Three Fiber's default of z = 5 would clip the front of the 9 px orb.
