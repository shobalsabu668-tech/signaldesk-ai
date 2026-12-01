import { describe, expect, it } from "vitest";
import { cursorModeForTarget, shouldEnableAdaptiveCursor } from "./interaction";

describe("adaptive cursor target modes", () => {
  it("detects standard links and buttons", () => {
    expect(cursorModeForTarget({ tagName: "A" })).toBe("link");
    expect(cursorModeForTarget({ tagName: "BUTTON" })).toBe("button");
    expect(cursorModeForTarget({ tagName: "DIV", role: "button" })).toBe("button");
  });

  it("lets an explicit visual mode override semantic detection", () => {
    expect(cursorModeForTarget({ tagName: "A", explicitMode: "view" })).toBe("view");
    expect(cursorModeForTarget({ tagName: "BUTTON", explicitMode: "magnetic" })).toBe("magnetic");
  });

  it("keeps native behavior for disabled, editable, or excluded targets", () => {
    expect(cursorModeForTarget({ tagName: "BUTTON", disabled: true })).toBe("native");
    expect(cursorModeForTarget({ tagName: "DIV", editable: true })).toBe("native");
    expect(cursorModeForTarget({ tagName: "A", excluded: true })).toBe("native");
    expect(cursorModeForTarget({ tagName: "INPUT", explicitMode: "button" })).toBe("native");
  });

  it("falls back to the low-motion default for unannotated content", () => {
    expect(cursorModeForTarget({ tagName: "ARTICLE" })).toBe("default");
    expect(cursorModeForTarget({ tagName: "A", explicitMode: "unknown" })).toBe("link");
  });

  it("enables the effect only for fine hover pointers without reduced motion", () => {
    expect(shouldEnableAdaptiveCursor({ enabled: true, hasFineHoverPointer: true, prefersReducedMotion: false })).toBe(true);
    expect(shouldEnableAdaptiveCursor({ enabled: true, hasFineHoverPointer: false, prefersReducedMotion: false })).toBe(false);
    expect(shouldEnableAdaptiveCursor({ enabled: true, hasFineHoverPointer: true, prefersReducedMotion: true })).toBe(false);
    expect(shouldEnableAdaptiveCursor({ enabled: false, hasFineHoverPointer: true, prefersReducedMotion: false })).toBe(false);
  });
});
