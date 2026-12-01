export const cursorModes = [
  "default",
  "link",
  "button",
  "image",
  "drag",
  "view",
  "play",
  "magnetic",
] as const;

export type CursorMode = (typeof cursorModes)[number] | "native";

export interface CursorTargetSemantics {
  tagName: string;
  role?: string | null;
  explicitMode?: string | null;
  disabled?: boolean;
  editable?: boolean;
  excluded?: boolean;
}

export interface CursorDescriptor {
  mode: CursorMode;
  label: string;
  magneticElement: HTMLElement | null;
}

export function shouldEnableAdaptiveCursor({
  enabled,
  hasFineHoverPointer,
  prefersReducedMotion,
}: {
  enabled: boolean;
  hasFineHoverPointer: boolean;
  prefersReducedMotion: boolean;
}): boolean {
  return enabled && hasFineHoverPointer && !prefersReducedMotion;
}

const nativeCursorSelector = [
  "input",
  "textarea",
  "select",
  "option",
  "[contenteditable]:not([contenteditable='false'])",
  "[role='textbox']",
  "iframe",
  "video[controls]",
  "audio[controls]",
  "[disabled]",
  "[aria-disabled='true']",
  "[data-cursor='native']",
  "[data-cursor='none']",
].join(",");
const nativeCursorTagNames = new Set(["input", "textarea", "select", "option", "iframe"]);

export function cursorModeForTarget({
  tagName,
  role,
  explicitMode,
  disabled = false,
  editable = false,
  excluded = false,
}: CursorTargetSemantics): CursorMode {
  if (
    disabled ||
    editable ||
    excluded ||
    nativeCursorTagNames.has(tagName.toLowerCase())
  ) return "native";
  if (explicitMode === "native" || explicitMode === "none") return "native";

  if (explicitMode && explicitMode !== "auto" && cursorModes.includes(explicitMode as (typeof cursorModes)[number])) {
    return explicitMode as (typeof cursorModes)[number];
  }

  if (tagName.toLowerCase() === "a") return "link";
  if (tagName.toLowerCase() === "button" || role === "button") return "button";
  return "default";
}

export function resolveCursorDescriptor(target: EventTarget | null): CursorDescriptor {
  if (!(target instanceof Element)) {
    return { mode: "default", label: "", magneticElement: null };
  }

  if (target.closest(nativeCursorSelector)) {
    return { mode: "native", label: "", magneticElement: null };
  }

  const explicitElement = target.closest<HTMLElement>("[data-cursor]");
  const magneticHook = target.closest<HTMLElement>("[data-cursor-magnetic]");
  const interactiveElement = target.closest<HTMLElement>(
    'a[href], button, [role="button"]',
  );
  const disabled = Boolean(
    interactiveElement?.matches(":disabled, [aria-disabled='true']"),
  );
  const editable = Boolean(
    target.closest(
      "[contenteditable]:not([contenteditable='false']), [role='textbox']",
    ),
  );
  const mode = cursorModeForTarget({
    tagName: interactiveElement?.tagName ?? explicitElement?.tagName ?? target.tagName,
    role: interactiveElement?.getAttribute("role"),
    explicitMode:
      explicitElement?.dataset.cursor ??
      (magneticHook ? "magnetic" : undefined),
    disabled,
    editable,
  });

  const magneticCandidate =
    explicitElement?.dataset.cursor === "magnetic"
      ? explicitElement
      : magneticHook;
  const magneticElement =
    magneticCandidate?.matches('a[href], button:not(:disabled), [role="button"]') &&
    mode === "magnetic"
      ? magneticCandidate
      : null;

  return {
    mode,
    label:
      explicitElement?.dataset.cursorLabel ??
      interactiveElement?.dataset.cursorLabel ??
      "",
    magneticElement,
  };
}
