/** @jsxRuntime automatic */
import { CheckCircleOutlined } from '@ant-design/icons';
import { useModel } from '@umijs/max';
import { Button, message } from 'antd';
import type { MeasurementKind } from '@/services/tm003/measurement';

export type PointReading = { distance: string; height: string };

export function SwapHeightButton({ onSwap }: { onSwap: () => void }) {
  const { heightSign, swapHeightSign } = useModel(
    'tm003',
    ({ heightSign, swapHeightSign }) => ({ heightSign, swapHeightSign }),
  );
  return (
    <Button
      size="small"
      aria-pressed={heightSign === -1}
      onClick={() => {
        swapHeightSign();
        onSwap();
      }}
    >
      切换上下股
    </Button>
  );
}

type ReadingButtonProps =
  | {
      kind: 'point';
      onFill: (value: PointReading) => void;
    }
  | { kind: 'gauge'; onFill: (value: string) => void }
  | { kind?: MeasurementKind; onFill: (value: string) => void; label?: string };

export default function DeviceReadingButton(props: ReadingButtonProps) {
  const kind = props.kind ?? 'distance';
  const { captureMm, capturePointMm, measurementReady, status, zero } =
    useModel(
      'tm003',
      ({ captureMm, capturePointMm, measurementReady, status, zero }) => ({
        captureMm,
        capturePointMm,
        measurementReady,
        status,
        zero,
      }),
    );

  const fill = () => {
    if (status !== 'connected') {
      message.warning('请先通过「TM003 设备」连接设备。');
      return;
    }
    if (kind !== 'height' && zero === 'pending') {
      message.warning('设备正在清零，请稍后再读取。');
      return;
    }
    if (props.kind === 'point' || props.kind === 'gauge') {
      if (!measurementReady) {
        message.warning('请先在「当前设备读数」中完成轨距校准。');
        return;
      }
      const point = capturePointMm(props.kind === 'point');
      if (point) {
        if (props.kind === 'gauge') {
          props.onFill(point.distance.toFixed(2));
          return;
        }
        if (point.height !== null) {
          props.onFill({
            distance: point.distance.toFixed(2),
            height: point.height.toFixed(2),
          });
          return;
        }
      }
    } else {
      const value = captureMm(props.kind ?? 'distance');
      if (value !== null) {
        props.onFill(value.toFixed(2));
        return;
      }
    }
    message.warning('当前没有有效的设备读数，请检查设备后重试。');
  };

  return (
    <Button
      type="primary"
      block
      icon={<CheckCircleOutlined />}
      onClick={fill}
      style={{ height: 50 }}
    >
      {props.kind === 'point' || props.kind === 'gauge'
        ? '读取测点'
        : (props.label ?? '设备读数')}
    </Button>
  );
}
