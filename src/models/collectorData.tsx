import {
  defaultDataSetId,
  getDataSet,
  getGaugeBaselineMm,
} from './fixedColumnData';
import getColumnTypes from './columnTypes';

export type TrackType = 'straight' | 'curved';
export type ActualGaugeColumns = Record<TrackType, string[]>;
type MeasuredGaugeBaselines = Partial<
  Record<TrackType, Record<string, number>>
>;

export default () => {
  type NumericData = Record<string, string | number | undefined>;
  type StringData = Record<string, string>;
  type StepStatus = Array<'process' | 'wait' | 'finish' | 'error'>;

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
  const measuredGaugeBaselines: Record<string, MeasuredGaugeBaselines> = {};

  function getGaugeDatasetId() {
    return gaugeDatasetId;
  }

  function setGaugeDatasetId(id: string) {
    if (getDataSet(id)) gaugeDatasetId = id;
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
  let stepStatus: StepStatus = [
    'process',
    'wait',
    'wait',
    'wait',
    'wait',
    'wait',
  ];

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
