import { TextDecoder, TextEncoder } from 'node:util';
import { createTm003Mock } from './mock';
import { Tm003Decoder } from './protocol';

// jsdom does not provide the Encoding API used by the production WebView.
Object.assign(globalThis, { TextDecoder, TextEncoder });

const encoder = new TextEncoder();
const example =
  '{"seq":12,"tm":12.34,"tmok":1,"roll":11.90,"pitch":-4.20,"yaw":62.32,"gpsok":0,"lat":0,"lon":0,"gtime":"","bat":4.23,"bpct":100}\n';

describe('TM003 protocol', () => {
  it('simulates mechanical zero before emitting an absolute gauge after Z', async () => {
    jest.useFakeTimers();
    const decoder = new Tm003Decoder();
    const readings: ReturnType<Tm003Decoder['push']>['readings'] = [];
    const connection = await createTm003Mock(undefined, undefined, {
      gaugeFromZero: true,
    }).connect((bytes) => readings.push(...decoder.push(bytes).readings));
    try {
      jest.advanceTimersByTime(200);
      expect(readings.at(-1)).toMatchObject({ tm: 0, tmok: 1 });
      await connection.writeRx(encoder.encode('T'));
      jest.advanceTimersByTime(5000);
      expect(readings.at(-1)).toMatchObject({ tm: 0, pitch: 0, tmok: 1 });
      await connection.writeRx(encoder.encode('Z'));
      jest.advanceTimersByTime(200);
      expect(readings.at(-1)).toMatchObject({ tm: 0, tmok: 1 });
      jest.advanceTimersByTime(200);
      expect(readings.at(-1)?.tm).toBe(1451);
      const pitch = readings.at(-1)?.pitch ?? Number.NaN;
      expect(1451 * Math.tan((pitch * Math.PI) / 180)).toBeCloseTo(16, 3);
    } finally {
      await connection.disconnect();
      jest.useRealTimers();
    }
  });

  it('restarts the dynamic measurement on T and settles near the target', async () => {
    jest.useFakeTimers();
    const decoder = new Tm003Decoder();
    const values: number[] = [];
    const connection = await createTm003Mock().connect((bytes) => {
      values.push(...decoder.push(bytes).readings.map((frame) => frame.tm));
    });
    try {
      await connection.writeRx(Uint8Array.of(0x54));
      jest.advanceTimersByTime(6800);
      const early = values.slice(0, 8);
      expect(Math.max(...early) - Math.min(...early)).toBeGreaterThan(3);
      expect(values.slice(26).every((n) => Math.abs(n - 12.5) <= 0.05)).toBe(
        true,
      );
      await connection.writeRx(Uint8Array.of(0x54));
      jest.advanceTimersByTime(200);
      expect(values.at(-1)).toBe(16);
    } finally {
      await connection.disconnect();
      jest.useRealTimers();
    }
  });
  it('switches to random readings and picks a target in either mode', async () => {
    jest.useFakeTimers();
    const random = jest.spyOn(Math, 'random').mockReturnValue(0.5);
    const decoder = new Tm003Decoder();
    const readings: ReturnType<Tm003Decoder['push']>['readings'] = [];
    const connection = await createTm003Mock().connect((bytes) => {
      readings.push(...decoder.push(bytes).readings);
    });
    const command = async (key: string) => {
      await connection.writeRx(encoder.encode(key));
      jest.advanceTimersByTime(200);
      return readings.at(-1);
    };
    try {
      expect(await command('N')).toMatchObject({
        tm: 0,
        test: { dynamic: false, targetMm: 15 },
      });
      expect(await command('T')).toMatchObject({
        tm: 18.5,
        test: { dynamic: true, targetMm: 15 },
      });
      expect(await command('N')).toMatchObject({
        tm: 18.6,
        test: { dynamic: true, targetMm: 15.1 },
      });
      random.mockReturnValueOnce(0.25);
      expect(await command('S')).toMatchObject({
        tm: -5,
        test: { dynamic: false, targetMm: 15.1 },
      });
      random.mockReturnValueOnce(0.75);
      jest.advanceTimersByTime(200);
      expect(readings.at(-1)?.tm).toBe(5);
    } finally {
      await connection.disconnect();
      random.mockRestore();
      jest.useRealTimers();
    }
  });
  it('reassembles a split line and reads multiple lines in one notification', () => {
    const decoder = new Tm003Decoder();
    expect(decoder.push(encoder.encode(example.slice(0, 20)))).toEqual({
      readings: [],
      rejected: 0,
    });
    const result = decoder.push(encoder.encode(example.slice(20) + example));
    expect(result.rejected).toBe(0);
    expect(result.readings).toHaveLength(2);
    expect(result.readings[0]).toMatchObject({ seq: 12, tm: 12.34, gpsok: 0 });
  });

  it('recovers after corrupt UTF-8, malformed JSON, wrong fields and oversized lines', () => {
    const decoder = new Tm003Decoder();
    expect(decoder.push(Uint8Array.of(0xff, 0x0a)).rejected).toBe(1);
    expect(decoder.push(encoder.encode('x'.repeat(1025))).rejected).toBe(1);
    const result = decoder.push(encoder.encode(`\n{\n{"seq":0}\n${example}`));
    expect(result.rejected).toBe(2);
    expect(result.readings).toHaveLength(1);
  });

  it('emits fragmented readings at 5 Hz and clears a valid displacement after Z', async () => {
    jest.useFakeTimers();
    const random = jest
      .spyOn(Math, 'random')
      .mockReturnValueOnce(0.1)
      .mockReturnValueOnce(0.2)
      .mockReturnValue(0.3);
    try {
      const mock = createTm003Mock();
      const decoder = new Tm003Decoder();
      const chunks: number[] = [];
      const readings: ReturnType<Tm003Decoder['push']>['readings'] = [];
      const connection = await mock.connect((bytes) => {
        chunks.push(bytes.length);
        readings.push(...decoder.push(bytes).readings);
      });
      jest.advanceTimersByTime(199);
      expect(readings).toHaveLength(0);
      jest.advanceTimersByTime(1);
      expect(chunks.length).toBeGreaterThan(1);
      expect(Math.max(...chunks)).toBe(20);
      expect(readings[0]).toMatchObject({ seq: 0, tm: -8, tmok: 1 });
      await connection.writeRx(encoder.encode('Z'));
      jest.advanceTimersByTime(200);
      expect(readings[1]).toMatchObject({ seq: 1, tm: 0, tmok: 1, gpsok: 0 });
      jest.advanceTimersByTime(1600);
      expect(readings).toHaveLength(10);
      expect(readings[9]).toMatchObject({ seq: 9, tm: 0, tmok: 0 });
      await connection.disconnect();
      jest.advanceTimersByTime(200);
      expect(readings).toHaveLength(10);
      await expect(connection.writeRx(encoder.encode('Z'))).rejects.toThrow();

      const nextDecoder = new Tm003Decoder();
      const next = await mock.connect((bytes) => {
        readings.push(...nextDecoder.push(bytes).readings);
      });
      jest.advanceTimersByTime(200);
      expect(readings[10]).toMatchObject({ seq: 0, tm: 2, tmok: 1 });
      await next.disconnect();
    } finally {
      random.mockRestore();
      jest.useRealTimers();
    }
  });
});
