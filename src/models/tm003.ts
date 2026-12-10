import { useCallback, useEffect, useRef, useState } from 'react';
import {
  tm003Bluetooth,
  tm003BluetoothIssue,
} from '@/services/tm003/bluetooth';
import {
  actualGaugeMm,
  displacementMm,
  type HeightCalibration,
  type MeasurementKind,
  type PitchCalibration,
  pitchDegrees,
  pitchHeightMm,
  railPointMm,
} from '@/services/tm003/measurement';
import { createTm003Mock } from '@/services/tm003/mock';
import {
  tm003NativeBluetooth,
  usesNativeTm003Bluetooth,
} from '@/services/tm003/nativeBluetooth';
import {
  type Tm003Connection,
  Tm003Decoder,
  type Tm003Reading,
  type Tm003TestCommand,
} from '@/services/tm003/protocol';

type Mode = 'mock' | 'bluetooth';
type ActiveSession = {
  controller: AbortController;
  connection?: Tm003Connection;
};
type ZeroRequest = {
  afterSeq: number;
  written: boolean;
  confirmedSeq?: number;
  onConfirmed?: () => void;
};
const initialReadings = {
  latest: null as Tm003Reading | null,
  count: 0,
  rejected: 0,
};
const FRAME_TIMEOUT_MS = 1800;

export function useTm003Session(defaultMode: Mode = 'bluetooth') {
  const [mode, setSelectedMode] = useState(defaultMode);
  const [status, setStatus] = useState<'idle' | 'connecting' | 'connected'>(
    'idle',
  );
  const [readings, setReadings] = useState(initialReadings);
  const [fresh, setFresh] = useState(false);
  const [error, setError] = useState('');
  const [zero, setZero] = useState<'idle' | 'pending' | 'unconfirmed' | number>(
    'idle',
  );
  const [measurementReady, setMeasurementReady] = useState(false);
  const zeroRequest = useRef<ZeroRequest | null>(null);
  const [calibrations, setCalibrations] = useState<{
    height?: HeightCalibration;
    pitch?: PitchCalibration;
  }>({});
  const [heightSign, setHeightSign] = useState<1 | -1>(1);
  const active = useRef<ActiveSession | null>(null);
  const sample = useRef<{ reading: Tm003Reading; time: number } | null>(null);
  const mock = useRef<ReturnType<typeof createTm003Mock> | null>(null);

  const close = () => {
    const session = active.current;
    active.current = null;
    sample.current = null;
    zeroRequest.current = null;
    session?.controller.abort();
    void session?.connection?.disconnect().catch(() => {});
  };
  useEffect(() => close, []);

  useEffect(() => {
    if (!readings.latest) return;
    const timer = window.setTimeout(() => setFresh(false), FRAME_TIMEOUT_MS);
    return () => window.clearTimeout(timer);
  }, [readings.latest]);

  useEffect(() => {
    if (zero !== 'pending') return;
    const timer = window.setTimeout(() => {
      zeroRequest.current = null;
      setZero('unconfirmed');
    }, 4000);
    return () => window.clearTimeout(timer);
  }, [zero]);

  const disconnect = () => {
    close();
    setStatus('idle');
    setReadings(initialReadings);
    setFresh(false);
    setZero('idle');
    setMeasurementReady(false);
    setCalibrations({});
  };

  const confirmZero = (request: ZeroRequest) => {
    if (
      zeroRequest.current !== request ||
      !request.written ||
      request.confirmedSeq === undefined
    )
      return;
    zeroRequest.current = null;
    setZero(request.confirmedSeq);
    if (request.onConfirmed) {
      setMeasurementReady(true);
      request.onConfirmed();
    }
  };

  const setMode = (next: Mode) => {
    if (next === mode) return;
    disconnect();
    setError('');
    setSelectedMode(next);
  };

  const start = async () => {
    if (active.current) return;
    if (mode === 'mock')
      mock.current ??= createTm003Mock(undefined, undefined, {
        gaugeFromZero: true,
      });
    const transport =
      mode === 'mock'
        ? mock.current
        : usesNativeTm003Bluetooth()
          ? tm003NativeBluetooth
          : tm003Bluetooth;
    if (!transport) return;
    const session: ActiveSession = { controller: new AbortController() };
    active.current = session;
    const decoder = new Tm003Decoder();
    setStatus('connecting');
    setError('');
    try {
      const connection = await transport.connect(
        (bytes) => {
          if (active.current !== session) return;
          const { readings: frames, rejected } = decoder.push(bytes);
          const latest = frames.at(-1);
          if (latest) {
            sample.current = { reading: latest, time: performance.now() };
            setFresh(true);
          }
          if (latest || rejected) {
            setReadings((previous) => ({
              latest: latest ?? previous.latest,
              count: previous.count + frames.length,
              rejected: previous.rejected + rejected,
            }));
          }
          const request = zeroRequest.current;
          if (request && request.confirmedSeq === undefined) {
            const zeroed = frames.find(
              (frame) =>
                frame.seq > request.afterSeq &&
                frame.tmok === 1 &&
                frame.tm === 0,
            );
            if (zeroed) {
              request.confirmedSeq = zeroed.seq;
              confirmZero(request);
            }
          }
        },
        () => {
          if (active.current !== session) return;
          disconnect();
          setError('蓝牙已断开，请重新连接设备。');
        },
        session.controller.signal,
      );
      if (active.current !== session) {
        await connection.disconnect();
        return;
      }
      session.connection = connection;
      setStatus('connected');
    } catch (failure) {
      if (active.current !== session) return;
      disconnect();
      setError(
        failure instanceof Error ? failure.message : '设备连接失败，请重试。',
      );
    }
  };

  const resetCalibration = (kind: 'height' | 'pitch') => {
    setCalibrations((previous) =>
      kind === 'pitch'
        ? { ...previous, pitch: undefined, height: undefined }
        : { ...previous, [kind]: undefined },
    );
  };

  const send = async (
    command: 'Z' | Tm003TestCommand,
    onConfirmed?: () => void,
  ) => {
    const connection = active.current?.connection;
    if (!connection) return;
    if (command !== 'Z' && (!fresh || !sample.current?.reading.test)) return;
    const request =
      command === 'Z'
        ? {
            afterSeq: sample.current?.reading.seq ?? -1,
            written: false,
            onConfirmed,
          }
        : null;
    if (request) {
      if (zeroRequest.current) return;
      zeroRequest.current = request;
      setMeasurementReady(false);
      setZero('pending');
    }
    setError('');
    try {
      await connection.writeRx(Uint8Array.of(command.charCodeAt(0)));
      if (request && active.current?.connection === connection) {
        request.written = true;
        confirmZero(request);
      }
    } catch {
      if (active.current?.connection !== connection) return;
      if (request && zeroRequest.current !== request) return;
      if (request) {
        zeroRequest.current = null;
        setZero('idle');
      }
      setError(
        command === 'Z'
          ? '清零指令发送失败，请重试。'
          : '联调指令发送失败，请重试。',
      );
    }
  };

  const latest = status === 'connected' && fresh ? readings.latest : null;
  const freshReading = useCallback(() => {
    const frame = sample.current;
    if (
      status !== 'connected' ||
      !frame ||
      performance.now() - frame.time >= FRAME_TIMEOUT_MS
    )
      return null;
    return frame.reading;
  }, [status]);

  const calibratedReading = useCallback(
    (kind: MeasurementKind, reading: Tm003Reading | null) => {
      if (kind === 'distance' && zero === 'pending') return null;
      if (kind === 'distance') return displacementMm(reading);
      const height = pitchHeightMm(
        reading,
        measurementReady ? actualGaugeMm(reading) : null,
        calibrations.height,
        calibrations.pitch,
      );
      return height === null ? null : height * heightSign;
    },
    [zero, measurementReady, calibrations, heightSign],
  );

  // Stable between telemetry updates; take the latest frame only on click.
  const captureMm = useCallback(
    (kind: MeasurementKind) => calibratedReading(kind, freshReading()),
    [calibratedReading, freshReading],
  );
  const capturePointMm = useCallback(
    (withHeight = true) => {
      if (zeroRequest.current || !measurementReady) return null;
      const reading = freshReading();
      if (!withHeight) {
        const distance = actualGaugeMm(reading);
        return distance === null ? null : { distance, height: null };
      }
      const point = railPointMm(reading, calibrations.height, calibrations.pitch);
      return point === null
        ? null
        : { ...point, height: point.height * heightSign };
    },
    [measurementReady, freshReading, calibrations, heightSign],
  );
  const swapHeightSign = useCallback(
    () => setHeightSign((sign) => (sign === 1 ? -1 : 1)),
    [],
  );

  const calibrate = (kind: 'height' | 'pitch', reference: number) => {
    if (zero === 'pending' || !Number.isFinite(reference)) return false;
    const reading = freshReading();
    if (kind === 'pitch') {
      const measuredDeg = pitchDegrees(reading);
      if (measuredDeg === null || Math.abs(reference) >= 90) return false;
      setCalibrations((previous) => ({
        ...previous,
        pitch: { measuredDeg, referenceDeg: reference },
        height: undefined,
      }));
    } else {
      const spanMm = measurementReady ? actualGaugeMm(reading) : null;
      const measuredMm = pitchHeightMm(
        reading,
        spanMm,
        undefined,
        calibrations.pitch,
      );
      if (measuredMm === null || spanMm === null) return false;
      setCalibrations((previous) => ({
        ...previous,
        height: {
          measuredMm,
          referenceMm: reference * heightSign,
          spanMm,
        },
      }));
    }
    return true;
  };

  return {
    mode,
    setMode,
    status,
    readings,
    latest,
    zero,
    measurementReady,
    error,
    start,
    disconnect,
    send,
    bluetoothIssue:
      mode === 'bluetooth' && !usesNativeTm003Bluetooth()
        ? tm003BluetoothIssue()
        : undefined,
    heightSign,
    swapHeightSign,
    calibrations,
    calibrate,
    resetCalibration,
    captureMm,
    capturePointMm,
    gaugeMm: measurementReady ? actualGaugeMm(latest) : null,
    heightMm: calibratedReading('height', latest),
    pitchDeg: pitchDegrees(latest, calibrations.pitch),
  };
}

export type Tm003Session = ReturnType<typeof useTm003Session>;

export default function useTm003Model() {
  return useTm003Session();
}
