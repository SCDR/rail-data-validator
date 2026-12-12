import type { FixedValue } from '@/models/fixedColumnData';

export type TrackType = 'straight' | 'curved';
export type ActualGaugeColumns = Record<TrackType, string[]>;
export type NumericData = Record<string, string | number | undefined>;
export type StringData = Record<string, string>;
export type StepStatus = Array<'process' | 'wait' | 'finish' | 'error'>;

type ReferenceValues = Record<string, FixedValue>;
type SwitchRailReferences = Record<
  string,
  { distanceLength?: FixedValue; plan?: FixedValue }
>;

export type DataCollectReferences = {
  datasetId?: string;
  straightGauge?: ReferenceValues;
  straightHorizontal?: ReferenceValues;
  curvedGauge?: ReferenceValues;
  curvedHorizontal?: ReferenceValues;
  offset?: ReferenceValues;
  straightReduced?: SwitchRailReferences;
  curvedReduced?: SwitchRailReferences;
  straightGuard?: ReferenceValues;
  curvedGuard?: ReferenceValues;
  other?: ReferenceValues;
};

export type DataCollectPayload = {
  straightGauge: NumericData;
  straightHorizontal: NumericData;
  curvedGauge: NumericData;
  curvedHorizontal: NumericData;
  offset: NumericData;
  straightReduced: NumericData;
  curvedReduced: NumericData;
  straightGuard: NumericData;
  curvedGuard: NumericData;
  other: StringData;
  stepStatus: StepStatus;
  actualGaugeColumns?: ActualGaugeColumns;
  datasetId?: string;
  references?: DataCollectReferences;
};

export function getSnapshotDatasetId(snapshot?: Partial<DataCollectPayload>) {
  return snapshot?.references?.datasetId || snapshot?.datasetId;
}
