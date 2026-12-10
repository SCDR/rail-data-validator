import {
  checkPermissions,
  connect,
  getAdapterState,
  startScan,
  stopScan,
} from '@mnlphlp/plugin-blec';
import { isTauri } from '@tauri-apps/api/core';
import { tm003Gatt } from './protocol';

type BleConnection = import('@mnlphlp/plugin-blec').BleConnection;
type BleDevice = import('@mnlphlp/plugin-blec').BleDevice;
type Tm003Transport = import('./protocol').Tm003Transport;

const SCAN_MS = 7000;
// GATT characteristic property bits returned by blec.
const WRITE_WITHOUT_RESPONSE = 0x04;
const WRITE = 0x08;

export function usesNativeTm003Bluetooth() {
  return (
    typeof navigator !== 'undefined' &&
    isTauri() &&
    /Android|Macintosh/i.test(navigator.userAgent)
  );
}

function checkCancelled(signal?: AbortSignal) {
  if (signal?.aborted) throw new Error('蓝牙连接已取消。');
}

async function findGauge(signal?: AbortSignal): Promise<BleDevice> {
  checkCancelled(signal);
  let choose!: (device?: BleDevice) => void;
  const chosen = new Promise<BleDevice | undefined>((resolve) => {
    choose = resolve;
  });
  const cancel = () => choose();
  const timer = setTimeout(cancel, SCAN_MS + 500);
  signal?.addEventListener('abort', cancel, { once: true });
  try {
    await startScan((devices) => {
      const gauge = devices.find(({ name }) => name === tm003Gatt.name);
      if (gauge) choose(gauge);
    }, SCAN_MS);
    const gauge = await chosen;
    checkCancelled(signal);
    if (!gauge)
      throw new Error(
        '未找到 SmartGauge-S3。请确认设备正在广播且未被其他客户端连接。',
      );
    return gauge;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', cancel);
    await stopScan().catch(() => {});
  }
}

// The native plugin has one scanner. Keep attempts and disconnects serialized
// across page navigation and mode changes.
let busy = false;

export const tm003NativeBluetooth: Tm003Transport = {
  async connect(onNotify, onDisconnect, signal) {
    if (busy) throw new Error('蓝牙连接正在处理，请稍后重试。');
    busy = true;
    let connection: BleConnection | undefined;
    let ready = false;
    let closed = false;
    const close = async () => {
      if (closed) return;
      closed = true;
      try {
        await connection?.disconnect();
      } finally {
        busy = false;
      }
    };
    try {
      if (!(await checkPermissions(true))) {
        throw new Error('请在系统设置中授予蓝牙或附近设备权限。');
      }
      if ((await getAdapterState()) === 'Off') {
        throw new Error('系统蓝牙已关闭，请打开后重试。');
      }
      const gauge = await findGauge(signal);
      connection = await connect(gauge.address, () => {
        if (closed) return;
        closed = true;
        // During setup, wait for the pending GATT operation to complete
        // before another session can reuse this address.
        if (ready) {
          busy = false;
          onDisconnect?.();
        }
      });
      checkCancelled(signal);
      const services = await connection.listServices();
      const service = services.find(
        ({ uuid }) => uuid.toLowerCase() === tm003Gatt.service,
      );
      const rx = service?.characteristics.find(
        ({ uuid }) => uuid.toLowerCase() === tm003Gatt.rx,
      );
      const writeType =
        rx && rx.properties & WRITE
          ? 'withResponse'
          : rx && rx.properties & WRITE_WITHOUT_RESPONSE
            ? 'withoutResponse'
            : undefined;
      if (!writeType)
        throw new Error('设备没有可写的 TM003 RX 特征，请核对固件版本。');

      await connection.subscribe(tm003Gatt.tx, tm003Gatt.service, (bytes) => {
        if (!closed && !signal?.aborted) onNotify(Uint8Array.from(bytes));
      });
      checkCancelled(signal);
      if (closed) throw new Error('蓝牙在订阅期间断开，请重新连接。');
      ready = true;

      const link = connection;
      return {
        async writeRx(bytes) {
          if (closed) throw new Error('蓝牙已断开。');
          await link.send(
            tm003Gatt.rx,
            Array.from(bytes),
            writeType,
            tm003Gatt.service,
          );
        },
        disconnect: close,
      };
    } catch (error) {
      try {
        await close();
      } catch {
        // Keep the original connection error.
      }
      busy = false;
      if (error instanceof Error) throw error;
      throw new Error('原生蓝牙连接失败，请检查蓝牙权限及 TM003 固件。', {
        cause: error,
      });
    }
  },
};
