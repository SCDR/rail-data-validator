import type { ColumnType } from '@/components/Validation/types';
import type { MeasurementKind } from '@/services/tm003/measurement';

type EntryValue = string | number | undefined;
type EntryGroup = {
  columns: ColumnType[];
  values: Record<string, EntryValue>;
  onChange: (name: string, value: string) => void;
  label?: string;
  kind?: MeasurementKind;
};

type EntryField = {
  label: string;
  groupLabel?: string;
  kind?: MeasurementKind;
  value: EntryValue;
  headDeduction?: {
    mm?: number;
    measuredValue?: string;
    headLengthMm: number;
    onSave: (headLengthMm: number) => boolean;
  };
  onChange: (value: string) => void;
};

export type MeasurementPoint = {
  name: string;
  label: string;
  fields: EntryField[];
  trackGauge?: {
    legacyDeviation: boolean;
    onRead: (value: string) => void;
  };
};

export function makeMeasurementPoints(
  groups: EntryGroup[],
  order: 'byPoint' | 'byGroup' = 'byPoint',
): MeasurementPoint[] {
  const points = new Map<string, MeasurementPoint>();
  for (const [groupIndex, group] of groups.entries()) {
    for (const column of group.columns) {
      if (column.hidden) continue;
      const key =
        order === 'byGroup' ? `${groupIndex}:${column.name}` : column.name;
      const point = points.get(key) ?? {
        name: column.name,
        label: column.label,
        fields: [],
      };
      point.fields.push({
        label: column.label,
        groupLabel: group.label,
        kind: group.kind,
        value: group.values[column.name],
        onChange: (value) => group.onChange(column.name, value),
      });
      points.set(key, point);
    }
  }
  return [...points.values()];
}

export function hasEntryValue(value: EntryValue): boolean {
  return typeof value === 'number'
    ? Number.isFinite(value)
    : typeof value === 'string' && value.trim() !== '';
}

export const DEFAULT_MEASUREMENT_HEAD_LENGTH_MM = 35;

export function measurementHeadCount(column: string): number {
  switch (column) {
    case 'CheckIntervalCol':
      return 1;
    case 'GuardDistanceCol':
      return 2;
    default:
      return 0;
  }
}

export function deductMeasurementHeads(value: string, deductionMm: number) {
  const reading = value.trim();
  if (!/^\d+(?:\.\d*)?$/.test(reading)) return '';
  const measured = Number(reading);
  return Number.isFinite(measured) && measured >= deductionMm
    ? (measured - deductionMm).toFixed(2)
    : '';
}

export function measurementProgress(points: MeasurementPoint[]) {
  return {
    total: points.length,
    completed: points.filter(({ fields }) =>
      fields.every(({ value }) => hasEntryValue(value)),
    ).length,
    started: points.some(({ fields }) =>
      fields.some(({ value }) => hasEntryValue(value)),
    ),
  };
}
