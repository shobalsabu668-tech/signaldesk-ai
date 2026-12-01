# Frontend simplification contract

## Direction

- **Purpose:** help someone start an incident investigation and understand what to do next.
- **Audience:** a first-time hackathon judge or an on-call engineer who may not know the product's agent terms.
- **Tone:** calm, plain-spoken, and easy to scan. Keep SignalDesk's dark graphite and mint brand, while removing dashboard clutter.
- **Reference:** follow the broad chat-product pattern the user asked for: one clear prompt composer, a small persistent navigation, and recent work below. This is a product-specific layout, not a pixel copy.
- **Primary action:** describe what happened and start an investigation.
- **Secondary action:** load clearly labeled sample data.
- **Hierarchy:** composer first; short privacy and safety note; recent investigations; advanced intake fields behind an optional disclosure.
- **Viewports:** 375 × 812 and 1440 × 900.

## Content states

| State | Expected behavior |
| --- | --- |
| Loading | Keep the composer stable while saved investigations load. |
| Empty | Explain what to enter and offer a sample case. |
| Error | Keep entered text and show a clear recovery message. |
| Partial | Show available recent records while counts or settings load. |
| Success | Move to the intake form with the description filled in. |
| Permission | Not part of this start screen; account access is handled by the existing sign-in flow. |

## Accessibility and responsive checks

- Keyboard users can focus the prompt, submit it, and reach the sample and history links.
- The textarea has a visible label; interactive targets remain at least 40 px high.
- The 375 px layout has no horizontal overflow; the prompt and recent list fit the available width.
- Reduced motion remains supported by the existing global cursor and motion settings.
