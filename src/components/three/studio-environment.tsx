"use client";

import { useThree } from "@react-three/fiber";
import { useEffect } from "react";
import { PMREMGenerator } from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

/**
 * Soft studio reflections for physically based materials, generated on the
 * GPU from a procedural room, so no HDR file is downloaded. Used by the hero
 * model and the cursor orb.
 */
export function StudioEnvironment({ intensity = 0.5 }: { intensity?: number }) {
  const get = useThree((state) => state.get);

  useEffect(() => {
    const { gl, scene, invalidate } = get();
    const generator = new PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const environment = generator.fromScene(room, 0.04).texture;
    room.dispose();
    generator.dispose();
    scene.environment = environment;
    scene.environmentIntensity = intensity;
    invalidate();
    return () => {
      scene.environment = null;
      environment.dispose();
    };
  }, [get, intensity]);

  return null;
}
