import { Button, Flex, Switch, Typography } from 'antd';
import type { Tm003Session } from '@/models/tm003';

export default function TestControls({ session }: { session: Tm003Session }) {
  const test = session.latest?.test;
  if (!test) return null;

  return (
    <Flex align="center" gap={8} wrap="wrap">
      <Typography.Text>动态测试</Typography.Text>
      <Switch
        aria-label="动态测试"
        size="small"
        checked={test.dynamic}
        onChange={(enabled) => void session.send(enabled ? 'T' : 'S')}
        disabled={session.zero === 'pending'}
      />
      <Button
        size="small"
        disabled={session.zero === 'pending'}
        onClick={() => void session.send('N')}
      >
        随机下一个目标
      </Button>
      <Typography.Text type="secondary">
        设备目标 {test.targetMm.toFixed(2)} mm
      </Typography.Text>
    </Flex>
  );
}
