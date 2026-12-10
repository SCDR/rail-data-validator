import { Alert, Button, Card, Flex, Tag, Typography } from 'antd';
import type { Tm003Session } from '@/models/tm003';
import TestControls from './TestControls';

export default function Tm003Panel({ session }: { session: Tm003Session }) {
  const { mode, status, readings, latest, zero, error, bluetoothIssue } =
    session;
  const statusLabel =
    status === 'connecting'
      ? '正在连接'
      : status === 'idle'
        ? '未连接'
        : latest
          ? '接收中'
          : readings.count > 0
            ? '数据已中断'
            : '等待首帧';
  const metrics = [
    ['横滚', latest && `${latest.roll.toFixed(2)}°`],
    ['俯仰', latest && `${latest.pitch.toFixed(4)}°`],
    ['航向', latest && `${latest.yaw.toFixed(2)}°`],
    ['电池', latest && `${latest.bpct}% · ${latest.bat.toFixed(2)} V`],
    [
      'GPS',
      latest && (latest.gpsok ? `${latest.lat}, ${latest.lon}` : '未定位'),
    ],
    ['包序号', latest?.seq],
    ['已接收', readings.count],
    ['坏帧', readings.rejected],
  ] as const;

  return (
    <Flex vertical gap="middle">
      {bluetoothIssue && (
        <Alert type="info" showIcon message={bluetoothIssue} />
      )}
      <Flex align="center" justify="space-between" gap="small" wrap="wrap">
        <Typography.Text strong>
          SmartGauge-S3 ·{' '}
          {mode === 'mock'
            ? '模拟设备'
            : readings.latest?.test
              ? 'ESP32 联调脚本'
              : 'BLE 真机'}
        </Typography.Text>
        <Tag
          color={
            latest ? 'success' : status === 'idle' ? 'default' : 'processing'
          }
        >
          {statusLabel}
        </Tag>
      </Flex>
      <Card size="small">
        <Typography.Text type="secondary">实时位移</Typography.Text>
        <Flex align="baseline" gap={8} wrap="wrap">
          <Typography.Title
            level={1}
            style={{ margin: 0, fontVariantNumeric: 'tabular-nums' }}
          >
            {latest?.tmok === 1 ? latest.tm.toFixed(2) : '—'}
          </Typography.Title>
          <Typography.Text type="secondary">mm</Typography.Text>
          {latest?.tmok === 0 && <Tag color="warning">位移无效</Tag>}
        </Flex>
        <Typography.Text type="secondary">
          {mode === 'mock'
            ? '5 Hz · 每个通知最多 20 字节'
            : 'TM003 v1.0 · NUS Notify'}
        </Typography.Text>
        <TestControls session={session} />
      </Card>
      <dl
        style={{
          display: 'grid',
          gridTemplateColumns:
            'repeat(auto-fit, minmax(min(100%, 120px), 1fr))',
          gap: '12px 20px',
          margin: 0,
        }}
      >
        {metrics.map(([label, value]) => (
          <div key={label}>
            <dt>
              <Typography.Text type="secondary">{label}</Typography.Text>
            </dt>
            <dd style={{ margin: 0, fontVariantNumeric: 'tabular-nums' }}>
              {value ?? '—'}
            </dd>
          </div>
        ))}
      </dl>
      <Flex gap="small" wrap="wrap">
        {status === 'connected' ? (
          <Button onClick={session.disconnect}>断开</Button>
        ) : (
          <Button
            type="primary"
            loading={status === 'connecting'}
            disabled={!!bluetoothIssue}
            onClick={() => void session.start()}
          >
            {mode === 'mock' ? '连接模拟设备' : '搜索并连接'}
          </Button>
        )}
        <Button
          onClick={() => void session.send('Z')}
          disabled={!latest || zero === 'pending'}
        >
          发送清零 Z
        </Button>
      </Flex>
      {error && (
        <Typography.Text type="danger" role="alert">
          {error}
        </Typography.Text>
      )}
      {zero !== 'idle' && (
        <output>
          {zero === 'pending'
            ? '已发送 Z，等待有效读数。'
            : zero === 'unconfirmed'
              ? '尚未收到有效的 0 mm 读数，可重试。'
              : `已清零 · 包序号 ${zero}`}
        </output>
      )}
    </Flex>
  );
}
