import type { Tm003Reading, Tm003Transport } from './protocol';

type Sample = Omit<Tm003Reading, 'seq'>;

function demoSample(seq: number): Sample {
  const tmok = seq % 10 === 9 ? 0 : 1;
  return {
    tm: tmok ? (Math.floor(Math.random() * 2001) - 1000) / 100 : 0,
    tmok,
    roll: 11.9,
    pitch: -4.2,
    yaw: 62.32,
    gpsok: 0,
    lat: 0,
    lon: 0,
    gtime: '',
    bat: 4.23,
    bpct: 100,
  };
}

/**
 * Emits notification payloads at the protocol's 5 Hz rate after subscription.
 * The default 20-byte payload models a link with ATT MTU 23.
 */
export function createTm003Mock(
  sample: (seq: number) => Sample = demoSample,
  attMtu = 23,
  { gaugeFromZero = false } = {},
): Tm003Transport {
  if (!Number.isInteger(attMtu) || attMtu < 23 || attMtu > 517) {
    throw new RangeError('Invalid ATT MTU');
  }
  const payloadSize = attMtu - 3;
  const encoder = new TextEncoder();
  let connected = false;
  let offset = 0;

  return {
    async connect(onNotify) {
      if (connected) throw new Error('TM003 mock is already connected');
      connected = true;
      let seq = 0;
      let zeroPending = false;
      let motionStart: number | null = null;
      let target = 12.5;
      let active = true;
      let hasZeroed = false;

      const timer = setInterval(() => {
        let reading = sample(seq);
        if (motionStart !== null) {
          const seconds = (seq - motionStart) / 5;
          const oscillation =
            3.5 *
            Math.exp(-seconds / 0.9) *
            Math.cos(2 * Math.PI * 1.4 * seconds);
          const noise = 0.03 * Math.sin(2 * Math.PI * 0.8 * seconds);
          reading = { ...reading, tm: target + oscillation + noise, tmok: 1 };
        }
        if (gaugeFromZero) {
          // Simulate returning the tool to its mechanical zero for a Z command.
          reading = {
            ...reading,
            tm: hasZeroed && !zeroPending ? 1435 + reading.tm : 0,
          };
        }
        if (reading.tmok === 1 && zeroPending) {
          offset = reading.tm;
          zeroPending = false;
          hasZeroed = true;
          if (gaugeFromZero && motionStart !== null) motionStart = seq + 1;
        }
        const tm = reading.tmok ? Number((reading.tm - offset).toFixed(2)) : 0;
        const gauge = gaugeFromZero ? tm : 1435 + tm;
        const pitch =
          sample === demoSample
            ? gauge > 0
              ? Number(
                  ((Math.atan2(gauge - 1435, gauge) * 180) / Math.PI).toFixed(
                    6,
                  ),
                )
              : 0
            : reading.pitch;
        const test = {
          dynamic: motionStart !== null,
          targetMm: Number(
            (target + (gaugeFromZero ? 1435 : 0) - offset).toFixed(2),
          ),
        };
        const frame = encoder.encode(
          `${JSON.stringify({ ...reading, seq: seq++, tm, pitch, test })}\n`,
        );
        for (
          let start = 0;
          active && start < frame.length;
          start += payloadSize
        ) {
          onNotify(frame.subarray(start, start + payloadSize));
        }
      }, 200);

      return {
        async writeRx(bytes) {
          if (!active) throw new Error('TM003 mock is disconnected');
          if (bytes.length !== 1) return;
          switch (String.fromCharCode(bytes[0])) {
            case 'Z':
              zeroPending = true;
              break;
            case 'T':
              motionStart = seq;
              break;
            case 'S':
              motionStart = null;
              break;
            case 'N': {
              let next = Math.floor(Math.random() * 201) + 50;
              if (next / 10 === target) next = next === 250 ? 50 : next + 1;
              target = next / 10;
              if (motionStart !== null) motionStart = seq;
              break;
            }
          }
        },
        async disconnect() {
          if (!active) return;
          active = false;
          clearInterval(timer);
          connected = false;
        },
      };
    },
  };
}
