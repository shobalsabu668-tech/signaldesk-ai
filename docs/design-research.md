# SignalDesk AI design research

## Product and job

SignalDesk helps an on-call engineer move from noisy logs to an evidence-backed investigation and a safe, reviewable response plan. The primary surface is a daily-use command center, so information hierarchy and scan speed matter more than a cinematic marketing treatment.

## Reference observations

- [Linear — A calmer interface for a product in motion](https://linear.app/now/behind-the-latest-design-refresh): supporting navigation should recede while the active work stays prominent; reduce visual noise in dense product interfaces.
- [Datadog — Incident investigation timeline](https://docs.datadoghq.com/incident_response/incident_management/investigate/timeline/): a chronological timeline gives responders a shared sequence of incident events and investigation activity.
- [incident.io — Investigations are 2x faster](https://incident.io/changelog/investigations-are-2x-faster): separate observations, hypotheses, and review so a suspected cause is not mistaken for a confirmed one.
- [Next.js App Router](https://nextjs.org/docs/app): server and client components can be composed, keeping secrets and data access server-side while interactive visualizations stay client-side.
- [React Three Fiber installation and React compatibility](https://r3f.docs.pmnd.rs/getting-started/installation): Fiber v9 pairs with React 19; load the scene on the client and keep a non-WebGL path.
- [W3C — Animation from Interactions](https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions): non-essential motion should be disableable for people who request reduced motion.

These references informed hierarchy and interaction decisions only. SignalDesk uses original copy, component composition, colors, and topology; it does not reproduce a reference site's layout or identity.

## Creative direction: Evidence Constellation

The signature visual is a service dependency constellation. Services are nodes; relationships are edges; incident evidence and runbook citations are inspectable points attached to the affected path. Selecting a node leads to its evidence excerpt. The visual is a map of the investigation, not decorative space imagery.

### Visual system

- **Atmosphere:** quiet operations room; warm charcoal background, lifted graphite surfaces, fine neutral borders, clear white hierarchy.
- **Color:** mint for verified/healthy, amber for uncertainty and review, red for critical severity, blue for system navigation. Color is never the only status signal.
- **Typography:** clean sans-serif for interface and reports; monospace only for timestamps, IDs, and log excerpts.
- **Density:** compact sidebar and tables, generous spacing around the active investigation, no nested-card maze.
- **Motion:** short state transitions and one subtle topology drift. Respect `prefers-reduced-motion`; never delay access to evidence.
- **Responsive behavior:** the hero model keeps its labels on every size and falls back to a static drawing when WebGL is unavailable; a text list of relationships is always present. Investigation findings remain readable without WebGL.

## Design contract

| Surface | Primary job | First thing to scan | Primary action | States to support |
|---|---|---|---|---|
| Public landing | Explain the product and start a demo | Incident evidence flowing into a report | Open command center / explore a sample | loading, error, success |
| Command center | Triage active work | Severity, current investigation state, recent incidents | Investigate an incident | empty, loading, error, partial, success |
| New investigation | Submit logs safely | Required fields and demo/real mode | Start investigation | validation, file error, running, failed, complete |
| Investigation workspace | Verify findings before action | Evidence-backed hypotheses and review state | Inspect evidence / approve plan | partial agent failure, needs review, blocked, complete |
| Knowledge base | Find and add runbooks | Search results and source/version | Add a runbook | empty, loading, upload error, success |

Target viewports: 375×812, 768×1024, 1440×900. Keyboard access, visible focus, labels, contrast, and reduced-motion behavior are part of the contract.
