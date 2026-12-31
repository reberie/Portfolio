import { Color, MathUtils } from 'three';

export const PRIMARY = new Color('#cf96ff'); // neon purple
const SECONDARY = new Color('#00f1fe'); // neon cyan

// Deterministic [0,1) hash — pure, stable across renders (no Math.random()).
const hash = (n: number) => {
  const x = Math.sin(n * 127.1) * 43758.5453;
  return x - Math.floor(x);
};

export function coreOffset(viewportWidth: number) {
  return MathUtils.clamp(viewportWidth / 2 - 0.25, 1, 4.2);
}

/** Identical particle shell for the WebGL and canvas renderers. */
export function createParticles(count: number) {
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const color = new Color();
  const golden = Math.PI * (1 + Math.sqrt(5));

  for (let i = 0; i < count; i++) {
    const t = i / count;
    const phi = Math.acos(1 - 2 * t);
    const theta = golden * i;
    const radius = 3.0 + (hash(i) - 0.5) * 1.4; // thick, dispersed shell

    const y = radius * Math.cos(phi);
    pos[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
    pos[i * 3 + 1] = y;
    pos[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);

    color.copy(PRIMARY).lerp(SECONDARY, (y / radius + 1) / 2);
    col[i * 3] = color.r;
    col[i * 3 + 1] = color.g;
    col[i * 3 + 2] = color.b;
  }
  return [pos, col] as const;
}
