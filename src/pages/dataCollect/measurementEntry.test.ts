import {
  DEFAULT_MEASUREMENT_HEAD_LENGTH_MM,
  deductMeasurementHeads,
  makeMeasurementPoints,
  measurementHeadCount,
  measurementProgress,
} from './measurementEntry';

const column = (name: string, hidden = false) => ({
  name,
  label: name,
  hidden,
});

it.each([
  ['CheckIntervalCol', '1426', '1391.00'],
  ['GuardDistanceCol', '1418', '1348.00'],
  ['GuardDistanceCol', '1418.25', '1348.25'],
  ['CheckIntervalCol', '', ''],
  ['CheckIntervalCol', '1426 mm', ''],
  ['GuardDistanceCol', '35', ''],
])('calculates the record for %s from %s', (name, measured, record) => {
  expect(
    deductMeasurementHeads(
      measured,
      measurementHeadCount(name) * DEFAULT_MEASUREMENT_HEAD_LENGTH_MM,
    ),
  ).toBe(record);
});

it('does not assign a head deduction to ordinary gauge points', () => {
  expect(measurementHeadCount('FrogMiddleCol')).toBe(0);
});

it('applies a custom head length once to check intervals and twice to guard distances', () => {
  expect(
    deductMeasurementHeads(
      '1426',
      30.5 * measurementHeadCount('CheckIntervalCol'),
    ),
  ).toBe('1395.50');
  expect(
    deductMeasurementHeads(
      '1418',
      30.5 * measurementHeadCount('GuardDistanceCol'),
    ),
  ).toBe('1357.00');
});

it('pairs by column name and skips the hidden measurement within a point', () => {
  const points = makeMeasurementPoints([
    {
      label: '轨距',
      columns: [column('first'), column('second'), column('third')],
      values: { first: 0, second: '1', third: '2', retired: '3' },
      onChange: jest.fn(),
    },
    {
      label: '水平',
      columns: [column('third'), column('first'), column('second', true)],
      values: { first: ' ', third: '0' },
      onChange: jest.fn(),
    },
  ]);

  expect(
    points.map(({ name, fields }) => [
      name,
      fields.map((field) => field.groupLabel),
    ]),
  ).toEqual([
    ['first', ['轨距', '水平']],
    ['second', ['轨距']],
    ['third', ['轨距', '水平']],
  ]);
  expect(measurementProgress(points)).toEqual({
    total: 3,
    completed: 2,
    started: true,
  });
});

it('counts a pair only after both values are filled and writes to the matching group', () => {
  const onStraightChange = jest.fn();
  const onCurvedChange = jest.fn();
  const points = makeMeasurementPoints([
    {
      label: '直轨',
      columns: [column('wear')],
      values: { wear: 0 },
      onChange: onStraightChange,
    },
    {
      label: '曲轨',
      columns: [column('wear')],
      values: {},
      onChange: onCurvedChange,
    },
  ]);
  expect(measurementProgress(points)).toEqual({
    total: 1,
    completed: 0,
    started: true,
  });
  points[0].fields[1].onChange('0.00');
  expect(onCurvedChange).toHaveBeenCalledWith('wear', '0.00');
  expect(onStraightChange).not.toHaveBeenCalled();
});

it('keeps every straight item before the curved items when entered by track', () => {
  const updateStraight = jest.fn();
  const updateCurved = jest.fn();
  const points = makeMeasurementPoints(
    [
      {
        label: '直轨',
        columns: [column('first'), column('second')],
        values: { first: '0', second: '1' },
        onChange: updateStraight,
      },
      {
        label: '曲轨',
        columns: [column('first'), column('second')],
        values: {},
        onChange: updateCurved,
      },
    ],
    'byGroup',
  );
  expect(
    points.map(({ name, fields }) => [fields[0].groupLabel, name]),
  ).toEqual([
    ['直轨', 'first'],
    ['直轨', 'second'],
    ['曲轨', 'first'],
    ['曲轨', 'second'],
  ]);
  expect(measurementProgress(points)).toEqual({
    total: 4,
    completed: 2,
    started: true,
  });
  points[2].fields[0].onChange('2');
  expect(updateCurved).toHaveBeenCalledWith('first', '2');
  expect(updateStraight).not.toHaveBeenCalled();
});
