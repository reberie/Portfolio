'use client';

import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';
import { createContext, useContext, useState, useSyncExternalStore, type ReactNode } from 'react';
import CanvasErrorBoundary from './CanvasErrorBoundary';

const SceneBackground = dynamic(() => import('@/three/SceneBackground'), { ssr: false });
const CanvasBackground = dynamic(() => import('@/three/CanvasBackground'), { ssr: false });

const pauseKey = 'portfolio.backgroundPaused';
const Playback = createContext<{ paused: boolean; toggle: () => void } | null>(null);

function subscribeVisibility(update: () => void) {
  document.addEventListener('visibilitychange', update);
  return () => document.removeEventListener('visibilitychange', update);
}

/** The background has its own playback control, shared across routes. */
export default function Background({ children }: { children: ReactNode }) {
  const hidden = useSyncExternalStore(subscribeVisibility, () => document.hidden, () => null);
  const [paused, setPaused] = useState(() => {
    if (typeof window === 'undefined') return false;
    try {
      return localStorage.getItem(pauseKey) === 'true';
    } catch {
      return false;
    }
  });

  function toggle() {
    setPaused(!paused);
    try {
      localStorage.setItem(pauseKey, String(!paused));
    } catch {
      // Keep the choice for the current session if storage is unavailable.
    }
  }

  return (
    <Playback value={hidden === null ? null : { paused, toggle }}>
      {hidden !== null && <BackgroundScene playing={!paused && !hidden} />}
      {children}
    </Playback>
  );
}

// R3F creates its renderer asynchronously, outside React's error boundary.
// Avoid expensive software WebGL when the browser flags a performance issue.
function supportsWebGL() {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2', { failIfMajorPerformanceCaveat: true });
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return !!gl;
  } catch {
    return false;
  }
}

function BackgroundScene({ playing }: { playing: boolean }) {
  const lite = usePathname() !== '/';
  const [webgl, setWebgl] = useState(supportsWebGL);
  const fallback = <CanvasBackground playing={playing} lite={lite} />;
  if (!webgl) return fallback;

  return (
    <CanvasErrorBoundary fallback={fallback}>
      <SceneBackground lite={lite} playing={playing} onFallback={() => setWebgl(false)} />
    </CanvasErrorBoundary>
  );
}

export function BackgroundToggle() {
  const playback = useContext(Playback);
  if (!playback) return null;
  const { paused, toggle } = playback;

  return (
    <button
      type="button"
      className="background-toggle"
      aria-label={paused ? 'Play background animation' : 'Pause background animation'}
      onClick={toggle}
    >
      <svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor" aria-hidden>
        <path d={paused ? 'M4 2l10 6-10 6z' : 'M3 2h3.5v12H3zm6.5 0H13v12H9.5z'} />
      </svg>
      <span>{paused ? 'Play' : 'Pause'}</span>
    </button>
  );
}
