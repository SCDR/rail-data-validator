import {
  checkPermissions,
  connect,
  getAdapterState,
  startScan,
  stopScan,
} from '@mnlphlp/plugin-blec';
import { tm003NativeBluetooth } from './nativeBluetooth';
import { tm003Gatt } from './protocol';

jest.mock('@mnlphlp/plugin-blec', () => ({
  checkPermissions: jest.fn(),
  connect: jest.fn(),
  getAdapterState: jest.fn(),
  startScan: jest.fn(),
  stopScan: jest.fn(),
}));
jest.mock('@tauri-apps/api/core', () => ({ isTauri: jest.fn() }));

const gauge = {
  address: 'gauge-address',
  name: tm003Gatt.name,
  rssi: -50,
  isConnected: false,
  isBonded: false,
  services: [tm003Gatt.service],
  manufacturerData: {},
  serviceData: {},
};

beforeEach(() => {
  jest.resetAllMocks();
  jest.mocked(checkPermissions).mockResolvedValue(true);
  jest.mocked(getAdapterState).mockResolvedValue('On');
  jest.mocked(stopScan).mockResolvedValue();
});

it('connects to TM003, forwards raw notifications and writes to the NUS RX', async () => {
  const send = jest.fn();
  const disconnect = jest.fn();
  const subscribe = jest.fn(async (_tx, _service, notify) => notify([1, 2]));
  jest.mocked(startScan).mockImplementation(async (found) => {
    found([{ ...gauge, name: 'Other' }, gauge]);
  });
  jest.mocked(connect).mockResolvedValue({
    send,
    disconnect,
    subscribe,
    listServices: async () => [
      {
        uuid: tm003Gatt.service,
        characteristics: [
          { uuid: tm003Gatt.rx, descriptors: [], properties: 0x04 },
        ],
      },
    ],
  } as unknown as import('@mnlphlp/plugin-blec').BleConnection);

  const receive = jest.fn();
  const link = await tm003NativeBluetooth.connect(receive);
  try {
    expect(connect).toHaveBeenCalledWith(gauge.address, expect.any(Function));
    expect(stopScan).toHaveBeenCalledTimes(1);
    expect(subscribe).toHaveBeenCalledWith(
      tm003Gatt.tx,
      tm003Gatt.service,
      expect.any(Function),
    );
    expect(receive).toHaveBeenCalledWith(Uint8Array.of(1, 2));
    await link.writeRx(Uint8Array.of(0x5a));
    expect(send).toHaveBeenCalledWith(
      tm003Gatt.rx,
      [0x5a],
      'withoutResponse',
      tm003Gatt.service,
    );
  } finally {
    await link.disconnect();
  }
  expect(disconnect).toHaveBeenCalledTimes(1);
});

it('cleans up a cancelled scan without opening a GATT connection', async () => {
  const controller = new AbortController();
  jest.mocked(startScan).mockImplementation(async () => controller.abort());

  await expect(
    tm003NativeBluetooth.connect(jest.fn(), undefined, controller.signal),
  ).rejects.toThrow();
  expect(stopScan).toHaveBeenCalledTimes(1);
  expect(connect).not.toHaveBeenCalled();
});
