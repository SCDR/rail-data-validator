import { PageContainer } from '@ant-design/pro-components';
import { useModel } from '@umijs/max';
import { Button, message, Space, Steps } from 'antd';
import React, { useEffect, useRef, useState } from 'react';
import ComplianceNotice from '@/components/ComplianceNotice';
import DeviceReadouts from './DeviceReadouts';
import type { ColumnType } from '@/components/Validation/types';
import MeasurementEntry, { OtherDataCollector } from './dataCollector';
import type { PointReading } from './DeviceReadingButton';
import {
  DEFAULT_MEASUREMENT_HEAD_LENGTH_MM,
  deductMeasurementHeads,
  hasEntryValue,
  makeMeasurementPoints,
  measurementHeadCount,
  measurementProgress,
} from './measurementEntry';
import { CSSTransition, SwitchTransition } from 'react-transition-group';

const HEAD_LENGTH_KEY = 'dataCollect.measurementHeadLengthMm';

const DataCollectorPage: React.FC = () => {
  const [tm003Open, setTm003Open] = useState(false);
  const guideDeviceConnection = useModel(
    'tm003',
    ({ status }) => status === 'idle',
  );
  const [headLengthMm, setHeadLengthMm] = useState(() => {
    try {
      const stored = window.localStorage.getItem(HEAD_LENGTH_KEY);
      const length = Number(stored);
      if (stored?.trim() && Number.isFinite(length * 2) && length >= 0) {
        return length;
      }
    } catch {
      // 读取不到本机设置时使用默认长度。
    }
    return DEFAULT_MEASUREMENT_HEAD_LENGTH_MM;
  });
  // 简单值清洗：去除前后空格、限制长度、防止注入
  const sanitizeValue = (val: any) => {
    try {
      if (typeof val !== 'string' && !Number.isFinite(val)) return '';
      const trimmed = String(val).trim();
      if (trimmed.length > 100) return trimmed.slice(0, 100);
      if (/[<>]/.test(trimmed)) return trimmed.replace(/[<>]/g, '');
      return trimmed;
    } catch {
      return '';
    }
  };

  const {
    getStraightGaugeColumnTypes,
    getStraightHorizontalColumnTypes,
    getCurvedGaugeColumnTypes,
    getCurvedHorizontalColumnTypes,
    // new column types
    getOffsetColumnTypes,
    getStraightReducedValueOfSwitchRailColumnTypes,
    getCurvedReducedValueOfSwitchRailColumnTypes,
    getStraightGuardRailFlangeGrooveColumnTypes,
    getCurvedGuardRailFlangeGrooveColumnTypes,
    getOtherColumnTypes,
  } = useModel('columnTypes');
  const straightGaugeColumnTypes = getStraightGaugeColumnTypes();
  const straightHorizontalColumnTypes = getStraightHorizontalColumnTypes();
  const curvedGaugeColumnTypes = getCurvedGaugeColumnTypes();
  const curvedHorizontalColumnTypes = getCurvedHorizontalColumnTypes();
  const offsetColumnTypes = getOffsetColumnTypes();
  const straightReducedColumns =
    getStraightReducedValueOfSwitchRailColumnTypes();
  const curvedReducedColumns = getCurvedReducedValueOfSwitchRailColumnTypes();
  const straightGuardColumns = getStraightGuardRailFlangeGrooveColumnTypes();
  const curvedGuardColumns = getCurvedGuardRailFlangeGrooveColumnTypes();
  const otherColumns = getOtherColumnTypes();

  interface FormData {
    actualGaugeColumns: string[];
    measuredWithHeads?: Record<string, { value: string; deductionMm: number }>;
    gauge: {
      [key: string]: string | undefined;
    };
    horizontal: {
      [key: string]: string | undefined;
    };
  }

  const [straightRailFormData, setStraightRailFormData] = useState<FormData>(
    () => {
      const initGaugeValues: { [key: string]: string | undefined } = {};
      const initHorizontalValues: { [key: string]: string | undefined } = {};
      straightGaugeColumnTypes.forEach((col) => {
        if (!col.hidden) {
          initGaugeValues[col.name] = undefined;
        }
      });
      straightHorizontalColumnTypes.forEach((col) => {
        if (!col.hidden) {
          initHorizontalValues[col.name] = undefined;
        }
      });
      console.log(
        'init straightRailFormData: ',
        initGaugeValues,
        initHorizontalValues,
      );

      return {
        actualGaugeColumns: [],
        gauge: initGaugeValues,
        horizontal: initHorizontalValues,
      };
    },
  );

  const [curvedRailFormData, setCurvedRailFormData] = useState<FormData>(() => {
    const initGaugeValues: { [key: string]: string | undefined } = {};
    const initHorizontalValues: { [key: string]: string | undefined } = {};
    curvedGaugeColumnTypes.forEach((col) => {
      if (!col.hidden) {
        initGaugeValues[col.name] = undefined;
      }
    });
    curvedHorizontalColumnTypes.forEach((col) => {
      if (!col.hidden) {
        initHorizontalValues[col.name] = undefined;
      }
    });
    console.log(
      'init curvedRailFormData: ',
      initGaugeValues,
      initHorizontalValues,
    );

    return {
      actualGaugeColumns: [],
      gauge: initGaugeValues,
      horizontal: initHorizontalValues,
    };
  });

  // New step states
  const [offsetFormData, setOffsetFormData] = useState<
    Record<string, string | number | undefined>
  >(() => {
    const init: Record<string, string | number | undefined> = {};
    offsetColumnTypes.forEach((col) => {
      if (!col.hidden) init[col.name] = undefined;
    });
    return init;
  });

  const [straightReducedFormData, setStraightReducedFormData] = useState<
    Record<string, string | number | undefined>
  >(() => {
    const init: Record<string, string | number | undefined> = {};
    straightReducedColumns.forEach((col) => {
      if (!col.hidden) init[col.name] = undefined;
    });
    return init;
  });
  const [curvedReducedFormData, setCurvedReducedFormData] = useState<
    Record<string, string | number | undefined>
  >(() => {
    const init: Record<string, string | number | undefined> = {};
    curvedReducedColumns.forEach((col) => {
      if (!col.hidden) init[col.name] = undefined;
    });
    return init;
  });

  const [straightGuardFormData, setStraightGuardFormData] = useState<
    Record<string, string | number | undefined>
  >(() => {
    const init: Record<string, string | number | undefined> = {};
    straightGuardColumns.forEach((col) => {
      if (!col.hidden) init[col.name] = undefined;
    });
    return init;
  });
  const [curvedGuardFormData, setCurvedGuardFormData] = useState<
    Record<string, string | number | undefined>
  >(() => {
    const init: Record<string, string | number | undefined> = {};
    curvedGuardColumns.forEach((col) => {
      if (!col.hidden) init[col.name] = undefined;
    });
    return init;
  });

  const [otherFormData, setOtherFormData] = useState<Record<string, string>>(
    () => {
      const init: Record<string, string> = {};
      otherColumns.forEach((col) => {
        if (!col.hidden) init[col.label] = '';
      });
      return init;
    },
  );

  const {
    setStraightGauge,
    setStraightHorizontal,
    setCurvedGauge,
    setCurvedHorizontal,
    getStraightGauge,
    getStraightHorizontal,
    getCurvedGauge,
    getCurvedHorizontal,
    // new getters/setters
    setOffsetData,
    getOffsetData,
    setStraightReducedValue,
    getStraightReducedValue,
    setCurvedReducedValue,
    getCurvedReducedValue,
    setStraightGuardRailFlangeGroove,
    getStraightGuardRailFlangeGroove,
    setCurvedGuardRailFlangeGroove,
    getCurvedGuardRailFlangeGroove,
    setOtherData,
    getOtherData,
    setStepStatus: setPersistedStepStatus,
    getActualGaugeColumns,
  } = useModel('collectorData');

  // 从 model 载入已保存数据
  useEffect(() => {
    try {
      const actualGaugeColumns = getActualGaugeColumns();
      const sg = getStraightGauge();
      const sh = getStraightHorizontal();
      const cg = getCurvedGauge();
      const ch = getCurvedHorizontal();
      const od = getOffsetData();
      const sRed = getStraightReducedValue();
      const cRed = getCurvedReducedValue();
      const sGuard = getStraightGuardRailFlangeGroove();
      const cGuard = getCurvedGuardRailFlangeGroove();
      const other = getOtherData();

      if (sg) {
        const parsed = JSON.parse(sg) as Record<string, string>;
        setStraightRailFormData((prev) => ({
          ...prev,
          actualGaugeColumns: actualGaugeColumns.straight,
          gauge: Object.fromEntries(
            Object.entries(parsed).map(([k, v]) => [k, sanitizeValue(v)]),
          ),
        }));
      }
      if (sh) {
        const parsed = JSON.parse(sh) as Record<string, string>;
        setStraightRailFormData((prev) => ({
          ...prev,
          horizontal: Object.fromEntries(
            Object.entries(parsed).map(([k, v]) => [k, sanitizeValue(v)]),
          ),
        }));
      }
      if (cg) {
        const parsed = JSON.parse(cg) as Record<string, string>;
        setCurvedRailFormData((prev) => ({
          ...prev,
          actualGaugeColumns: actualGaugeColumns.curved,
          gauge: Object.fromEntries(
            Object.entries(parsed).map(([k, v]) => [k, sanitizeValue(v)]),
          ),
        }));
      }
      if (ch) {
        const parsed = JSON.parse(ch) as Record<string, string>;
        setCurvedRailFormData((prev) => ({
          ...prev,
          horizontal: Object.fromEntries(
            Object.entries(parsed).map(([k, v]) => [k, sanitizeValue(v)]),
          ),
        }));
      }
      if (od) {
        const parsed = JSON.parse(od) as Record<
          string,
          string | number | undefined
        >;
        setOffsetFormData(
          Object.fromEntries(
            Object.entries(parsed).map(([k, v]) => [
              k,
              typeof v === 'string' ? sanitizeValue(v) : v,
            ]),
          ),
        );
      }
      if (sRed) {
        const parsed = JSON.parse(sRed) as Record<
          string,
          string | number | undefined
        >;
        setStraightReducedFormData(
          Object.fromEntries(
            Object.entries(parsed).map(([k, v]) => [
              k,
              typeof v === 'string' ? sanitizeValue(v) : v,
            ]),
          ),
        );
      }
      if (cRed) {
        const parsed = JSON.parse(cRed) as Record<
          string,
          string | number | undefined
        >;
        setCurvedReducedFormData(
          Object.fromEntries(
            Object.entries(parsed).map(([k, v]) => [
              k,
              typeof v === 'string' ? sanitizeValue(v) : v,
            ]),
          ),
        );
      }
      if (sGuard) {
        const parsed = JSON.parse(sGuard) as Record<
          string,
          string | number | undefined
        >;
        setStraightGuardFormData(
          Object.fromEntries(
            Object.entries(parsed).map(([k, v]) => [
              k,
              typeof v === 'string' ? sanitizeValue(v) : v,
            ]),
          ),
        );
      }
      if (cGuard) {
        const parsed = JSON.parse(cGuard) as Record<
          string,
          string | number | undefined
        >;
        setCurvedGuardFormData(
          Object.fromEntries(
            Object.entries(parsed).map(([k, v]) => [
              k,
              typeof v === 'string' ? sanitizeValue(v) : v,
            ]),
          ),
        );
      }
      if (other) {
        const parsed = JSON.parse(other) as Record<string, string>;
        setOtherFormData(
          Object.fromEntries(
            Object.entries(parsed).map(([k, v]) => [k, sanitizeValue(v)]),
          ),
        );
      }
    } catch (e) {
      message.error('会话数据加载失败');
      console.error(e);
    }
  }, []);

  // Debounced save timers
  const offsetTimer = useRef<number>(undefined);
  const straightReducedTimer = useRef<number>(undefined);
  const curvedReducedTimer = useRef<number>(undefined);
  const straightGuardTimer = useRef<number>(undefined);
  const curvedGuardTimer = useRef<number>(undefined);
  const otherTimer = useRef<number>(undefined);

  // 保存到 model（带500ms防抖）
  useEffect(() => {
    if (offsetTimer.current) window.clearTimeout(offsetTimer.current);
    offsetTimer.current = window.setTimeout(() => {
      try {
        setOffsetData(offsetFormData || {});
      } catch (e) {
        message.error('支距数据保存失败');
        console.error(e);
      }
    }, 500);
    return () => {
      if (offsetTimer.current) window.clearTimeout(offsetTimer.current);
    };
  }, [offsetFormData]);

  useEffect(() => {
    if (straightReducedTimer.current)
      window.clearTimeout(straightReducedTimer.current);
    straightReducedTimer.current = window.setTimeout(() => {
      try {
        setStraightReducedValue(straightReducedFormData || {});
      } catch (e) {
        message.error('直轨尖轨降低值保存失败');
        console.error(e);
      }
    }, 500);
    return () => {
      if (straightReducedTimer.current)
        window.clearTimeout(straightReducedTimer.current);
    };
  }, [straightReducedFormData]);

  useEffect(() => {
    if (curvedReducedTimer.current)
      window.clearTimeout(curvedReducedTimer.current);
    curvedReducedTimer.current = window.setTimeout(() => {
      try {
        setCurvedReducedValue(curvedReducedFormData || {});
      } catch (e) {
        message.error('曲轨尖轨降低值保存失败');
        console.error(e);
      }
    }, 500);
    return () => {
      if (curvedReducedTimer.current)
        window.clearTimeout(curvedReducedTimer.current);
    };
  }, [curvedReducedFormData]);

  useEffect(() => {
    if (straightGuardTimer.current)
      window.clearTimeout(straightGuardTimer.current);
    straightGuardTimer.current = window.setTimeout(() => {
      try {
        setStraightGuardRailFlangeGroove(straightGuardFormData || {});
      } catch (e) {
        message.error('直轨护轨轮缘槽保存失败');
        console.error(e);
      }
    }, 500);
    return () => {
      if (straightGuardTimer.current)
        window.clearTimeout(straightGuardTimer.current);
    };
  }, [straightGuardFormData]);

  useEffect(() => {
    if (curvedGuardTimer.current) window.clearTimeout(curvedGuardTimer.current);
    curvedGuardTimer.current = window.setTimeout(() => {
      try {
        setCurvedGuardRailFlangeGroove(curvedGuardFormData || {});
      } catch (e) {
        message.error('曲轨护轨轮缘槽保存失败');
        console.error(e);
      }
    }, 500);
    return () => {
      if (curvedGuardTimer.current)
        window.clearTimeout(curvedGuardTimer.current);
    };
  }, [curvedGuardFormData]);

  useEffect(() => {
    setStraightGauge(
      straightRailFormData.gauge,
      straightRailFormData.actualGaugeColumns,
    );
    setStraightHorizontal(straightRailFormData.horizontal);
  }, [straightRailFormData, setStraightGauge, setStraightHorizontal]);

  useEffect(() => {
    setCurvedGauge(
      curvedRailFormData.gauge,
      curvedRailFormData.actualGaugeColumns,
    );
    setCurvedHorizontal(curvedRailFormData.horizontal);
  }, [curvedRailFormData, setCurvedGauge, setCurvedHorizontal]);

  useEffect(() => {
    if (otherTimer.current) window.clearTimeout(otherTimer.current);
    otherTimer.current = window.setTimeout(() => {
      try {
        setOtherData(otherFormData || {});
      } catch (e) {
        message.error('其他数据保存失败');
        console.error(e);
      }
    }, 500);
    return () => {
      if (otherTimer.current) window.clearTimeout(otherTimer.current);
    };
  }, [otherFormData]);

  const [currentStep, setCurrentStep] = useState(0);
  const [stepTransitionDirection, setStepTransitionDirection] = useState<
    'next' | 'prev'
  >('next');
  const stepTransitionRef = useRef<HTMLDivElement>(null);

  const actualGaugeFields = (previous: FormData, name: string) =>
    previous.actualGaugeColumns.includes(name)
      ? previous.actualGaugeColumns
      : [...previous.actualGaugeColumns, name];

  const railPoints = (
    data: FormData,
    setData: React.Dispatch<React.SetStateAction<FormData>>,
    gauge: ColumnType[],
    horizontal: ColumnType[],
  ) =>
    makeMeasurementPoints([
      {
        columns: gauge,
        values: data.gauge,
        label: '轨距',
        onChange: (name, value) => {
          setData((previous) => ({
            ...previous,
            gauge: { ...previous.gauge, [name]: sanitizeValue(value) },
            actualGaugeColumns: !hasEntryValue(previous.gauge[name])
              ? actualGaugeFields(previous, name)
              : previous.actualGaugeColumns,
          }));
        },
      },
      {
        columns: horizontal,
        values: data.horizontal,
        label: '水平',
        kind: 'height',
        onChange: (name, value) => {
          setData((previous) => ({
            ...previous,
            horizontal: {
              ...previous.horizontal,
              [name]: sanitizeValue(value),
            },
          }));
        },
      },
    ]).map((point) => {
      const name = point.name;
      const headCount = measurementHeadCount(name);
      if (headCount) {
        const measurement = data.measuredWithHeads?.[name];
        const applyDeduction = (value: string, length: number) => {
          const measured = sanitizeValue(value);
          const deductionMm = length * headCount;
          setData((previous) => ({
            ...previous,
            measuredWithHeads: {
              ...previous.measuredWithHeads,
              [name]: { value: measured, deductionMm },
            },
            gauge: {
              ...previous.gauge,
              [name]: deductMeasurementHeads(measured, deductionMm),
            },
          }));
        };
        return {
          ...point,
          fields: point.fields.map((field) =>
            field.groupLabel === '轨距'
              ? {
                  ...field,
                  onChange: (value: string) =>
                    applyDeduction(value, headLengthMm),
                  headDeduction: {
                    mm:
                      measurement?.deductionMm ??
                      (hasEntryValue(field.value)
                        ? undefined
                        : headLengthMm * headCount),
                    measuredValue: measurement?.value,
                    headLengthMm,
                    onSave: (length: number) => {
                      try {
                        window.localStorage.setItem(
                          HEAD_LENGTH_KEY,
                          String(length),
                        );
                      } catch {
                        return false;
                      }
                      setHeadLengthMm(length);
                      if (measurement)
                        applyDeduction(measurement.value, length);
                      return true;
                    },
                  },
                }
              : field,
          ),
        };
      }
      return {
        ...point,
        trackGauge: {
          legacyDeviation:
            hasEntryValue(data.gauge[point.name]) &&
            !data.actualGaugeColumns.includes(point.name),
          onRead: (value: string) => {
            setData((previous) => ({
              ...previous,
              gauge: { ...previous.gauge, [point.name]: value },
              actualGaugeColumns: actualGaugeFields(previous, point.name),
            }));
          },
        },
      };
    });

  const fillRailPoint =
    (setData: React.Dispatch<React.SetStateAction<FormData>>) =>
    (name: string, { distance, height }: PointReading) =>
      setData((previous) => ({
        ...previous,
        gauge: { ...previous.gauge, [name]: distance },
        actualGaugeColumns: actualGaugeFields(previous, name),
        horizontal: { ...previous.horizontal, [name]: height },
      }));

  const changeValue =
    (
      setData: React.Dispatch<
        React.SetStateAction<Record<string, string | number | undefined>>
      >,
    ) =>
    (name: string, value: string) =>
      setData((previous) => ({ ...previous, [name]: value }));

  const measurementSteps = [
    {
      title: '直轨数据',
      entryTitle: '轨道数据逐项录入',
      itemLabel: '个测点',
      showValidationLink: true,
      onFillPoint: fillRailPoint(setStraightRailFormData),
      points: railPoints(
        straightRailFormData,
        setStraightRailFormData,
        straightGaugeColumnTypes,
        straightHorizontalColumnTypes,
      ),
    },
    {
      title: '曲轨数据',
      entryTitle: '轨道数据逐项录入',
      itemLabel: '个测点',
      showValidationLink: true,
      onFillPoint: fillRailPoint(setCurvedRailFormData),
      points: railPoints(
        curvedRailFormData,
        setCurvedRailFormData,
        curvedGaugeColumnTypes,
        curvedHorizontalColumnTypes,
      ),
    },
    {
      title: '支距数据',
      entryTitle: '支距数据逐项录入',
      itemLabel: '项',
      points: makeMeasurementPoints([
        {
          columns: offsetColumnTypes,
          values: offsetFormData,
          onChange: changeValue(setOffsetFormData),
        },
      ]),
    },
    {
      title: '尖轨降低值',
      entryTitle: '尖轨降低值逐项录入',
      itemLabel: '项',
      points: makeMeasurementPoints(
        [
          {
            columns: straightReducedColumns,
            values: straightReducedFormData,
            onChange: changeValue(setStraightReducedFormData),
            label: '直轨',
          },
          {
            columns: curvedReducedColumns,
            values: curvedReducedFormData,
            onChange: changeValue(setCurvedReducedFormData),
            label: '曲轨',
          },
        ],
        'byGroup',
      ),
    },
    {
      title: '护轨轮缘槽',
      entryTitle: '护轨轮缘槽逐项录入',
      itemLabel: '项',
      points: makeMeasurementPoints(
        [
          {
            columns: straightGuardColumns,
            values: straightGuardFormData,
            onChange: changeValue(setStraightGuardFormData),
            label: '直轨',
          },
          {
            columns: curvedGuardColumns,
            values: curvedGuardFormData,
            onChange: changeValue(setCurvedGuardFormData),
            label: '曲轨',
          },
        ],
        'byGroup',
      ),
    },
  ];

  const completionStatus = ({
    total,
    completed,
    started,
  }: ReturnType<typeof measurementProgress>): 'finish' | 'process' | 'wait' =>
    total > 0 && total === completed ? 'finish' : started ? 'process' : 'wait';
  const [
    straightStatus,
    curvedStatus,
    offsetStatus,
    reducedStatus,
    guardStatus,
  ] = measurementSteps.map(({ points }) =>
    completionStatus(measurementProgress(points)),
  );
  const otherCompleted = otherColumns.filter((column) =>
    hasEntryValue(otherFormData[column.label]),
  ).length;
  const otherStatus = completionStatus({
    total: otherColumns.length,
    completed: otherCompleted,
    started: otherCompleted > 0,
  });

  useEffect(() => {
    setPersistedStepStatus([
      straightStatus,
      curvedStatus,
      offsetStatus,
      reducedStatus,
      guardStatus,
      otherStatus,
    ]);
  }, [
    setPersistedStepStatus,
    straightStatus,
    curvedStatus,
    offsetStatus,
    reducedStatus,
    guardStatus,
    otherStatus,
  ]);

  const activeMeasurement = measurementSteps[currentStep];
  const steps = [
    straightStatus,
    curvedStatus,
    offsetStatus,
    reducedStatus,
    guardStatus,
    otherStatus,
  ];
  const onStepChange = (value: number) => {
    setStepTransitionDirection(value > currentStep ? 'next' : 'prev');
    setCurrentStep(value);
  };

  return (
    <PageContainer
      extra={[
        <Button
          key="tm003"
          className={
            guideDeviceConnection && !tm003Open
              ? 'collection-action-guide'
              : undefined
          }
          onClick={() => setTm003Open(true)}
        >
          TM003 设备
        </Button>,
      ]}
    >
      <Space direction="vertical" size="middle" style={{ width: '100%' }}>
        <ComplianceNotice style={{ marginTop: 12 }} />
        <DeviceReadouts open={tm003Open} onClose={() => setTm003Open(false)} />
        <Steps
          type="navigation"
          direction="horizontal"
          size="small"
          current={currentStep}
          onChange={onStepChange}
          style={{ width: '100%', textAlign: 'left' }}
          items={[...measurementSteps.map(({ title }) => title), '其他'].map(
            (title, index) => ({
              title,
              status:
                currentStep === index && steps[index] === 'wait'
                  ? 'process'
                  : steps[index],
            }),
          )}
        />

        <SwitchTransition mode="out-in">
          <CSSTransition
            nodeRef={stepTransitionRef}
            key={currentStep}
            timeout={300}
            onExit={() => stepTransitionRef.current?.setAttribute('inert', '')}
            classNames={
              stepTransitionDirection === 'next'
                ? 'step-transition-next'
                : 'step-transition-prev'
            }
          >
            <div ref={stepTransitionRef} style={{ width: '100%' }}>
              {activeMeasurement ? (
                <MeasurementEntry
                  title={activeMeasurement.entryTitle}
                  points={activeMeasurement.points}
                  itemLabel={activeMeasurement.itemLabel}
                  showValidationLink={activeMeasurement.showValidationLink}
                  onFillPoint={activeMeasurement.onFillPoint}
                  onComplete={() => onStepChange(currentStep + 1)}
                />
              ) : (
                <OtherDataCollector
                  initialData={otherFormData}
                  onDataChange={setOtherFormData}
                />
              )}
            </div>
          </CSSTransition>
        </SwitchTransition>

        <style>{`
                  .step-transition-next-enter {
                    opacity: 0;
                    transform: translateX(20px);
                  }
                  .step-transition-next-enter-active {
                    opacity: 1;
                    transform: translateX(0);
                    transition: opacity 300ms, transform 300ms ease-in-out;
                  }
                  .step-transition-next-exit {
                    opacity: 1;
                    transform: translateX(0);
                  }
                  .step-transition-next-exit-active {
                    opacity: 0;
                    transform: translateX(-20px);
                    transition: opacity 300ms, transform 300ms ease-in-out;
                  }

                  .step-transition-prev-enter {
                    opacity: 0;
                    transform: translateX(-20px);
                  }
                  .step-transition-prev-enter-active {
                    opacity: 1;
                    transform: translateX(0);
                    transition: opacity 300ms, transform 300ms ease-in-out;
                  }
                  .step-transition-prev-exit {
                    opacity: 1;
                    transform: translateX(0);
                  }
                  .step-transition-prev-exit-active {
                    opacity: 0;
                    transform: translateX(20px);
                    transition: opacity 300ms, transform 300ms ease-in-out;
                  }
                `}</style>
      </Space>
    </PageContainer>
  );
};

export default DataCollectorPage;
