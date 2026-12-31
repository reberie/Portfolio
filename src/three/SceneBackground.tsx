'use client';

import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { EffectComposer, Bloom, Vignette } from '@react-three/postprocessing';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { coreOffset, createParticles, PRIMARY } from './geometry';

type ScrollRef = { current: number };

/** Tracks page scroll as 0..1 progress without per-frame layout reads. */
function useScrollProgress(): ScrollRef {
  const progress = useRef(0);
  useEffect(() => {
    let max = 1;
    const update = () => {
      progress.current = Math.min(1, Math.max(0, window.scrollY / max));
    };
    const recalc = () => {
      max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      update();
    };
    const ro = new ResizeObserver(recalc);
    ro.observe(document.body);
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', recalc);
    recalc();
    return () => {
      ro.disconnect();
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', recalc);
    };
  }, []);
  return progress;
}

/** Dispersed shell of points filling the viewport, tinted purple→cyan. */
function ParticleField({ count, playing }: { count: number; playing: boolean }) {
  const ref = useRef<THREE.Points>(null);

  const [positions, colors] = useMemo(() => createParticles(count), [count]);

  useFrame((_, delta) => {
    if (playing && ref.current) ref.current.rotation.y += Math.min(delta, 0.1) * 0.035;
  });

  return (
    <points ref={ref}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        <bufferAttribute attach="attributes-color" args={[colors, 3]} />
      </bufferGeometry>
      <pointsMaterial
        size={0.03}
        sizeAttenuation
        vertexColors
        transparent
        opacity={0.9}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  );
}

/** Glowing wireframe icosahedron — the focal object. */
function Core({ playing }: { playing: boolean }) {
  const ref = useRef<THREE.Mesh>(null);
  const time = useRef(0);
  useFrame((_, delta) => {
    if (!playing || !ref.current) return;
    // Keep our own phase because the R3F clock resets when the frame loop changes.
    time.current += Math.min(delta, 0.1);
    const t = time.current;
    ref.current.rotation.set(t * 0.08, -t * 0.06, 0);
    ref.current.position.y = Math.sin(t * 0.325) * 0.05;
  });
  return (
    <mesh ref={ref}>
      <icosahedronGeometry args={[1.3, 1]} />
      <meshBasicMaterial color={PRIMARY} wireframe transparent opacity={0.5} />
    </mesh>
  );
}

type SceneProps = { lite: boolean; playing: boolean; onFallback: () => void };

/** Keep the core anchored to the right edge even on the first, paused frame. */
function World({ lite, playing, onFallback }: SceneProps) {
  const scroll = useScrollProgress();
  const canvas = useThree((state) => state.gl.domElement);
  const width = useThree((state) => state.viewport.width);
  const mobile = useThree((state) => state.size.width <= 768);
  const count = lite ? (mobile ? 800 : 1600) : mobile ? 1500 : 3200;
  const coreX = coreOffset(width);
  const world = useRef<THREE.Group>(null);
  const coreGroup = useRef<THREE.Group>(null);
  const pointer = useRef({ x: 0, y: 0 });
  const sample = useRef({ frames: 0, seconds: 0 });

  useEffect(() => {
    canvas.addEventListener('webglcontextlost', onFallback);
    return () => canvas.removeEventListener('webglcontextlost', onFallback);
  }, [canvas, onFallback]);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      pointer.current.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.current.y = (e.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, []);

  useFrame((_, delta) => {
    if (!playing) return;
    // Software WebGL can start successfully but still stall the whole page.
    // Limit the impact of individual stalls and measure two seconds of frames.
    const stats = sample.current;
    stats.seconds += Math.min(delta, 0.25);
    stats.frames++;
    if (stats.seconds >= 2) {
      if (stats.frames / stats.seconds < 18) onFallback();
      stats.seconds = stats.frames = 0;
    }

    const dt = Math.min(delta, 0.1);
    const p = scroll.current;

    if (world.current) {
      const { rotation, position } = world.current;
      rotation.x = THREE.MathUtils.damp(rotation.x, pointer.current.y * 0.1, 2.5, dt);
      rotation.y = THREE.MathUtils.damp(rotation.y, pointer.current.x * 0.12, 2.5, dt);
      position.y = THREE.MathUtils.damp(position.y, p * 2.4, 3.7, dt);
    }

    if (coreGroup.current) {
      coreGroup.current.rotation.z = p * Math.PI * 0.6; // slow extra spin with scroll
      coreGroup.current.scale.setScalar(1 - p * 0.15); // recede slightly on scroll
    }
  });

  return (
    <group ref={world}>
      <ParticleField count={count} playing={playing} />
      <group ref={coreGroup} position-x={coreX}>
        <Core playing={playing} />
      </group>
    </group>
  );
}

export default function SceneBackground(props: SceneProps) {
  const [ready, setReady] = useState(false);

  return (
    <Canvas
      className={`bg-canvas${ready ? ' bg-canvas--ready' : ''}`}
      style={{ position: 'fixed', inset: 0, zIndex: 0, pointerEvents: 'none' }}
      frameloop={props.playing ? 'always' : 'demand'}
      resize={{ scroll: false }}
      aria-hidden
      dpr={[1, 1.5]}
      gl={{ powerPreference: 'high-performance', antialias: false, alpha: true, stencil: false }}
      camera={{ position: [0, 0, 6], fov: 42 }}
      onCreated={() => requestAnimationFrame(() => setReady(true))}
    >
      <World {...props} />
      {/* Avoid the default 8x full-screen multisampling and float render targets. */}
      <EffectComposer multisampling={2} frameBufferType={THREE.UnsignedByteType}>
        {props.lite ? <></> : (
          <Bloom
            intensity={0.8}
            luminanceThreshold={0.15}
            luminanceSmoothing={0.25}
            mipmapBlur
            radius={0.7}
          />
        )}
        <Vignette eskil={false} offset={0.3} darkness={0.85} />
      </EffectComposer>
    </Canvas>
  );
}
