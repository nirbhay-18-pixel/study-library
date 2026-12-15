import type { TouchControlPreference } from '../types';

export type { TouchControlPreference };

export interface JoystickVector {
  /** Normalized horizontal axis (-1 = full left, +1 = full right), with dead zone applied. */
  x: number;
  /** Normalized forward axis (-1 = full backward, +1 = full forward), with dead zone applied. */
  y: number;
  /** Analog intensity in [0, 1] after dead-zone rescaling. */
  magnitude: number;
  /** Visual thumbstick X offset in pixels from joystick center. */
  knobX: number;
  /** Visual thumbstick Y offset in pixels from joystick center. */
  knobY: number;
}

export const DEFAULT_JOYSTICK_DEAD_ZONE = 0.14;

/**
 * Computes a 360-degree analog movement vector and visual thumbstick offset from
 * pointer displacement relative to the joystick center. Screen +Y (downward) maps
 * to negative forward (backward).
 */
export function computeJoystickVector(
  dx: number,
  dy: number,
  maxRadius: number,
  deadZone = DEFAULT_JOYSTICK_DEAD_ZONE
): JoystickVector {
  if (!Number.isFinite(dx) || !Number.isFinite(dy) || !Number.isFinite(maxRadius) || maxRadius <= 0) {
    return { x: 0, y: 0, magnitude: 0, knobX: 0, knobY: 0 };
  }

  const dist = Math.hypot(dx, dy);
  if (dist < 1e-5) {
    return { x: 0, y: 0, magnitude: 0, knobX: 0, knobY: 0 };
  }

  const clampScale = Math.min(1, maxRadius / dist);
  const knobX = dx * clampScale;
  const knobY = dy * clampScale;

  const rawMag = Math.min(1, dist / maxRadius);
  const safeDeadZone = Math.max(0, Math.min(0.85, deadZone));
  if (rawMag <= safeDeadZone) {
    return { x: 0, y: 0, magnitude: 0, knobX, knobY };
  }

  const magnitude = Math.min(1, (rawMag - safeDeadZone) / (1 - safeDeadZone));
  const unitX = dx / dist;
  const unitY = dy / dist;

  return {
    x: unitX * magnitude,
    y: -unitY * magnitude,
    magnitude,
    knobX,
    knobY,
  };
}

export interface CombinedMovementVector {
  strafe: number;
  forward: number;
  intensity: number;
}

/**
 * Combines analog virtual joystick input, D-pad presses, and WASD / Arrow keys
 * cleanly without letting desktop and touch inputs fight or exceed unit magnitude.
 */
export function combineMovementInputs({
  joystickX,
  joystickY,
  keys,
  touchDirections,
}: {
  joystickX: number;
  joystickY: number;
  keys: ReadonlySet<string>;
  touchDirections: ReadonlySet<'up' | 'down' | 'left' | 'right'>;
}): CombinedMovementVector {
  let discreteX =
    (touchDirections.has('right') ? 1 : 0) - (touchDirections.has('left') ? 1 : 0);
  let discreteY =
    (touchDirections.has('up') ? 1 : 0) - (touchDirections.has('down') ? 1 : 0);

  if (keys.has('KeyD') || keys.has('ArrowRight')) discreteX += 1;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) discreteX -= 1;
  if (keys.has('KeyW') || keys.has('ArrowUp')) discreteY += 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) discreteY -= 1;

  const discreteMag = Math.hypot(discreteX, discreteY);
  const normDiscreteX = discreteMag > 0 ? discreteX / discreteMag : 0;
  const normDiscreteY = discreteMag > 0 ? discreteY / discreteMag : 0;

  const jx = Number.isFinite(joystickX) ? joystickX : 0;
  const jy = Number.isFinite(joystickY) ? joystickY : 0;

  // Prefer whichever source isn't zero; blend smoothly if both are actively pressed, clamped to radius 1.
  let strafe = normDiscreteX + jx;
  let forward = normDiscreteY + jy;
  const totalMag = Math.hypot(strafe, forward);

  if (totalMag > 1) {
    strafe /= totalMag;
    forward /= totalMag;
    return { strafe, forward, intensity: 1 };
  }

  return {
    strafe,
    forward,
    intensity: Math.max(0, Math.min(1, totalMag)),
  };
}

/**
 * Resolves shortest angular difference wrapped to [-PI, PI] for smooth rotation / camera yaw.
 */
export function shortestAngleDelta(fromRad: number, toRad: number): number {
  return Math.atan2(Math.sin(toRad - fromRad), Math.cos(toRad - fromRad));
}

export interface DeviceProfileInfo {
  isTouchDevice: boolean;
  isPortrait: boolean;
  isSmallScreen: boolean;
  isLowPower: boolean;
  recommendedControlMode: 'joystick' | 'dpad';
}

export function detectDeviceProfile({
  width,
  height,
  maxTouchPoints,
  coarsePointer,
  deviceMemory,
  hardwareConcurrency,
  prefersReducedMotion,
  saveData,
}: {
  width: number;
  height: number;
  maxTouchPoints: number;
  coarsePointer: boolean;
  deviceMemory?: number;
  hardwareConcurrency?: number;
  prefersReducedMotion?: boolean;
  saveData?: boolean;
}): DeviceProfileInfo {
  const isTouchDevice = coarsePointer || maxTouchPoints > 0;
  const isPortrait = height > width;
  const minDim = Math.min(width, height);
  const maxDim = Math.max(width, height);
  const isSmallScreen = minDim < 768 || (isTouchDevice && maxDim < 1024);

  const lowMemory = typeof deviceMemory === 'number' && deviceMemory <= 4;
  const lowCpuTouch =
    isTouchDevice && typeof hardwareConcurrency === 'number' && hardwareConcurrency <= 4;
  const isLowPower = Boolean(
    lowMemory || lowCpuTouch || prefersReducedMotion || saveData
  );

  const recommendedControlMode = isTouchDevice || width < 820 ? 'joystick' : 'dpad';

  return {
    isTouchDevice,
    isPortrait,
    isSmallScreen,
    isLowPower,
    recommendedControlMode,
  };
}
