import createCollector from './collectorData';
import getColumnTypes from './columnTypes';
import {
  defaultDataSetId,
  getGaugeBaselineMm,
  listDataSets,
} from './fixedColumnData';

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
  source.setStepStatus(['finish', 'process', 'wait', 'wait', 'wait', 'wait']);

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
  collector.setStepStatus(Array(7).fill('finish'));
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
    stepStatus: ['process', 'wait', 'wait', 'wait', 'wait', 'wait'],
  });
  expect(collector.getSnapshot().offset).toStrictEqual({});
  expect(collector.getGaugeBaseline(datasetId, 'straight', gaugeColumn)).toBe(
    getGaugeBaselineMm(datasetId, gaugeColumn, 'straight'),
  );
  expect(collector.getUid()).toBe('');
});

test('keeps non-gauge references through a snapshot round trip without sharing nested values', () => {
  const collector = createCollector();
  const original = collector.getSnapshot();
  const snapshot = {
    ...original,
    references: {
      ...original.references,
      straightHorizontal: { horizontal: -2 },
      straightReduced: { reduced: { distanceLength: 250, plan: '方案一' } },
    },
  };

  collector.restoreSnapshot(snapshot);
  const restored = collector.getSnapshot();
  expect(restored).toStrictEqual(snapshot);

  snapshot.references.straightReduced.reduced.plan = 'changed input';
  if (restored.references.straightReduced) {
    restored.references.straightReduced.reduced.plan = 'changed output';
  }
  expect(collector.getSnapshot().references.straightReduced?.reduced.plan).toBe(
    '方案一',
  );

  collector.restoreSnapshot(original);
  expect(collector.getSnapshot().references).toStrictEqual(original.references);
});

test('does not reuse historical references after changing the dataset', () => {
  const collector = createCollector();
  collector.restoreSnapshot({
    datasetId,
    references: { offset: { offset: 20 } },
  });
  const [otherDataset] = listDataSets().filter(
    (dataset) => dataset.id !== datasetId,
  );

  collector.setGaugeDatasetId(otherDataset.id);
  expect(collector.getSnapshot().references.offset).toBeUndefined();
});

test('keeps validation progress from the loaded record and resets invalid progress', () => {
  const collector = createCollector();
  const finished: Array<'finish'> = Array(7).fill('finish');
  collector.restoreSnapshot({ stepStatus: finished });
  expect(collector.getSnapshot().stepStatus).toEqual(finished);

  collector.restoreSnapshot({ stepStatus: [] });
  expect(collector.getSnapshot().stepStatus).toEqual(
    createCollector().getSnapshot().stepStatus,
  );
});
