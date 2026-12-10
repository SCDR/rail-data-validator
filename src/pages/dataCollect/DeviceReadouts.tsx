import { useModel } from '@umijs/max';
import {
  Button,
  Card,
  Drawer,
  Flex,
  InputNumber,
  message,
  Statistic,
  Tag,
  theme,
  Typography,
} from 'antd';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import DeviceConnection from '@/components/Tm003Panel/DeviceConnection';
import TestControls from '@/components/Tm003Panel/TestControls';
import type { Tm003Session } from '@/models/tm003';
import GaugeCalibration from './GaugeCalibration';
import './DeviceReadouts.less';

const formatOffset = new Intl.NumberFormat('zh-CN', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  signDisplay: 'exceptZero',
  useGrouping: false,
});

function Reading({
  label,
  kind,
  value,
  session,
  children,
}: {
  label: string;
  kind: 'height' | 'pitch';
  value: number | null;
  session: Tm003Session;
  children?: ReactNode;
}) {
  const [reference, setReference] = useState<number | null>(null);
  const unit = kind === 'pitch' ? '°' : 'mm';
  const precision = kind === 'pitch' ? 4 : 2;
  const pitch = session.calibrations.pitch;
  const calibration =
    kind === 'pitch'
      ? pitch && { measured: pitch.measuredDeg, reference: pitch.referenceDeg }
      : session.calibrations[kind] && {
          measured: session.calibrations[kind].measuredMm,
          reference: session.calibrations[kind].referenceMm,
        };
  const sign = kind === 'height' ? session.heightSign : 1;
  const disabled = value === null || session.zero === 'pending';
  const calibrate = (target: number) => {
    if (!session.calibrate(kind, target))
      message.warning('当前没有可用于校准的有效读数。');
  };

  return (
    <Flex vertical gap="small" style={{ flex: '1 1 280px', minWidth: 0 }}>
      <Statistic
        title={label}
        value={value?.toFixed(precision) ?? '—'}
        precision={precision}
        suffix={unit}
      />
      {children}
      <Flex gap={8} wrap="wrap">
        <Button
          aria-label={`${label}校准为 0`}
          disabled={disabled}
          onClick={() => calibrate(0)}
        >
          校准为 0
        </Button>
        <InputNumber
          aria-label={`${label}校准目标（${unit}）`}
          placeholder={`目标值（${unit}）`}
          min={kind === 'pitch' ? -89.99 : undefined}
          max={kind === 'pitch' ? 89.99 : undefined}
          value={reference}
          onChange={setReference}
          style={{ width: 126 }}
        />
        <Button
          aria-label={`应用${label}校准值`}
          disabled={disabled || reference === null}
          onClick={() => {
            if (reference !== null) calibrate(reference);
          }}
        >
          应用目标值
        </Button>
      </Flex>
      {calibration && (
        <Flex align="center" gap={8} wrap="wrap">
          {calibration.reference !== 0 && (
            <Tag color="blue">
              参考值 {(calibration.reference * sign).toFixed(2)} {unit}
            </Tag>
          )}
          <Tag color="blue">
            校准偏移{' '}
            {formatOffset.format(
              (calibration.reference - calibration.measured) * sign,
            )}{' '}
            {unit}
          </Tag>
          <Button
            type="link"
            size="small"
            onClick={() => session.resetCalibration(kind)}
          >
            清除校准
          </Button>
        </Flex>
      )}
    </Flex>
  );
}

export default function DeviceReadouts({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const session = useModel('tm003');
  const { token } = theme.useToken();
  const { latest, readings, mode, status, gaugeMm, heightMm, pitchDeg, error } =
    session;
  const cardStart = useRef<HTMLDivElement>(null);
  const [showSummary, setShowSummary] = useState(false);
  const [placement, setPlacement] = useState<{
    top: number;
    left: number;
    width: number;
  } | null>(null);
  const fixedHeader = useModel(
    '@@initialState',
    ({ initialState }) =>
      initialState?.settings?.fixedHeader ||
      initialState?.settings?.layout === 'mix',
  );

  useEffect(() => {
    const marker = cardStart.current;
    const card = marker?.parentElement;
    if (!marker || !card) return;
    let observer: IntersectionObserver | undefined;

    const observeScroll = () => {
      const header = document.querySelector<HTMLElement>(
        '.ant-pro-layout-header-fixed-header',
      );
      const offset = fixedHeader
        ? (header?.getBoundingClientRect().height ?? 0)
        : 0;
      const { left, width } = card.getBoundingClientRect();
      setPlacement({ top: offset, left, width });
      observer?.disconnect();
      observer = new IntersectionObserver(
        ([entry]) => setShowSummary(entry.boundingClientRect.bottom <= offset),
        { rootMargin: `-${offset}px 0px 0px 0px` },
      );
      observer.observe(marker);
    };

    observeScroll();
    const resizeObserver = new ResizeObserver(observeScroll);
    resizeObserver.observe(card);
    window.addEventListener('resize', observeScroll);
    return () => {
      observer?.disconnect();
      resizeObserver.disconnect();
      window.removeEventListener('resize', observeScroll);
    };
  }, [fixedHeader]);

  const interrupted = status === 'connected' && !latest && readings.count > 0;
  const source =
    mode === 'mock'
      ? '模拟设备'
      : readings.latest?.test
        ? 'ESP32 联调脚本'
        : 'TM003 真机';
  const hint =
    status === 'idle'
      ? '打开「TM003 设备」连接数显尺或模拟设备。'
      : interrupted
        ? '设备数据已中断。已填入的采集值会保留。'
        : !latest
          ? '等待设备发送测量数据。'
          : latest.tmok === 0
            ? '当前位移无效，请检查测量接触状态。'
            : undefined;

  return (
    <>
      {showSummary && placement && (
        <Card
          aria-label="悬浮设备读数"
          className="collection-readout-summary"
          size="small"
          style={{ ...placement, boxShadow: token.boxShadowSecondary }}
          classNames={{ body: 'collection-readout-summary-body' }}
        >
          <div className="collection-readout-summary-grid">
            {(
              [
                ['实际轨距', gaugeMm, 2, 'mm'],
                ['水平高差', heightMm, 2, 'mm'],
                ['俯仰角', pitchDeg, 4, '°'],
              ] as const
            ).map(([label, value, precision, unit]) => (
              <div key={label} className="collection-readout-metric">
                <Typography.Text
                  type="secondary"
                  className="collection-readout-label"
                >
                  {label}
                </Typography.Text>
                <Typography.Text strong className="collection-readout-value">
                  {value?.toFixed(precision) ?? '—'}{' '}
                  <span className="collection-readout-unit">{unit}</span>
                </Typography.Text>
              </div>
            ))}
          </div>
        </Card>
      )}
      <div style={{ position: 'relative' }}>
        <div
          ref={cardStart}
          aria-hidden
          style={{ position: 'absolute', top: 0, width: 1, height: 1 }}
        />
        <Card
          size="small"
          title="当前设备读数"
          extra={
            status !== 'idle' && (
              <Tag
                color={
                  latest ? 'success' : interrupted ? 'warning' : 'processing'
                }
              >
                {source}
              </Tag>
            )
          }
        >
          <Flex vertical gap="middle">
            {hint && <Typography.Text type="secondary">{hint}</Typography.Text>}
            {error && !open && (
              <Typography.Text type="danger" role="alert">
                {error}
              </Typography.Text>
            )}
            <Flex gap="large" wrap="wrap">
              <Flex
                vertical
                gap="small"
                style={{ flex: '1 1 280px', minWidth: 0 }}
              >
                <Statistic
                  title="实际轨距"
                  value={gaugeMm?.toFixed(2) ?? '—'}
                  suffix="mm"
                />
                <GaugeCalibration guide={!open} />
                <TestControls session={session} />
              </Flex>
              <Reading
                label="俯仰角（Pitch）"
                kind="pitch"
                value={pitchDeg}
                session={session}
              />
              <Reading
                label="水平高差"
                kind="height"
                value={heightMm}
                session={session}
              >
                <Typography.Text type="secondary">
                  高差 = 实际轨距 × tan（校准后的 Pitch）。
                </Typography.Text>
              </Reading>
            </Flex>
          </Flex>
        </Card>
      </div>
      <Drawer
        title="TM003 设备"
        width="min(100%, 560px)"
        open={open}
        onClose={onClose}
      >
        {open && <DeviceConnection session={session} />}
      </Drawer>
    </>
  );
}
