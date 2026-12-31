'use client';

import { useEffect, useRef } from 'react';
import { Color, Euler, IcosahedronGeometry, Matrix4, Vector3, WireframeGeometry } from 'three';
import { coreOffset, createParticles, PRIMARY } from './geometry';

// Keep the same 3D geometry when WebGL is unavailable. Project just the edges
// and a smaller set of particles, with no full-screen effects.
const wire = new WireframeGeometry(new IcosahedronGeometry(1.3, 1));
const edges = wire.getAttribute('position');

export default function CanvasBackground({ playing, lite }: { playing: boolean; lite: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const time = useRef(0);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const count = lite ? 600 : 1200;
    const [positions, colors] = createParticles(count);
    const color = new Color();
    const styles = Array.from({ length: count }, (_, i) => color.fromArray(colors, i * 3).getStyle());
    const point = new Vector3();
    const rotation = new Matrix4();
    const angles = new Euler();
    let frame = 0;
    let last = performance.now();

    const draw = () => {
      const { width, height } = canvas;
      const focal = height / (2 * Math.tan(21 * Math.PI / 180));
      const offset = coreOffset(width * 6 / focal);
      const t = time.current;
      ctx.clearRect(0, 0, width, height);

      rotation.makeRotationY(t * 0.035);
      ctx.globalAlpha = 0.5;
      for (let i = 0; i < count; i++) {
        point.fromArray(positions, i * 3).applyMatrix4(rotation);
        const scale = focal / (6 - point.z);
        const size = Math.max(1, scale * 0.015);
        ctx.fillStyle = styles[i];
        ctx.fillRect(width / 2 + point.x * scale, height / 2 - point.y * scale, size, size);
      }

      rotation.makeRotationFromEuler(angles.set(t * 0.08, -t * 0.06, 0));
      const bob = Math.sin(t * 0.325) * 0.05;
      ctx.strokeStyle = PRIMARY.getStyle();
      ctx.beginPath();
      for (let i = 0; i < edges.count; i++) {
        point.fromBufferAttribute(edges, i).applyMatrix4(rotation);
        const scale = focal / (6 - point.z);
        const x = width / 2 + (point.x + offset) * scale;
        const y = height / 2 - (point.y + bob) * scale;
        if (i % 2 === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    };

    const resize = () => {
      canvas.width = canvas.clientWidth;
      canvas.height = canvas.clientHeight;
      draw();
    };
    const tick = (now: number) => {
      // Cap CPU drawing at 30 fps without changing the rotation speed.
      if (now - last >= 1000 / 30 - 1) {
        time.current += Math.min((now - last) / 1000, 0.1);
        last = now;
        draw();
      }
      frame = requestAnimationFrame(tick);
    };

    resize();
    if (playing) frame = requestAnimationFrame(tick);
    window.addEventListener('resize', resize);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', resize);
    };
  }, [playing, lite]);

  return <canvas ref={ref} className="bg-canvas bg-canvas--ready" aria-hidden />;
}
