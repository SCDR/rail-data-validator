import { tm003Gatt, type Tm003Transport } from './protocol';

// Use only the Web Bluetooth interfaces needed by the NUS transport.
interface GattCharacteristic extends EventTarget {
  value?: DataView;
  properties: { write: boolean; writeWithoutResponse: boolean };
  startNotifications(): Promise<GattCharacteristic>;
  writeValueWithResponse(value: Uint8Array): Promise<void>;
  writeValueWithoutResponse(value: Uint8Array): Promise<void>;
}

interface GattServer {
  connected: boolean;
  connect(): Promise<GattServer>;
  disconnect(): void;
  getPrimaryService(uuid: string): Promise<{
    getCharacteristic(uuid: string): Promise<GattCharacteristic>;
  }>;
}

interface BrowserBluetooth {
  requestDevice(options: {
    filters: Array<{ name: string }>;
    optionalServices: string[];
  }): Promise<EventTarget & { gatt?: GattServer }>;
}

function getBluetooth(): BrowserBluetooth | undefined {
  return (navigator as Navigator & { bluetooth?: BrowserBluetooth }).bluetooth;
}

export function tm003BluetoothIssue(): string | undefined {
  if (typeof window === 'undefined') return '浏览器尚未就绪。';
  if (!window.isSecureContext) return '请通过 HTTPS 或本机地址打开连接页面。';
  if (!getBluetooth()?.requestDevice) {
    return '当前环境不支持 Web Bluetooth。请使用支持该功能的 Chrome 或 Edge，或切换到模拟设备。';
  }
  return undefined;
}

export const tm003Bluetooth: Tm003Transport = {
  async connect(onNotify, onDisconnect) {
    const issue = tm003BluetoothIssue();
    const bluetooth = getBluetooth();
    if (issue || !bluetooth) throw new Error(issue ?? '蓝牙不可用。');

    let device: Awaited<ReturnType<BrowserBluetooth['requestDevice']>>;
    try {
      // requestDevice must run directly from a button click.
      device = await bluetooth.requestDevice({
        filters: [{ name: tm003Gatt.name }],
        optionalServices: [tm003Gatt.service],
      });
    } catch (error) {
      if (error instanceof DOMException && error.name === 'NotFoundError') {
        throw new Error('未选择设备。请确认 SmartGauge-S3 已开机并正在广播。');
      }
      throw new Error('无法打开蓝牙设备列表，请检查蓝牙开关和浏览器权限。');
    }

    const gatt = device.gatt;
    if (!gatt) throw new Error('所选设备无法建立 GATT 连接。');
    let tx: GattCharacteristic | undefined;
    let connected = false;
    let closed = false;

    const receive = () => {
      const value = tx?.value;
      if (!closed && value) {
        onNotify(
          new Uint8Array(value.buffer, value.byteOffset, value.byteLength),
        );
      }
    };
    const close = () => {
      if (closed) return;
      closed = true;
      device.removeEventListener('gattserverdisconnected', handleDisconnect);
      tx?.removeEventListener('characteristicvaluechanged', receive);
      if (gatt.connected) gatt.disconnect();
    };
    const handleDisconnect = () => {
      close();
      if (connected) onDisconnect?.();
    };

    try {
      device.addEventListener('gattserverdisconnected', handleDisconnect);
      await gatt.connect();
      const service = await gatt.getPrimaryService(tm003Gatt.service);
      tx = await service.getCharacteristic(tm003Gatt.tx);
      const rx = await service.getCharacteristic(tm003Gatt.rx);
      const write = rx.properties.write
        ? rx.writeValueWithResponse
        : rx.properties.writeWithoutResponse
          ? rx.writeValueWithoutResponse
          : undefined;
      if (!write) throw new Error('RX characteristic is not writable');
      tx.addEventListener('characteristicvaluechanged', receive);
      await tx.startNotifications();
      if (closed || !gatt.connected)
        throw new Error('GATT disconnected during setup');
      connected = true;
      return {
        async writeRx(bytes) {
          if (closed || !gatt.connected)
            throw new Error('BLE connection closed');
          await write.call(rx, bytes);
        },
        async disconnect() {
          close();
        },
      };
    } catch {
      close();
      throw new Error('连接失败，请确认设备已启用 TM003 v1.0 蓝牙服务并重试。');
    }
  },
};
