export const adaptiveCursorConfig = {
  enabled: true,
  maxPixelRatio: 1.5,
  particleCount: 12,
  idleTimeoutMs: 2400,
  maxMagnetOffset: 3.5,
  effects: {
    trail: true,
    clickPulse: true,
    magneticTargets: true,
  },
  colors: {
    mint: "#a8e2c5",
    glass: "#e7f4ec",
    shadow: "#36594c",
  },
} as const;
