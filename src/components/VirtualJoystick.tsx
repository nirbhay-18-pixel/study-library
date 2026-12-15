import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { computeJoystickVector, DEFAULT_JOYSTICK_DEAD_ZONE } from '../utils/mobileControls';

export interface JoystickState {
  x: number;
  y: number;
  magnitude: number;
  active: boolean;
}

interface VirtualJoystickProps {
  onChange: (state: JoystickState) => void;
  size?: number;
  deadZone?: number;
  disabled?: boolean;
  isSprinting?: boolean;
}

/**
 * PUBG-style circular 360-degree analog virtual joystick.
 * Updates movement vector and thumbstick DOM transform directly without per-frame
 * React re-renders, while tracking pointerId independently of multi-touch camera gestures.
 */
export default function VirtualJoystick({
  onChange,
  size = 122,
  deadZone = DEFAULT_JOYSTICK_DEAD_ZONE,
  disabled = false,
  isSprinting = false,
}: VirtualJoystickProps) {
  const baseRef = useRef<HTMLDivElement>(null);
  const knobRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const originRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const [isActive, setIsActive] = useState(false);

  const knobSize = Math.round(size * 0.42);
  const maxRadius = Math.max(24, (size - knobSize) * 0.52);

  const resetJoystick = useCallback(() => {
    activePointerIdRef.current = null;
    setIsActive(false);
    if (knobRef.current) {
      knobRef.current.style.transform = 'translate3d(-50%, -50%, 0)';
    }
    if (ringRef.current) {
      ringRef.current.style.opacity = '0';
    }
    onChangeRef.current({ x: 0, y: 0, magnitude: 0, active: false });
  }, []);

  const updateFromClientPoint = useCallback(
    (clientX: number, clientY: number) => {
      const dx = clientX - originRef.current.x;
      const dy = clientY - originRef.current.y;
      const vec = computeJoystickVector(dx, dy, maxRadius, deadZone);

      if (knobRef.current) {
        knobRef.current.style.transform = `translate3d(calc(-50% + ${vec.knobX.toFixed(1)}px), calc(-50% + ${vec.knobY.toFixed(1)}px), 0)`;
      }
      if (ringRef.current) {
        ringRef.current.style.opacity = vec.magnitude > 0 ? String(0.25 + vec.magnitude * 0.75) : '0.15';
      }

      onChangeRef.current({
        x: vec.x,
        y: vec.y,
        magnitude: vec.magnitude,
        active: true,
      });
    },
    [maxRadius, deadZone]
  );

  useEffect(() => {
    if (disabled) {
      resetJoystick();
    }
  }, [disabled, resetJoystick]);

  useEffect(() => {
    const handleGlobalReset = () => resetJoystick();
    const handleVisibility = () => {
      if (document.hidden) resetJoystick();
    };
    window.addEventListener('blur', handleGlobalReset);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('blur', handleGlobalReset);
      document.removeEventListener('visibilitychange', handleVisibility);
      resetJoystick();
    };
  }, [resetJoystick]);

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (disabled) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (activePointerIdRef.current !== null) return;

    event.preventDefault();
    event.stopPropagation();

    const base = baseRef.current;
    if (!base) return;
    const rect = base.getBoundingClientRect();
    originRef.current = {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    };

    activePointerIdRef.current = event.pointerId;
    setIsActive(true);
    try {
      base.setPointerCapture(event.pointerId);
    } catch {
      // Ignore synthetic pointer events without capture support
    }
    updateFromClientPoint(event.clientX, event.clientY);
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== event.pointerId) return;
    event.preventDefault();
    event.stopPropagation();
    updateFromClientPoint(event.clientX, event.clientY);
  };

  const handlePointerEnd = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== event.pointerId) return;
    event.preventDefault();
    event.stopPropagation();
    try {
      if (baseRef.current?.hasPointerCapture(event.pointerId)) {
        baseRef.current.releasePointerCapture(event.pointerId);
      }
    } catch {
      // Ignore release errors on cancelled touches
    }
    resetJoystick();
  };

  return (
    <div
      ref={baseRef}
      role="application"
      aria-label="Virtual movement joystick"
      data-testid="virtual-joystick"
      className={`library-joystick-base ${isActive ? 'is-active' : ''} ${isSprinting ? 'is-sprinting' : ''}`}
      style={{ width: size, height: size, touchAction: 'none' }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      onLostPointerCapture={handlePointerEnd}
      onContextMenu={(event) => event.preventDefault()}
    >
      <div className="library-joystick-deadzone" aria-hidden="true" />
      <div ref={ringRef} className="library-joystick-glow" aria-hidden="true" />
      <span className="library-joystick-tick tick-n" aria-hidden="true" />
      <span className="library-joystick-tick tick-e" aria-hidden="true" />
      <span className="library-joystick-tick tick-s" aria-hidden="true" />
      <span className="library-joystick-tick tick-w" aria-hidden="true" />
      <div
        ref={knobRef}
        data-testid="virtual-joystick-knob"
        className={`library-joystick-knob ${isActive ? 'is-active' : ''}`}
        style={{ width: knobSize, height: knobSize }}
        aria-hidden="true"
      >
        <span className="library-joystick-knob-core" />
      </div>
    </div>
  );
}
