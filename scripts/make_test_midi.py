"""生成一个带表现力时值的测试 performance MIDI（纯标准库）。"""
import struct
from pathlib import Path

TICKS = 480  # ticks per quarter


def vlq(n: int) -> bytes:
    out = [n & 0x7F]
    n >>= 7
    while n:
        out.append((n & 0x7F) | 0x80)
        n >>= 7
    return bytes(reversed(out))


def build_track(events):
    data = bytearray()
    last = 0
    for tick, ev in events:
        data += vlq(tick - last)
        data += ev
        last = tick
    data += vlq(0) + b"\xff\x2f\x00"  # end of track
    return b"MTrk" + struct.pack(">I", len(data)) + bytes(data)


def main():
    events = []
    events.append((0, b"\xff\x51\x03" + struct.pack(">I", 600000)[1:]))  # 100bpm
    events.append((0, b"\xff\x58\x04\x04\x02\x18\x08"))  # 4/4

    # C 大调音阶 + 结束和弦，带轻微"演奏感"抖动
    t = 0
    scale = [60, 62, 64, 65, 67, 69, 71, 72, 71, 69, 67, 65, 64, 62, 60]
    for i, p in enumerate(scale):
        jitter = [0, 12, -8, 5, -3, 10, -6, 0, 7, -11, 4, -2, 9, -5, 0][i]
        dur = int(TICKS * (0.9 + (i % 3) * 0.12))
        on = t + max(0, jitter)
        events.append((on, bytes([0x90, p, 78 + (i % 4) * 8])))
        events.append((on + dur, bytes([0x80, p, 64])))
        t += dur + int(TICKS * 0.08)

    for p in (48, 52, 55, 60, 64):
        events.append((t, bytes([0x90, p, 84])))
        events.append((t + TICKS * 2, bytes([0x80, p, 60])))

    events.sort(key=lambda x: x[0])
    track = build_track(events)
    header = b"MThd" + struct.pack(">IHHH", 6, 0, 1, TICKS)
    out = Path(__file__).resolve().parent.parent / "test-performance.mid"
    out.write_bytes(header + track)
    print(f"wrote {out} ({out.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
