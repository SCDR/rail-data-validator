"""Launch the TM003 dynamic BLE test on a MicroPython ESP32.

    uv run --with mpremote python TM003/ble_dynamic_test.py \
        --port /dev/cu.usbserial-0001 --target-mm 12.50 --base-gauge-mm 1435 --axis pitch

T enables dynamic readings, S resumes random readings, N picks the next target.
These ASCII commands go to NUS RX. The script runs in RAM on the ESP32.
Use the same base gauge in the app to recover the simulated height difference.
"""

import argparse
import math
import subprocess
import sys
import tempfile
from pathlib import Path


def stop_ble(command):
    return subprocess.run(
        [
            *command, "exec",
            "import bluetooth; bluetooth.BLE().active(False); print('TM003 BLE stopped.')",
        ],
        timeout=10,
    ).returncode


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", default="auto", help="MicroPython serial port")
    parser.add_argument("--target-mm", type=float, default=12.5, help="Stable displacement, in mm")
    parser.add_argument(
        "--base-gauge-mm", "--span-mm", type=float, default=1435,
        help="Base gauge before adding signed displacement (default: 1435 mm)",
    )
    parser.add_argument(
        "--axis", choices=("roll", "pitch"), default="pitch",
        help="Axis that carries the simulated tilt (default: pitch)",
    )
    parser.add_argument(
        "--absolute-gauge", action="store_true",
        help="Simulate mechanical zero, then transmit absolute gauge readings after Z",
    )
    parser.add_argument("--stop", action="store_true", help="Stop a test still running on the ESP32")
    args = parser.parse_args()
    if not math.isfinite(args.target_mm):
        parser.error("--target-mm must be finite")
    if not math.isfinite(args.base_gauge_mm) or args.base_gauge_mm <= 0:
        parser.error("--base-gauge-mm must be finite and greater than zero")

    command = [sys.executable, "-m", "mpremote", "connect", args.port, "resume"]
    if args.stop:
        return stop_ble(command)

    source = Path(__file__).with_name("ble_quick_test.py").read_text(encoding="utf-8")
    with tempfile.TemporaryDirectory(prefix="tm003-dynamic-") as temp:
        script = Path(temp) / "dynamic.py"
        settings = (args.target_mm, args.base_gauge_mm, args.axis, args.absolute_gauge)
        script.write_text(f"_TM003_DYNAMIC_SETTINGS = {settings!r}\n{source}", encoding="utf-8")
        print("Press Ctrl+C to stop the ESP32 test.", flush=True)
        try:
            return subprocess.run([*command, "run", str(script)]).returncode
        except KeyboardInterrupt:
            return stop_ble(command) or 130


if __name__ == "__main__":
    try:
        sys.exit(main())
    except subprocess.TimeoutExpired:
        sys.exit("Could not confirm that BLE stopped. Check the serial port and retry with --stop.")
