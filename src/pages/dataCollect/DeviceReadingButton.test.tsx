/** @jsxRuntime automatic */
import { TextDecoder, TextEncoder } from 'node:util';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { Provider, useModel } from '@@/plugin-model';
import { Profiler } from 'react';
import { useTm003Session } from '@/models/tm003';
import { tm003Bluetooth } from '@/services/tm003/bluetooth';
import DeviceReadingButton, { SwapHeightButton } from './DeviceReadingButton';

jest.mock('@umijs/max', () => jest.requireActual('@@/plugin-model'));
jest.mock('@/services/tm003/nativeBluetooth', () => ({
  usesNativeTm003Bluetooth: () => false,
}));
jest.mock('@/services/tm003/bluetooth', () => ({
  tm003Bluetooth: { connect: jest.fn() },
  tm003BluetoothIssue: () => undefined,
}));

const models = { tm003: useTm003Session };

function Controls() {
  const model = useModel('tm003');
  return (
    <>
      <button onClick={() => void model.start()}>模拟连接</button>
      <button onClick={() => void model.send('Z', () => {})}>模拟归零</button>
      <output>{model.status}:{model.zero}:{model.latest?.seq}</output>
    </>
  );
}

it('updates live readouts without committing either action button on telemetry', async () => {
  if (typeof globalThis.TextDecoder === 'undefined') {
    Object.defineProperty(globalThis, 'TextDecoder', {
      configurable: true,
      value: TextDecoder,
    });
  }
  jest.useFakeTimers();
  try {
    let notify: ((bytes: Uint8Array) => void) | undefined;
    let drop: (() => void) | undefined;
    jest.mocked(tm003Bluetooth.connect).mockImplementation(async (onNotify, onDisconnect) => {
      notify = onNotify;
      drop = onDisconnect;
      return { writeRx: async () => {}, disconnect: async () => {} };
    });
    const encoder = new TextEncoder();
    const frame = (seq: number, tm: number, pitch: number) => {
      const data = {
        seq, tm, pitch, tmok: 1, roll: 0, yaw: 0, gpsok: 0,
        lat: 0, lon: 0, gtime: '', bat: 4, bpct: 100,
      };
      notify?.(encoder.encode(JSON.stringify(data) + '\n'));
    };
    const pointUpdates = jest.fn();
    const swapUpdates = jest.fn();
    const fill = jest.fn();
    render(
      <Provider models={models}>
        <Controls />
        <Profiler id="point" onRender={pointUpdates}>
          <DeviceReadingButton kind="point" onFill={fill} />
        </Profiler>
        <Profiler id="swap" onRender={swapUpdates}>
          <SwapHeightButton onSwap={() => {}} />
        </Profiler>
      </Provider>,
    );

    await act(async () => fireEvent.click(screen.getByText('模拟连接')));
    await act(async () => fireEvent.click(screen.getByText('模拟归零')));
    act(() => frame(1, 0, 0));
    expect(screen.getByText('connected:1:1')).toBeTruthy();
    pointUpdates.mockClear();
    swapUpdates.mockClear();

    for (let i = 0; i < 25; i++) {
      act(() => {
        jest.advanceTimersByTime(200);
        frame(i + 2, 1420 + i, i % 2 === 0 ? 2 : -1);
      });
    }
    expect(screen.getByText('connected:1:26')).toBeTruthy();
    expect(pointUpdates).not.toHaveBeenCalled();
    expect(swapUpdates).not.toHaveBeenCalled();
    const pointButton = screen.getByRole('button', { name: /读取测点$/ });
    const expectedHeight = 1444 * Math.tan((2 * Math.PI) / 180);
    fireEvent.click(pointButton);
    expect(fill).toHaveBeenLastCalledWith({
      distance: '1444.00',
      height: expectedHeight.toFixed(2),
    });

    fireEvent.click(screen.getByRole('button', { name: '切换上下股' }));
    fireEvent.click(pointButton);
    expect(fill).toHaveBeenLastCalledWith({
      distance: '1444.00',
      height: (-expectedHeight).toFixed(2),
    });

    act(() => jest.advanceTimersByTime(1800));
    fireEvent.click(pointButton);
    expect(fill).toHaveBeenCalledTimes(2);
    act(() => drop?.());
    expect(screen.getByText('idle:idle:')).toBeTruthy();
    await act(async () => fireEvent.click(screen.getByText('模拟连接')));
    act(() => frame(1, 1430, 1));
    fireEvent.click(pointButton);
    expect(fill).toHaveBeenCalledTimes(2);
  } finally {
    jest.useRealTimers();
  }
});
