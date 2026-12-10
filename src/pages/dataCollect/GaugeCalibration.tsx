import { useModel } from '@umijs/max';
import { Alert, Button, message, Modal, Space, Steps, Typography } from 'antd';
import { useState } from 'react';

const steps = [
  { title: '量具归零' },
  { title: '发送 Z' },
  { title: '开始测量' },
];

export default function GaugeCalibration({ guide }: { guide: boolean }) {
  const { measurementReady, mode, send, status, zero, latest, error } =
    useModel('tm003');
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const [attempted, setAttempted] = useState(false);
  const waiting = step === 1 && attempted && zero === 'pending';
  const guideCalibration =
    guide &&
    !open &&
    mode === 'bluetooth' &&
    status === 'connected' &&
    !measurementReady;

  const openCalibration = () => {
    if (status !== 'connected') {
      message.warning('请先通过「TM003 设备」连接设备。');
      return;
    }
    setStep(0);
    setAttempted(false);
    setOpen(true);
  };

  const advance = () => {
    if (step === 0) {
      setStep(1);
    } else if (step === 1) {
      setAttempted(true);
      void send('Z', () => setStep(2));
    } else {
      setOpen(false);
    }
  };

  return (
    <Space wrap>
      <Button
        className={guideCalibration ? 'collection-action-guide' : undefined}
        onClick={openCalibration}
      >
        轨距校准
      </Button>
      <Typography.Text type="secondary">
        {measurementReady ? '设备已归零，可以测量' : '请在测量前归零'}
      </Typography.Text>
      <Modal
        title="轨距校准"
        open={open}
        onCancel={() => setOpen(false)}
        onOk={advance}
        closable={!waiting}
        keyboard={!waiting}
        maskClosable={false}
        confirmLoading={waiting}
        okButtonProps={{
          disabled:
            step === 1 && (status !== 'connected' || zero === 'pending'),
        }}
        okText={step === 0 ? '量具已归零' : step === 1 ? '发送 Z' : '开始测量'}
        cancelButtonProps={{ disabled: waiting }}
      >
        <Space direction="vertical" size="middle" style={{ width: '100%' }}>
          <Steps size="small" current={step} items={steps} />
          {step === 0 && (
            <Typography.Text>
              把量具移到机械零位并保持不动，下一步由 App 发送 Z 确认设备零点。
            </Typography.Text>
          )}
          {step === 1 && (
            <>
              <Typography.Text>
                {waiting
                  ? '已发送 Z。请保持量具不动，等待设备回传零值。'
                  : '保持量具在机械零位，点击「发送 Z」，等待设备回传零值。'}
              </Typography.Text>
              {!waiting && latest?.tmok === 1 && (
                <Typography.Text>
                  当前设备读数 {latest.tm.toFixed(2)} mm
                </Typography.Text>
              )}
              {!waiting && attempted && (error || zero === 'unconfirmed') && (
                <Alert
                  type="warning"
                  showIcon
                  message={error || '未收到设备零值，请核对量具状态。'}
                />
              )}
              {status !== 'connected' && (
                <Alert
                  type="warning"
                  showIcon
                  message="蓝牙已断开，请重新连接设备。"
                />
              )}
            </>
          )}
          {step === 2 && measurementReady && (
            <Alert
              type="success"
              showIcon
              message="设备已归零"
              description="关闭弹窗，移到测点后点击「读取测点」。归零后的位移就是实际轨距。"
            />
          )}
        </Space>
      </Modal>
    </Space>
  );
}
