import {
  calibratedMm,
  displacementMm,
  heightDifferenceMm,
  pitchDegrees,
  railPointMm,
} from './measurement';

const reading = {
  seq: 1,
  tm: -12.34,
  tmok: 1,
  roll: 1,
  pitch: -2,
  yaw: 0,
  gpsok: 0,
  lat: 0,
  lon: 0,
  gtime: '',
  bat: 4.23,
  bpct: 100,
} as const;

it('preserves signed displacement and excludes invalid sensor data', () => {
  expect(displacementMm(reading)).toBe(-12.34);
  expect(displacementMm({ ...reading, tm: 0, tmok: 0 })).toBeNull();
});

it('converts the configured axis into signed height difference in mm', () => {
  expect(heightDifferenceMm(reading, 'roll', 1000)).toBeCloseTo(17.455, 3);
  expect(heightDifferenceMm(reading, 'pitch', 1000)).toBeCloseTo(-34.921, 3);
  expect(heightDifferenceMm(reading, 'roll', null)).toBeNull();
  expect(heightDifferenceMm(reading, 'roll', 0)).toBeNull();
  expect(heightDifferenceMm({ ...reading, roll: 90 }, 'roll', 1000)).toBeNull();
});

it('calibrates to zero or an arbitrary reference without changing the measured delta', () => {
  expect(calibratedMm(-12.34, { measuredMm: -12.34, referenceMm: 0 })).toBe(0);
  expect(calibratedMm(-11.34, { measuredMm: -12.34, referenceMm: 0 })).toBe(1);
  expect(calibratedMm(-12.34, { measuredMm: -12.34, referenceMm: 1435 })).toBe(
    1435,
  );
  expect(calibratedMm(-14.34, { measuredMm: -12.34, referenceMm: 1435 })).toBe(
    1433,
  );
  expect(
    calibratedMm(null, { measuredMm: -12.34, referenceMm: 1435 }),
  ).toBeNull();
});

it('uses the signed displacement magnitude as actual gauge and the same frame for Pitch', () => {
  const frame = { ...reading, tm: -1437, pitch: 1, roll: -12 };
  const result = railPointMm(frame);
  expect(result?.distance).toBe(1437);
  expect(result?.height).toBeCloseTo(1437 * Math.tan(Math.PI / 180), 9);
  expect(railPointMm({ ...frame, tmok: 0 })).toBeNull();
  expect(railPointMm({ ...frame, tm: 0 })).toBeNull();
});

it('uses calibrated Pitch with actual gauge and scales the height zero to that span', () => {
  const frame = { ...reading, tm: 1433, pitch: -1 };
  expect(pitchDegrees(frame, { measuredDeg: -2, referenceDeg: 0 })).toBe(1);
  const result = railPointMm(frame, undefined, {
    measuredDeg: -2,
    referenceDeg: 0,
  });
  expect(result?.height).toBeCloseTo(1433 * Math.tan(Math.PI / 180), 9);
  expect(
    railPointMm(frame, {
      measuredMm: 1000 * Math.tan(-Math.PI / 180),
      referenceMm: 0,
      spanMm: 1000,
    })?.height,
  ).toBeCloseTo(0, 9);
});
