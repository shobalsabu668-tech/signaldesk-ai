# SignalDesk design system

SignalDesk is a daily operations tool, so the system prioritizes scan speed, clear state, and exact evidence. The UI uses a charcoal canvas and lifted graphite surfaces, with soft dividers instead of a bright card grid. Mint marks verified or healthy information, amber marks review, and coral marks affected or critical systems. Status always includes text, so color is never the only signal.

The typography uses native system sans-serif stacks so the interface can render without a third-party font fetch. Monospace is reserved for incident IDs, timestamps, and log excerpts. A compact 4px spacing scale keeps tables and agent activity scannable while preserving larger section breaks.

The “Evidence Constellation” graph represents service dependencies, incident state, and source links. It is lazy-loaded, has no continuous animation, and keeps the relationship list and node controls accessible outside the WebGL canvas. The static SVG fallback preserves the same structure when WebGL is unavailable.

Tokens are recorded in [`design-tokens.json`](./design-tokens.json) and the corresponding CSS custom properties live in [`src/app/globals.css`](./src/app/globals.css).
