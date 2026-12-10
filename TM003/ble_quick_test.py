"""Run on ESP32 MicroPython via mpremote run. Ctrl+C stops advertising.

The script runs in RAM and exposes the TM003 v1.0 NUS service.
Subscribe to TX for JSON lines and write ASCII Z (hex 5A) to RX to zero tm.
"""

import bluetooth
import json
import math
import random
import time
from micropython import const


_CENTRAL_CONNECT = const(1)
_CENTRAL_DISCONNECT = const(2)
_GATTS_WRITE = const(3)
_MTU_EXCHANGED = const(21)
_PERIOD_MS = const(200)
_CHUNK_PAUSE_MS = const(15)

# Keep this enabled to exercise reassembly even when the phone negotiates MTU 256.
FORCE_20_BYTE_CHUNKS = True

NAME = b"SmartGauge-S3"
SERVICE = bluetooth.UUID("6e400001-b5a3-f393-e0a9-e50e24dcca9e")
TX = (bluetooth.UUID("6e400003-b5a3-f393-e0a9-e50e24dcca9e"), bluetooth.FLAG_NOTIFY)
RX = (
    bluetooth.UUID("6e400002-b5a3-f393-e0a9-e50e24dcca9e"),
    bluetooth.FLAG_WRITE | bluetooth.FLAG_WRITE_NO_RESPONSE,
)
# The service UUID and complete local name exceed the 31-byte limit together.
ADV = b"\x02\x01\x06\x11\x07" + bytes(SERVICE)
SCAN_RESPONSE = bytes((len(NAME) + 1, 0x09)) + NAME


def dynamic_reading(target_mm, seconds):
    oscillation = 3.5 * math.exp(-seconds / 0.9) * math.cos(2 * math.pi * 1.4 * seconds)
    noise = 0.03 * math.sin(2 * math.pi * 0.8 * seconds)
    return target_mm + oscillation + noise


def run(dynamic_target_mm=None, base_gauge_mm=1435, axis="pitch", absolute_gauge=False):
    ble = bluetooth.BLE()
    if ble.active():
        raise RuntimeError("BLE is in use. Stop the current BLE program first.")

    connection = None
    mtu = 23
    seq = 0
    zero_pending = False
    zero_offset = 0
    has_zeroed = False
    motion_start = None
    target_mm = dynamic_target_mm

    def on_ble_event(event, data):
        nonlocal connection, mtu, seq, zero_pending, motion_start, target_mm
        if event == _CENTRAL_CONNECT:
            connection = data[0]
            mtu = 23
            seq = 0
            zero_pending = False
            motion_start = None
            target_mm = dynamic_target_mm
        elif event == _CENTRAL_DISCONNECT:
            connection = None
            ble.gap_advertise(100_000, adv_data=ADV, resp_data=SCAN_RESPONSE)
        elif event == _MTU_EXCHANGED and data[0] == connection:
            mtu = data[1]
        elif event == _GATTS_WRITE and data == (connection, rx_handle):
            command = ble.gatts_read(rx_handle)
            if command == b"Z":
                zero_pending = True
            elif dynamic_target_mm is not None:
                if command == b"T":
                    motion_start = time.ticks_ms()
                elif command == b"S":
                    motion_start = None
                elif command == b"N":
                    next_target = random.randrange(50, 251)
                    if next_target / 10 == target_mm:
                        next_target = 50 if next_target == 250 else next_target + 1
                    target_mm = next_target / 10
                    if motion_start is not None:
                        motion_start = time.ticks_ms()

    ble.active(True)
    try:
        ble.config(gap_name=NAME.decode(), mtu=256)
        ((tx_handle, rx_handle),) = ble.gatts_register_services(((SERVICE, (TX, RX)),))
        ble.irq(on_ble_event)
        ble.gap_advertise(100_000, adv_data=ADV, resp_data=SCAN_RESPONSE)
        print("SmartGauge-S3 ready. Subscribe to TX, write 5A to RX. Ctrl+C stops.")
        if dynamic_target_mm is not None:
            print("Test mode: T enables dynamics, S returns to random readings, N picks a target.")
            print("Tilt axis:", axis, " | Base gauge:", base_gauge_mm, "mm")

        deadline = time.ticks_ms()
        while True:
            if connection is not None:
                raw_tm = (seq % 81 - 40) * 0.25
                tmok = int(seq % 20 != 19)
                motion, target = motion_start, target_mm
                if dynamic_target_mm is not None:
                    tmok = 1
                    if motion is None:
                        raw_tm = random.randrange(-1000, 1001) / 100
                    else:
                        seconds = max(0, time.ticks_diff(time.ticks_ms(), motion)) / 1000
                        raw_tm = dynamic_reading(target, seconds)
                    if absolute_gauge:
                        raw_tm = base_gauge_mm + raw_tm if has_zeroed and not zero_pending else 0
                if zero_pending and tmok:
                    zero_offset = raw_tm
                    zero_pending = False
                    has_zeroed = True
                    if absolute_gauge and motion_start is not None:
                        motion_start = time.ticks_ms()
                    print("Z received. Zeroed at seq", seq)

                displacement_mm = round(raw_tm - zero_offset, 2)
                actual_gauge_mm = (
                    displacement_mm if absolute_gauge else base_gauge_mm + displacement_mm
                )
                height_mm = actual_gauge_mm - base_gauge_mm
                angle = (
                    round(math.atan(height_mm / actual_gauge_mm) * (180 / math.pi), 6)
                    if actual_gauge_mm > 0 else 0
                )
                reading = {
                    "seq": seq,
                    "tm": displacement_mm if tmok else 0,
                    "tmok": tmok,
                    "roll": angle if axis == "roll" else 0,
                    "pitch": angle if axis == "pitch" else 0,
                    "yaw": 62.32,
                    "gpsok": 0,
                    "lat": 0,
                    "lon": 0,
                    "gtime": "",
                    "bat": 4.23,
                    "bpct": 100,
                }
                if target is not None:
                    reading["test"] = {
                        "dynamic": motion is not None,
                        "targetMm": round(target + (base_gauge_mm if absolute_gauge else 0) - zero_offset, 2),
                    }
                frame = (json.dumps(reading, separators=(",", ":")) + "\n").encode()
                payload = 20 if FORCE_20_BYTE_CHUNKS else mtu - 3
                for start in range(0, len(frame), payload):
                    # send_update only notifies clients subscribed through the CCCD.
                    ble.gatts_write(tx_handle, frame[start:start + payload], True)
                    if start + payload < len(frame):
                        # NimBLE schedules updates asynchronously. Give it time
                        # to send this value before replacing it with the next.
                        time.sleep_ms(_CHUNK_PAUSE_MS)
                seq += 1

            deadline = time.ticks_add(deadline, _PERIOD_MS)
            remaining = time.ticks_diff(deadline, time.ticks_ms())
            if remaining > 0:
                time.sleep_ms(remaining)
            else:
                deadline = time.ticks_ms()
    finally:
        ble.active(False)


if __name__ == "__main__":
    try:
        run(*globals().get("_TM003_DYNAMIC_SETTINGS", ()))
    except KeyboardInterrupt:
        print("TM003 BLE stopped.")
