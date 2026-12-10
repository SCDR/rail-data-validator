import type { Tm003Reading } from './protocol';

export type MeasurementKind = 'distance' | 'height';
export type LevelAxis = 'roll' | 'pitch';
export type Calibration = { measuredMm: number; referenceMm: number };
export type HeightCalibration = Calibration & { spanMm: number };
export type PitchCalibration = { measuredDeg: number; referenceDeg: number };

export function displacementMm(reading: Tm003Reading | null): number | null {
  return reading?.tmok === 1 ? reading.tm : null;
}

export function heightDifferenceMm(
  reading: Tm003Reading | null,
  axis: LevelAxis,
  horizontalSpanMm: number | null,
): number | null {
  if (
    !reading ||
    horizontalSpanMm === null ||
    !Number.isFinite(horizontalSpanMm) ||
    horizontalSpanMm <= 0
  )
    return null;
  const angle = reading[axis];
  if (Math.abs(angle) >= 90) return null;
  const height = horizontalSpanMm * Math.tan((angle * Math.PI) / 180);
  return Number.isFinite(height) ? height : null;
}

export function calibratedMm(
  measuredMm: number | null,
  calibration?: Calibration,
): number | null {
  if (measuredMm === null) return null;
  const value = calibration
    ? calibration.referenceMm + (measuredMm - calibration.measuredMm)
    : measuredMm;
  return Number.isFinite(value) ? value : null;
}

export function actualGaugeMm(reading: Tm003Reading | null): number | null {
  const displacement = displacementMm(reading);
  return displacement !== null &&
    Number.isFinite(displacement) &&
    displacement !== 0
    ? Math.abs(displacement)
    : null;
}

export function pitchHeightMm(
  reading: Tm003Reading | null,
  spanMm: number | null,
  calibration?: HeightCalibration,
  pitchCalibration?: PitchCalibration,
): number | null {
  const pitch = pitchDegrees(reading, pitchCalibration);
  const height =
    reading && pitch !== null
      ? heightDifferenceMm({ ...reading, pitch }, 'pitch', spanMm)
      : null;
  if (!calibration || height === null || spanMm === null) return height;

  // The calibrated tilt contributes proportionally to the current span.
  const measuredMm = (calibration.measuredMm / calibration.spanMm) * spanMm;
  return calibratedMm(height, { ...calibration, measuredMm });
}

export function pitchDegrees(
  reading: Tm003Reading | null,
  calibration?: PitchCalibration,
): number | null {
  if (!reading || Math.abs(reading.pitch) >= 90) return null;
  const pitch = calibration
    ? calibration.referenceDeg + (reading.pitch - calibration.measuredDeg)
    : reading.pitch;
  return Math.abs(pitch) < 90 ? pitch : null;
}

export function railPointMm(
  reading: Tm003Reading | null,
  heightCalibration?: HeightCalibration,
  pitchCalibration?: PitchCalibration,
) {
  const distance = actualGaugeMm(reading);
  const height = pitchHeightMm(
    reading,
    distance,
    heightCalibration,
    pitchCalibration,
  );
  return distance === null || height === null ? null : { distance, height };
}
