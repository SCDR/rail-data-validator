import { Card, Flex, Segmented, Typography } from 'antd';
import type { Tm003Session } from '@/models/tm003';
import { usesNativeTm003Bluetooth } from '@/services/tm003/nativeBluetooth';
import Tm003Panel from './index';

export default function DeviceConnection({
  session,
}: {
  session: Tm003Session;
}) {
  const { mode, setMode } = session;
  const native = usesNativeTm003Bluetooth();

  return (
    <Card title="TM003 数显尺" style={{ maxWidth: 720 }}>
      <Flex vertical gap="middle">
        <Segmented<'bluetooth' | 'mock'>
          aria-label="连接方式"
          options={[
            { label: '蓝牙设备', value: 'bluetooth' },
            { label: '模拟设备', value: 'mock' },
          ]}
          value={mode}
          onChange={setMode}
        />
        <Typography.Text type="secondary">
          {mode === 'bluetooth'
            ? native
              ? '开启数显尺电源，App 将搜索并连接 SmartGauge-S3。'
              : '开启数显尺电源，在浏览器设备列表中选择 SmartGauge-S3。'
            : '生成带分片的模拟通知，用于验证读数和清零。'}
        </Typography.Text>
        <Tm003Panel session={session} />
      </Flex>
    </Card>
  );
}
