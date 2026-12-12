import {
  type ActualGaugeColumns,
  type DataCollectPayload,
  type DataCollectReferences,
  getSnapshotDatasetId,
  type NumericData,
  type StepStatus,
  type StringData,
  type TrackType,
} from '@/services/records/snapshot';
import {
  defaultDataSetId,
  getDataSet,
  getGaugeBaselineMm,
} from './fixedColumnData';
import getColumnTypes from './columnTypes';

export type {
  ActualGaugeColumns,
  TrackType,
} from '@/services/records/snapshot';
type MeasuredGaugeBaselines = Partial<
  Record<TrackType, Record<string, number>>
>;

const defaultStepStatus: StepStatus = [
  'process',
  'wait',
  'wait',
  'wait',
  'wait',
  'wait',
];

function copyNonGaugeReferences(
  references: DataCollectReferences = {},
): DataCollectReferences {
  const copy: DataCollectReferences = {};
  for (const key of [
    'straightHorizontal',
    'curvedHorizontal',
    'offset',
    'straightGuard',
    'curvedGuard',
    'other',
  ] as const) {
    if (references[key]) copy[key] = { ...references[key] };
  }
  for (const key of ['straightReduced', 'curvedReduced'] as const) {
    const values = references[key];
    if (values) {
      copy[key] = Object.fromEntries(
        Object.entries(values).map(([name, value]) => [name, { ...value }]),
      );
    }
  }
  return copy;
}

function copyMeasurements(values: NumericData) {
  // Empty form fields were omitted by the legacy JSON getters.
  return Object.fromEntries(
    Object.entries(values).filter(([, value]) => value !== undefined),
  );
}

export default () => {
  // Existing categories
  let straightGauge: NumericData = {};
  let straightHorizontal: NumericData = {};
  let curvedGauge: NumericData = {};
  let curvedHorizontal: NumericData = {};
  const actualGaugeColumns: ActualGaugeColumns = { straight: [], curved: [] };

  function getActualGaugeColumns(): ActualGaugeColumns {
    return { ...actualGaugeColumns };
  }

  // New categories
  let offsetData: NumericData = {};
  let straightReducedValue: NumericData = {};
  let curvedReducedValue: NumericData = {};
  let straightGuardRailFlangeGroove: NumericData = {};
  let curvedGuardRailFlangeGroove: NumericData = {};
  let otherData: StringData = {};
  let gaugeDatasetId = defaultDataSetId();
  let restoredReferences: DataCollectReferences = {};
  const measuredGaugeBaselines: Record<string, MeasuredGaugeBaselines> = {};

  function getGaugeDatasetId() {
    return gaugeDatasetId;
  }

  function setGaugeDatasetId(id: string) {
    if (id !== gaugeDatasetId && getDataSet(id)) {
      gaugeDatasetId = id;
      restoredReferences = {};
    }
  }

  function getMeasuredGaugeBaseline(
    datasetId: string,
    track: TrackType,
    name: string,
  ) {
    return measuredGaugeBaselines[datasetId]?.[track]?.[name] ?? null;
  }

  function setMeasuredGaugeBaseline(
    datasetId: string,
    track: TrackType,
    name: string,
    value: number | null,
  ) {
    const dataset = (measuredGaugeBaselines[datasetId] ??= {});
    const baselines = (dataset[track] ??= {});
    if (value !== null && Number.isFinite(value) && value > 0)
      baselines[name] = value;
    else delete baselines[name];
  }

  function getGaugeBaseline(datasetId: string, track: TrackType, name: string) {
    return (
      getMeasuredGaugeBaseline(datasetId, track, name) ??
      getGaugeBaselineMm(datasetId, name, track)
    );
  }

  function getGaugeReferenceSnapshot() {
    const columns = getColumnTypes();
    const collect = (track: TrackType, names: { name: string }[]) => {
      const values: Record<string, number> = {};
      for (const { name } of names) {
        const baseline = getGaugeBaseline(gaugeDatasetId, track, name);
        if (baseline !== null) values[name] = baseline;
      }
      return values;
    };
    return {
      datasetId: gaugeDatasetId,
      straightGauge: collect('straight', columns.getStraightGaugeColumnTypes()),
      curvedGauge: collect('curved', columns.getCurvedGaugeColumnTypes()),
    };
  }

  function restoreGaugeReferences(
    datasetId: unknown,
    references?: {
      straightGauge?: Record<string, unknown>;
      curvedGauge?: Record<string, unknown>;
    },
  ) {
    gaugeDatasetId =
      typeof datasetId === 'string' && getDataSet(datasetId)
        ? datasetId
        : defaultDataSetId();
    delete measuredGaugeBaselines[gaugeDatasetId];
    const columns = getColumnTypes();
    for (const [track, names, baselines] of [
      [
        'straight',
        columns.getStraightGaugeColumnTypes(),
        references?.straightGauge,
      ],
      ['curved', columns.getCurvedGaugeColumnTypes(), references?.curvedGauge],
    ] as const) {
      for (const { name } of names) {
        const value = Number(baselines?.[name]);
        if (Number.isFinite(value) && value > 0)
          setMeasuredGaugeBaseline(gaugeDatasetId, track, name, value);
      }
    }
  }

  // Record UID for export gating
  let uid: string | null = null;

  // Step status persistence
  let stepStatus: StepStatus = [...defaultStepStatus];

  // Setters
  function setStraightGauge(data: NumericData, actualColumns?: string[]) {
    straightGauge = data;
    if (actualColumns) actualGaugeColumns.straight = actualColumns;
    uid = null;
  }
  function setStraightHorizontal(data: NumericData) {
    straightHorizontal = data;
    uid = null;
  }
  function setCurvedGauge(data: NumericData, actualColumns?: string[]) {
    curvedGauge = data;
    if (actualColumns) actualGaugeColumns.curved = actualColumns;
    uid = null;
  }
  function setCurvedHorizontal(data: NumericData) {
    curvedHorizontal = data;
    uid = null;
  }

  function setOffsetData(data: NumericData) {
    offsetData = data;
    uid = null;
  }
  function setStraightReducedValue(data: NumericData) {
    straightReducedValue = data;
    uid = null;
  }
  function setCurvedReducedValue(data: NumericData) {
    curvedReducedValue = data;
    uid = null;
  }
  function setStraightGuardRailFlangeGroove(data: NumericData) {
    straightGuardRailFlangeGroove = data;
    uid = null;
  }
  function setCurvedGuardRailFlangeGroove(data: NumericData) {
    curvedGuardRailFlangeGroove = data;
    uid = null;
  }
  function setOtherData(data: StringData) {
    otherData = data;
    uid = null;
  }

  function setStepStatus(status: StepStatus) {
    stepStatus = status;
  }

  // UID setters/getters
  function setUid(newUid: string | null) {
    uid = newUid ?? null;
  }
  function getUid() {
    return uid ?? '';
  }

  function getSnapshot() {
    return {
      straightGauge: copyMeasurements(straightGauge),
      straightHorizontal: copyMeasurements(straightHorizontal),
      curvedGauge: copyMeasurements(curvedGauge),
      curvedHorizontal: copyMeasurements(curvedHorizontal),
      offset: copyMeasurements(offsetData),
      straightReduced: copyMeasurements(straightReducedValue),
      curvedReduced: copyMeasurements(curvedReducedValue),
      straightGuard: copyMeasurements(straightGuardRailFlangeGroove),
      curvedGuard: copyMeasurements(curvedGuardRailFlangeGroove),
      other: { ...otherData },
      stepStatus: [...stepStatus],
      actualGaugeColumns: {
        straight: [...actualGaugeColumns.straight],
        curved: [...actualGaugeColumns.curved],
      },
      datasetId: gaugeDatasetId,
      references: {
        ...copyNonGaugeReferences(restoredReferences),
        ...getGaugeReferenceSnapshot(),
      },
    } satisfies DataCollectPayload;
  }

  function restoreSnapshot(
    snapshot: Partial<DataCollectPayload>,
    recordUid?: string,
  ) {
    restoreGaugeReferences(getSnapshotDatasetId(snapshot), snapshot.references);
    restoredReferences = copyNonGaugeReferences(snapshot.references);
    setStraightGauge({ ...snapshot.straightGauge }, [
      ...(snapshot.actualGaugeColumns?.straight ?? []),
    ]);
    setStraightHorizontal({ ...snapshot.straightHorizontal });
    setCurvedGauge({ ...snapshot.curvedGauge }, [
      ...(snapshot.actualGaugeColumns?.curved ?? []),
    ]);
    setCurvedHorizontal({ ...snapshot.curvedHorizontal });
    setOffsetData({ ...snapshot.offset });
    setStraightReducedValue({ ...snapshot.straightReduced });
    setCurvedReducedValue({ ...snapshot.curvedReduced });
    setStraightGuardRailFlangeGroove({ ...snapshot.straightGuard });
    setCurvedGuardRailFlangeGroove({ ...snapshot.curvedGuard });
    setOtherData({ ...snapshot.other });
    const status = snapshot.stepStatus;
    // Collection saves six steps; validation saves a seventh for metadata.
    const validStatus =
      Array.isArray(status) &&
      (status.length === 6 || status.length === 7) &&
      status.every((step) =>
        ['process', 'wait', 'finish', 'error'].includes(step),
      );
    setStepStatus(validStatus ? [...status] : [...defaultStepStatus]);
    // Set the UID after restoring measurements, since their setters clear it.
    setUid(recordUid ?? null);
  }

  // Getters (return JSON strings to match existing usage)
  function getStraightGauge() {
    return JSON.stringify(straightGauge);
  }
  function getStraightHorizontal() {
    return JSON.stringify(straightHorizontal);
  }
  function getCurvedGauge() {
    return JSON.stringify(curvedGauge);
  }
  function getCurvedHorizontal() {
    return JSON.stringify(curvedHorizontal);
  }

  function getOffsetData() {
    return JSON.stringify(offsetData);
  }
  function getStraightReducedValue() {
    return JSON.stringify(straightReducedValue);
  }
  function getCurvedReducedValue() {
    return JSON.stringify(curvedReducedValue);
  }
  function getStraightGuardRailFlangeGroove() {
    return JSON.stringify(straightGuardRailFlangeGroove);
  }
  function getCurvedGuardRailFlangeGroove() {
    return JSON.stringify(curvedGuardRailFlangeGroove);
  }
  function getOtherData() {
    return JSON.stringify(otherData);
  }

  function getStepStatus() {
    return JSON.stringify(stepStatus);
  }

  return {
    getSnapshot,
    restoreSnapshot,
    getActualGaugeColumns,
    getGaugeDatasetId,
    setGaugeDatasetId,
    getMeasuredGaugeBaseline,
    setMeasuredGaugeBaseline,
    getGaugeBaseline,
    getGaugeReferenceSnapshot,
    restoreGaugeReferences,
    // setters
    setStraightGauge,
    setStraightHorizontal,
    setCurvedGauge,
    setCurvedHorizontal,
    setOffsetData,
    setStraightReducedValue,
    setCurvedReducedValue,
    setStraightGuardRailFlangeGroove,
    setCurvedGuardRailFlangeGroove,
    setOtherData,
    setStepStatus,
    setUid,
    // getters
    getStraightGauge,
    getStraightHorizontal,
    getCurvedGauge,
    getCurvedHorizontal,
    getOffsetData,
    getStraightReducedValue,
    getCurvedReducedValue,
    getStraightGuardRailFlangeGroove,
    getCurvedGuardRailFlangeGroove,
    getOtherData,
    getStepStatus,
    getUid,
  };
};
