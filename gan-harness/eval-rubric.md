# Evaluation rubric — SignalDesk AI

Evaluate the running product, not just the source tree. State the actual evaluation mode and any unavailable tools.

| Criterion | Weight | Passing evidence |
|---|---:|---|
| Design quality | 0.30 | Product-specific command center, clear hierarchy, responsive layout, coherent tokens, meaningful topology and reduced-motion fallback. |
| Originality | 0.20 | Evidence Constellation communicates service/evidence relationships without generic AI gradients or copied layouts. |
| Craft | 0.30 | Accessible forms, useful empty/error/partial/success states, no dead controls, responsive keyboard interaction, safe handling of logs and files. |
| Functionality | 0.20 | A sample or submitted incident runs through real backend orchestration; progress is truthful; evidence citations resolve; review and report are inspectable. |

## Edge cases

- Empty/invalid incident fields; long log input; special characters and prompt-injection text; invalid file extension/type and oversized upload.
- Missing AI credentials; upstream timeout/429; malformed structured model output; one agent failure; reviewer rejection; unsupported evidence citation.
- Duplicate clicks; empty knowledge base; search with no hits; mobile narrow viewport; keyboard-only navigation; reduced motion.

Do not award functionality points for static agent animations or hard-coded analysis presented as model output. Mark untested behavior as untested.
