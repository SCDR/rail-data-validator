import createCollector from './collectorData';
import getColumnTypes from './columnTypes';
import { defaultDataSetId, getGaugeBaselineMm } from './fixedColumnData';

const gaugeColumn = getColumnTypes().getStraightGaugeColumnTypes()[0].name;
const datasetId = defaultDataSetId();

test('restores values, actual gauge fields, measured references, progress and UID together', () => {
  const source = createCollector();
  source.setStraightGauge({ [gaugeColumn]: '1438', unset: undefined }, [
    gaugeColumn,
  ]);
  source.setCurvedHorizontal({ horizontal: '-2' });
  source.setOffsetData({ offset: 14.5 });
  source.setOtherData({ note: '保留原始数据' });
  source.setMeasuredGaugeBaseline(datasetId, 'straight', gaugeColumn, 1436);
  source.setStepStatus(['finish', 'process']);

  const snapshot = source.getSnapshot();
  const restored = createCollector();
  restored.restoreSnapshot(snapshot, 'record_123');

  expect(restored.getSnapshot()).toStrictEqual(snapshot);
  expect(restored.getGaugeBaseline(datasetId, 'straight', gaugeColumn)).toBe(
    1436,
  );
  expect(restored.getUid()).toBe('record_123');
  expect(snapshot.straightGauge).not.toHaveProperty('unset');
  expect(restored.getStraightGauge()).toBe(source.getStraightGauge());

  snapshot.straightGauge[gaugeColumn] = '9999';
  snapshot.actualGaugeColumns.straight.length = 0;
  snapshot.stepStatus[0] = 'error';
  expect(restored.getSnapshot()).toStrictEqual(source.getSnapshot());
});

test('restores older records without references, actual gauge fields, step status or UID', () => {
  const collector = createCollector();
  collector.setStraightGauge({ [gaugeColumn]: '1438' }, [gaugeColumn]);
  collector.setOffsetData({ offset: 20 });
  collector.setMeasuredGaugeBaseline(datasetId, 'straight', gaugeColumn, 1500);
  collector.setStepStatus(['finish']);
  collector.setUid('previous_record');

  collector.restoreSnapshot({
    straightGauge: { [gaugeColumn]: '1435' },
    datasetId,
  });

  expect(collector.getSnapshot()).toMatchObject({
    datasetId,
    straightGauge: { [gaugeColumn]: '1435' },
    actualGaugeColumns: { straight: [], curved: [] },
    offset: {},
    stepStatus: ['finish'],
  });
  expect(collector.getSnapshot().offset).toStrictEqual({});
  expect(collector.getGaugeBaseline(datasetId, 'straight', gaugeColumn)).toBe(
    getGaugeBaselineMm(datasetId, gaugeColumn, 'straight'),
  );
  expect(collector.getUid()).toBe('');
});
