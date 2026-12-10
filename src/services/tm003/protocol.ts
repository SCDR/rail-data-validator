export const tm003Gatt = {
  name: 'SmartGauge-S3',
  service: '6e400001-b5a3-f393-e0a9-e50e24dcca9e',
  rx: '6e400002-b5a3-f393-e0a9-e50e24dcca9e',
  tx: '6e400003-b5a3-f393-e0a9-e50e24dcca9e',
} as const;

export interface Tm003Connection {
  writeRx(bytes: Uint8Array): Promise<void>;
  disconnect(): Promise<void>;
}

export interface Tm003Transport {
  connect(
    onNotify: (bytes: Uint8Array) => void,
    onDisconnect?: () => void,
    signal?: AbortSignal,
  ): Promise<Tm003Connection>;
}

// These commands and the test field are specific to the simulators.
export type Tm003TestCommand = 'T' | 'S' | 'N';

export interface Tm003Reading {
  seq: number;
  tm: number;
  tmok: 0 | 1;
  roll: number;
  pitch: number;
  yaw: number;
  gpsok: 0 | 1;
  lat: number;
  lon: number;
  gtime: string;
  bat: number;
  bpct: number;
  test?: { dynamic: boolean; targetMm: number };
}

function isTestStatus(value: unknown): boolean {
  return (
    typeof value === 'object' &&
    value !== null &&
    'dynamic' in value &&
    typeof value.dynamic === 'boolean' &&
    'targetMm' in value &&
    Number.isFinite(value.targetMm)
  );
}

function isReading(value: unknown): value is Tm003Reading {
  if (typeof value !== 'object' || value === null) return false;
  const data = value as Record<string, unknown>;
  return (
    typeof data.seq === 'number' &&
    Number.isSafeInteger(data.seq) &&
    data.seq >= 0 &&
    (data.tmok === 0 || data.tmok === 1) &&
    (data.gpsok === 0 || data.gpsok === 1) &&
    typeof data.gtime === 'string' &&
    typeof data.bpct === 'number' &&
    Number.isInteger(data.bpct) &&
    data.bpct >= 0 &&
    data.bpct <= 100 &&
    (data.test === undefined || isTestStatus(data.test)) &&
    ['tm', 'roll', 'pitch', 'yaw', 'lat', 'lon', 'bat'].every((field) =>
      Number.isFinite(data[field]),
    )
  );
}

// Use one decoder per connection so an interrupted line cannot cross sessions.
export class Tm003Decoder {
  private readonly utf8 = new TextDecoder('utf-8', { fatal: true });
  // Receiver-side bound for malformed input that never sends a newline.
  private readonly line = new Uint8Array(1024);
  private length = 0;
  private discarding = false;

  push(bytes: Uint8Array): { readings: Tm003Reading[]; rejected: number } {
    const readings: Tm003Reading[] = [];
    let rejected = 0;

    for (const byte of bytes) {
      if (byte === 0x0a) {
        if (!this.discarding) {
          const reading = this.parseLine();
          if (reading) readings.push(reading);
          else rejected++;
        }
        this.length = 0;
        this.discarding = false;
      } else if (!this.discarding) {
        if (this.length === this.line.length) {
          rejected++;
          this.discarding = true;
        } else {
          this.line[this.length++] = byte;
        }
      }
    }

    return { readings, rejected };
  }

  private parseLine(): Tm003Reading | undefined {
    try {
      const data: unknown = JSON.parse(
        this.utf8.decode(this.line.subarray(0, this.length)),
      );
      return isReading(data) ? data : undefined;
    } catch {
      return undefined;
    }
  }
}
