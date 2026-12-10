import {
  ArrowLeftOutlined,
  ArrowRightOutlined,
  RestOutlined,
  ToolOutlined,
} from '@ant-design/icons';
import { history } from '@umijs/max';
import type { InputRef } from 'antd';
import {
  Alert,
  Button,
  Card,
  Col,
  Flex,
  Input,
  InputNumber,
  message,
  Modal,
  Progress,
  Row,
  Space,
  theme,
  Typography,
} from 'antd';
import { useRef, useState } from 'react';
import columnTypesFactory from '@/models/columnTypes';
import DeviceReadingButton, {
  type PointReading,
  SwapHeightButton,
} from './DeviceReadingButton';
import {
  hasEntryValue,
  type MeasurementPoint,
  measurementProgress,
} from './measurementEntry';

const { Text } = Typography;
const measurementInputStyle = { height: 50 };
const navigationButtonStyle = {
  flex: '1 1 0',
  minWidth: 0,
  height: 50,
  paddingInline: 6,
};

function EntryProgress({
  completed,
  total,
  itemLabel,
}: {
  completed: number;
  total: number;
  itemLabel: string;
}) {
  const percent = total ? Math.round((completed / total) * 100) : 0;
  return (
    <Progress
      percent={percent}
      status={total > 0 && completed === total ? 'success' : 'active'}
      format={(value) =>
        `${value}%（已完成 ${completed}/${total} ${itemLabel}）`
      }
      style={{ marginBottom: 24 }}
    />
  );
}

function MeasurementHeadSettings({
  lengthMm,
  onSave,
}: {
  lengthMm: number;
  onSave: (length: number) => boolean;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<number | null>(lengthMm);
  const valid = draft !== null && Number.isFinite(draft * 2) && draft >= 0;

  return (
    <>
      <Button
        size="small"
        type="text"
        icon={<ToolOutlined />}
        title="设置测量头距离"
        aria-label="设置测量头距离"
        onClick={() => {
          setDraft(lengthMm);
          setOpen(true);
        }}
      />
      <Modal
        title="测量头设置"
        open={open}
        okText="保存"
        cancelText="取消"
        okButtonProps={{ disabled: !valid }}
        onCancel={() => setOpen(false)}
        onOk={() => {
          if (!valid) return;
          if (!onSave(draft)) {
            message.error('测量头距离保存失败，请重试。');
            return;
          }
          setOpen(false);
        }}
      >
        <Space direction="vertical" style={{ width: '100%' }}>
          <Text>单个测量头长度（mm）</Text>
          <InputNumber<number>
            aria-label="单个测量头长度（mm）"
            style={{ width: '100%' }}
            min={0}
            step={0.01}
            value={draft}
            onChange={setDraft}
          />
        </Space>
      </Modal>
    </>
  );
}

export default function MeasurementEntry({
  title,
  points,
  itemLabel,
  onComplete,
  showValidationLink,
  onFillPoint,
}: {
  title: string;
  points: MeasurementPoint[];
  itemLabel: string;
  onComplete: () => void;
  showValidationLink?: boolean;
  onFillPoint?: (name: string, reading: PointReading) => void;
}) {
  const { token } = theme.useToken();
  const [cursor, setCursor] = useState<number | null>(null);
  const firstInput = useRef<InputRef>(null);
  const entries = points.flatMap((point, pointIndex) =>
    onFillPoint
      ? [{ point, pointIndex, fields: point.fields }]
      : point.fields.map((field) => ({ point, pointIndex, fields: [field] })),
  );
  const firstIncomplete = entries.findIndex(({ fields }) =>
    fields.some(({ value }) => !hasEntryValue(value)),
  );
  const index = cursor ?? Math.max(0, firstIncomplete);
  const entry = entries[index];
  const next = entries[index + 1];
  const { completed, total } = measurementProgress(points);
  const finished = total > 0 && completed === total;

  if (!entry) return null;
  const { fields, point, pointIndex } = entry;
  const [field] = fields;
  const label =
    field.groupLabel && !field.label.startsWith(field.groupLabel)
      ? `${field.label} · ${field.groupLabel}`
      : field.label;
  const fillPoint = onFillPoint && fields.length > 1 ? onFillPoint : undefined;
  const trackGauge = point.trackGauge;

  const advance = (input?: HTMLInputElement) => {
    if (fields.some(({ value }) => !hasEntryValue(value))) {
      message.warning(
        onFillPoint ? '请填完当前测点的读数后继续。' : '请填写当前读数后继续。',
      );
      return;
    }
    input?.blur();
    if (next) {
      setCursor(index + 1);
      return;
    }
    if (!finished) {
      message.warning('还有未填项，已定位到第一项。');
      setCursor(firstIncomplete);
      return;
    }
    message.success('录入完成。');
    onComplete();
  };

  const nextGroup = next?.fields[0].groupLabel;
  const nextLabel = !next
    ? '录入完成'
    : !onFillPoint && nextGroup && nextGroup !== field.groupLabel
      ? `录入${nextGroup}`
      : onFillPoint
        ? '下一测点'
        : '下一项';

  return (
    <Card title={title} variant="borderless" style={{ marginBottom: 24 }}>
      <EntryProgress
        completed={completed}
        total={total}
        itemLabel={itemLabel}
      />
      <Space direction="vertical" style={{ width: '100%' }}>
        <Text strong>
          {onFillPoint ? `当前测点：${point.label}` : `当前录入：${label}`}（
          {pointIndex + 1}/{total}）
        </Text>
        <Row key={index} gutter={[12, 8]}>
          {fields.map((item, fieldIndex) => {
            const { headDeduction } = item;
            const inputValue = headDeduction
              ? headDeduction.measuredValue
              : item.value;
            const fieldLabel = headDeduction
              ? '实测值（mm）'
              : onFillPoint
                ? item.kind === 'height'
                  ? '水平高差（mm）'
                  : trackGauge?.legacyDeviation
                    ? '轨距偏差（mm）'
                    : trackGauge
                      ? '实际轨距（mm）'
                      : '测量值（mm）'
                : label;

            return (
              <Col
                key={item.groupLabel ?? item.label}
                xs={24}
                sm={fillPoint ? 12 : 24}
              >
                <Space direction="vertical" size={4} style={{ width: '100%' }}>
                  {onFillPoint && (
                    <Space wrap>
                      <Text>{fieldLabel}</Text>
                      {item.kind === 'height' && (
                        <SwapHeightButton
                          onSwap={() => {
                            const height = Number(item.value);
                            if (Number.isFinite(height) && height !== 0) {
                              setCursor(index);
                              item.onChange(String(-height));
                            }
                          }}
                        />
                      )}
                    </Space>
                  )}
                  <Input
                    ref={fieldIndex === 0 ? firstInput : undefined}
                    aria-label={fieldLabel}
                    value={inputValue ?? ''}
                    inputMode={headDeduction ? 'decimal' : undefined}
                    onChange={(event) => {
                      setCursor(index);
                      item.onChange(event.target.value);
                    }}
                    onPressEnter={(event) => advance(event.currentTarget)}
                    placeholder={`请输入${fieldLabel}的值`}
                    size="large"
                    style={measurementInputStyle}
                  />
                  {headDeduction && (
                    <Space
                      direction="vertical"
                      size={4}
                      style={{ width: '100%' }}
                    >
                      <Text>
                        {headDeduction.mm === undefined
                          ? '记录值（mm）'
                          : `记录值（扣除 ${headDeduction.mm} mm）`}
                      </Text>
                      <Flex
                        align="center"
                        gap={4}
                        style={measurementInputStyle}
                      >
                        <output aria-label="记录值（mm）">
                          <Text style={{ fontSize: token.fontSizeLG }}>
                            {hasEntryValue(item.value) ? item.value : '—'}
                          </Text>
                        </output>
                        <MeasurementHeadSettings
                          lengthMm={headDeduction.headLengthMm}
                          onSave={headDeduction.onSave}
                        />
                      </Flex>
                    </Space>
                  )}
                </Space>
              </Col>
            );
          })}
        </Row>
        <Flex gap={8} wrap="wrap">
          <div style={{ flex: '3 1 340px', minWidth: 0 }}>
            {fillPoint && trackGauge ? (
              <DeviceReadingButton
                kind="point"
                onFill={(reading) => {
                  setCursor(index);
                  fillPoint(point.name, reading);
                }}
              />
            ) : trackGauge || field.headDeduction ? (
              <DeviceReadingButton
                kind="gauge"
                onFill={(value) => {
                  setCursor(index);
                  if (trackGauge) trackGauge.onRead(value);
                  else field.onChange(value);
                }}
              />
            ) : (
              <DeviceReadingButton
                kind={field.kind}
                label={onFillPoint ? '读取测点' : undefined}
                onFill={(value) => {
                  setCursor(index);
                  field.onChange(value);
                }}
              />
            )}
          </div>
          <Flex gap={8} style={{ flex: '1 1 246px', minWidth: 0 }}>
            <Button
              aria-label="上一项"
              title="上一项"
              icon={<ArrowLeftOutlined />}
              style={{ ...navigationButtonStyle, flex: '0 0 44px' }}
              onClick={() => setCursor(index - 1)}
              disabled={index === 0}
            />
            <Button
              type="primary"
              icon={<RestOutlined />}
              style={navigationButtonStyle}
              onClick={() => {
                setCursor(index);
                if (fillPoint)
                  fillPoint(point.name, { distance: '', height: '' });
                else field.onChange('');
                firstInput.current?.focus();
              }}
              danger
            >
              清空
            </Button>
            <Button
              type="primary"
              icon={<ArrowRightOutlined />}
              style={navigationButtonStyle}
              onClick={() => advance()}
            >
              {nextLabel}
            </Button>
          </Flex>
        </Flex>
      </Space>
      {finished && (
        <Alert
          message="录入完成"
          type="success"
          showIcon
          style={{ marginTop: 20 }}
          action={
            showValidationLink && (
              <Button
                type="primary"
                onClick={() => history.push('/data/validate')}
              >
                前往校验
              </Button>
            )
          }
        />
      )}
    </Card>
  );
}

interface OtherDataCollectorProps {
  initialData?: Record<string, string>;
  onDataChange?: (data: Record<string, string>) => void;
}
export function OtherDataCollector({
  initialData = {},
  onDataChange,
}: OtherDataCollectorProps) {
  // 其他数据：不逐项，统一展示所有录入项
  // 特殊说明：otherColumnTypes 的 name 为空，这里使用 label 作为键保存数据，仅前端展示与存储
  const { getOtherColumnTypes } = columnTypesFactory();
  const items = getOtherColumnTypes();
  const [otherData, setOtherData] =
    useState<Record<string, string>>(initialData);

  const totalItems = items.length;
  const completedCount = items.filter((it) =>
    hasEntryValue(otherData[it.label]),
  ).length;

  const handleChange = (label: string, value: string) => {
    const next = { ...otherData, [label]: value };
    setOtherData(next);
    onDataChange?.(next);
  };

  const handleClearAll = () => {
    setOtherData({});
    onDataChange?.({});
    message.success('已清空其他数据录入内容');
  };

  return (
    <div style={{ maxWidth: '100%', overflowX: 'hidden' }}>
      <Card
        title="其他数据"
        bordered={false}
        style={{ marginBottom: 24, maxWidth: '100%' }}
      >
        <EntryProgress
          completed={completedCount}
          total={totalItems}
          itemLabel="项"
        />

        <Row gutter={[16, 16]}>
          {items.map((item) => (
            <Col
              key={item.label}
              xs={24}
              sm={24}
              md={24}
              lg={12}
              xl={12}
              xxl={8}
            >
              <Space direction="vertical" style={{ width: '100%' }}>
                <Text strong>{item.label}</Text>
                <Input.TextArea
                  value={otherData[item.label] ?? ''}
                  onChange={(e) => handleChange(item.label, e.target.value)}
                  placeholder={`请填写与“${item.label}”相关的情况说明、数值或备注`}
                  autoSize={{ minRows: 2, maxRows: 6 }}
                />
              </Space>
            </Col>
          ))}
        </Row>

        <Space style={{ marginTop: 16 }}>
          <Button onClick={handleClearAll} icon={<RestOutlined />} danger>
            清空全部
          </Button>
          <Button
            type="primary"
            onClick={() => message.success('已保存其他数据（本地状态）')}
          >
            保存
          </Button>
        </Space>
      </Card>
    </div>
  );
}
