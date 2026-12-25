import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CINEMATIC_ENTER_EVENT, CINEMATIC_EXIT_EVENT } from '../events';
import { CinematicModeView } from './CinematicModeView';

export const CinematicHost: React.FC = () => {
  const [phase, setPhase] = useState<'closed' | 'open' | 'exiting'>('closed');
  const exitTimerRef = useRef<number | null>(null);

  const startExit = useCallback(() => {
    setPhase((prev) => {
      if (prev !== 'open') return prev;
      if (exitTimerRef.current) window.clearTimeout(exitTimerRef.current);
      exitTimerRef.current = window.setTimeout(() => {
        setPhase('closed');
      }, 290);
      return 'exiting';
    });
  }, []);

  useEffect(() => {
    const onEnter = () => {
      if (exitTimerRef.current) {
        window.clearTimeout(exitTimerRef.current);
        exitTimerRef.current = null;
      }
      setPhase('open');
    };
    window.addEventListener(CINEMATIC_ENTER_EVENT, onEnter);
    window.addEventListener(CINEMATIC_EXIT_EVENT, startExit);
    return () => {
      window.removeEventListener(CINEMATIC_ENTER_EVENT, onEnter);
      window.removeEventListener(CINEMATIC_EXIT_EVENT, startExit);
      if (exitTimerRef.current) {
        window.clearTimeout(exitTimerRef.current);
        exitTimerRef.current = null;
      }
    };
  }, [startExit]);

  // Keep underlying Normal/Casual DOM mounted (scroll, playback, queue, theme intact)
  // while making it inert and invisible during Cinematic Mode
  useEffect(() => {
    const rootEl = document.getElementById('root');
    if (!rootEl) return;

    const restoreRoot = () => {
      rootEl.style.opacity = '';
      rootEl.style.visibility = '';
      rootEl.style.pointerEvents = '';
      rootEl.removeAttribute('inert');
      rootEl.removeAttribute('aria-hidden');
    };

    if (phase === 'open') {
      rootEl.setAttribute('inert', '');
      rootEl.setAttribute('aria-hidden', 'true');
      rootEl.style.pointerEvents = 'none';
      const hideTimer = window.setTimeout(() => {
        rootEl.style.opacity = '0';
        rootEl.style.visibility = 'hidden';
      }, 220);
      return () => {
        window.clearTimeout(hideTimer);
        restoreRoot();
      };
    }

    restoreRoot();
  }, [phase]);

  if (phase === 'closed') return null;

  return <CinematicModeView isExiting={phase === 'exiting'} onExit={startExit} />;
};
