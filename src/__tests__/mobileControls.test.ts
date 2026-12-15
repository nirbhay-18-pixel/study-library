import { describe, expect, it } from 'vitest';
import {
  DEFAULT_JOYSTICK_DEAD_ZONE,
  combineMovementInputs,
  computeJoystickVector,
  detectDeviceProfile,
  shortestAngleDelta,
} from '../utils/mobileControls';

describe('PUBG Virtual Joystick & Mobile Control Math', () => {
  it('enforces dead zone and scales 360-degree analog vectors smoothly', () => {
    const insideDeadZone = computeJoystickVector(3, -3, 45, DEFAULT_JOYSTICK_DEAD_ZONE);
    expect(insideDeadZone.magnitude).toBe(0);
    expect(insideDeadZone.x).toBe(0);
    expect(insideDeadZone.y).toBe(0);

    const forward = computeJoystickVector(0, -45, 45);
    expect(forward.x).toBeCloseTo(0, 5);
    expect(forward.y).toBeCloseTo(1, 5);
    expect(forward.magnitude).toBeCloseTo(1, 5);

    const backward = computeJoystickVector(0, 45, 45);
    expect(backward.x).toBeCloseTo(0, 5);
    expect(backward.y).toBeCloseTo(-1, 5);

    const partialDiag = computeJoystickVector(20, -20, 45);
    expect(partialDiag.x).toBeGreaterThan(0);
    expect(partialDiag.y).toBeGreaterThan(0);
    expect(partialDiag.magnitude).toBeGreaterThan(0);
    expect(partialDiag.magnitude).toBeLessThan(1);

    const clamped = computeJoystickVector(120, 120, 45);
    expect(Math.hypot(clamped.knobX, clamped.knobY)).toBeCloseTo(45, 4);
    expect(clamped.magnitude).toBeCloseTo(1, 5);
  });

  it('combines desktop keyboard and analog touch inputs without fighting or speeding past unit radius', () => {
    const analogOnly = combineMovementInputs({
      joystickX: 0.4,
      joystickY: 0.3,
      keys: new Set(),
      touchDirections: new Set(),
    });
    expect(analogOnly.strafe).toBeCloseTo(0.4, 5);
    expect(analogOnly.forward).toBeCloseTo(0.3, 5);
    expect(analogOnly.intensity).toBeCloseTo(0.5, 5);

    const keyDiag = combineMovementInputs({
      joystickX: 0,
      joystickY: 0,
      keys: new Set(['KeyW', 'KeyD']),
      touchDirections: new Set(),
    });
    expect(keyDiag.intensity).toBeCloseTo(1, 5);
    expect(keyDiag.strafe).toBeCloseTo(Math.SQRT1_2, 5);
    expect(keyDiag.forward).toBeCloseTo(Math.SQRT1_2, 5);

    const combinedClamp = combineMovementInputs({
      joystickX: 0.8,
      joystickY: 0.6,
      keys: new Set(['KeyD']),
      touchDirections: new Set(),
    });
    expect(combinedClamp.intensity).toBeLessThanOrEqual(1.0001);
  });

  it('wraps angular deltas cleanly across PI/-PI and detects mobile/low-power profiles', () => {
    expect(shortestAngleDelta(Math.PI - 0.1, -Math.PI + 0.1)).toBeCloseTo(0.2, 5);

    const phonePortrait = detectDeviceProfile({
      width: 390,
      height: 844,
      maxTouchPoints: 5,
      coarsePointer: true,
      deviceMemory: 3,
      hardwareConcurrency: 4,
    });
    expect(phonePortrait.isTouchDevice).toBe(true);
    expect(phonePortrait.isPortrait).toBe(true);
    expect(phonePortrait.isLowPower).toBe(true);
    expect(phonePortrait.recommendedControlMode).toBe('joystick');

    const modernPhone = detectDeviceProfile({
      width: 390,
      height: 844,
      maxTouchPoints: 5,
      coarsePointer: true,
      deviceMemory: 8,
      hardwareConcurrency: 8,
    });
    expect(modernPhone.isTouchDevice).toBe(true);
    expect(modernPhone.isSmallScreen).toBe(true);
    expect(modernPhone.isLowPower).toBe(false);
    expect(modernPhone.recommendedControlMode).toBe('joystick');

    const phoneLandscape = detectDeviceProfile({
      width: 844,
      height: 390,
      maxTouchPoints: 5,
      coarsePointer: true,
      deviceMemory: 6,
      hardwareConcurrency: 8,
    });
    expect(phoneLandscape.isPortrait).toBe(false);
    expect(phoneLandscape.recommendedControlMode).toBe('joystick');

    const desktop = detectDeviceProfile({
      width: 1440,
      height: 900,
      maxTouchPoints: 0,
      coarsePointer: false,
      deviceMemory: 16,
      hardwareConcurrency: 8,
    });
    expect(desktop.isTouchDevice).toBe(false);
    expect(desktop.isLowPower).toBe(false);
    expect(desktop.recommendedControlMode).toBe('dpad');
  });
});
