"""Prepare edited court layers from local CC0 recordings. Not needed for regular builds."""
import hashlib
import json
from pathlib import Path
import sys

import numpy as np
from scipy import ndimage, signal
import soundfile as sf
import soxr

HERE = Path(__file__).resolve().parent
RATE = 44100
sources = {}
layers = {}


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def load(root):
    for key, meta in json.loads((HERE / "recordings.json").read_text()).items():
        matches = [f for f in root.rglob(key + "*") if f.is_file() and sha(f) == meta["sha256"]]
        if meta["license"] != "CC0 1.0" or len(matches) != 1:
            raise ValueError(f"Expected one verified source for {key} under {root}")
        sources[key] = sf.read(matches[0], always_2d=True)


def norm(x):
    peak = np.max(np.abs(x))
    if not np.isfinite(peak) or peak < 1e-6:
        raise ValueError("Invalid or silent trim")
    return x / peak


def layer(key, start, ms, speed=1, lo=100, hi=13000, fade=1, channel=None):
    """Use one mic for out-of-phase stereo. Filter before trimming to avoid a start-up thump."""
    x, sr = sources[key]
    n = round(ms * RATE / 1000)
    i = round(start * sr)
    pre = min(i, round(.025 * sr))
    part = x[i - pre:i + round((ms * .001 * speed + .025) * sr)]
    mono = part.mean(axis=1) if channel is None else part[:, channel]
    filtered = signal.sosfilt(signal.butter(2, [lo, hi], btype="bandpass", fs=sr, output="sos"), mono)
    y = soxr.resample(filtered, sr * speed, RATE, quality="VHQ")
    j = round(pre * RATE / (sr * speed))
    y = y[j:j+n].copy()
    t = np.arange(n) * 1000 / RATE
    if len(y) != n:
        raise ValueError(f"Trim outside {key} at {start}")
    y *= np.minimum(1, t / fade) * np.minimum(1, t[::-1] / min(42, ms * .32))**2
    return norm(y)


def add(x, y, ms, gain):
    i = round(ms * RATE / 1000)
    count = min(len(y), len(x)-i)
    x[i:i+count] += gain * y[:count]


# Each strike uses one mic and one contact at the recorder's original speed.
# The same sources also supply a few non-racket textures for the net and floor.
dry = {
    "a": ("bsb-0537", .14555), "b": ("bsb-0537", 2.80735),
    "c": ("bsb-0537", 5.72290), "d": ("bsb-0537", 8.49082),
    "field": ("fs-324244", .11957), "hall": ("fs-418533", .72289),
    "centre": ("fs-379325", 4.96915),
    "short": ("fs-379325", .28517),
    "tap": ("fs-379325", 1.06950), "edge": ("fs-379325", 3.33650),
    # Isolated attacks in the Montreal gym. Start just before the leading
    # edge, and keep the left mic alone to avoid comb filtering the snap.
    "rally": ("fs-455778", 17.09544), "flat": ("fs-455778", 89.74237),
    "attack": ("fs-455778", 11.41800), "block": ("fs-455778", 88.32136),
}

# Duration (ms), take, mic, low cut (Hz), attack lift (dB), string sustain (dB),
# mic level at 70 ms (dB), diffuse return at 45 ms (dB RMS vs direct peak).
contacts = {
    "hit":       (190, "a",      0, 165, 3.2, 3.0,   0, -29),
    "hit-2":     (190, "rally",  0, 270, 3.0, 1.0, -13, -31),
    "hit-3":     (190, "d",      0, 275, 4.3, 2.0,   0, -30),
    "perfect":   (220, "centre", 0, 225, 4.4, 1.1,  -4, None),
    "perfect-2": (220, "a",      0, 180, 4.0, 4.7,   0, -27),
    "perfect-3": (220, "flat",   0, 285, 3.4, 2.6, -12, -28),
    "power":     (280, "b",      0, 155, 3.7, 3.6,   0, -25),
    "power-2":   (280, "attack", 0, 220, 3.0, 4.2, -12, -25),
    "power-3":   (280, "centre", 0, 165, 3.4, 2.6,  -2, None),
    "kill":      (170, "field",  1, 265, 1.6, 2.8,  -4, -29),
    "kill-2":    (170, "b",      0, 260, 4.1, 1.5,   0, -30),
    "drive":     (150, "flat",   0, 285, 3.0, 1.5, -14, -32),
    "drive-2":   (150, "field",  0, 245, 1.4, 2.5,  -4, -31),
    "touch":     (120, "short",  0, 230, 2.9,-4.5, -15, None),
    "touch-2":   (120, "block",  0, 220, 1.0, 1.7, -13, -34),
    "mishit":    (170, "hall",   1, 185, 0.6, 0.2,   0, -34),
    "mishit-2":  (170, "edge",   0, 205, 1.5,-3.5,   0, -33),
    "brush":     (130, "c",      0, 250, 1.5, 4.5,   0, -33),
    "brush-2":   (130, "tap",    0, 255, 3.6,-4.5, -16, None),
}


def mic(key, start, channel, n, cut, snap):
    """Zero-phase EQ with pre-roll. Keep the original pitch and contact time."""
    source, sr = sources[key]
    pos = round(start * sr)
    pad = round(.04 * sr)
    end = pos + round(n * sr / RATE) + pad
    x = source[pos-pad:end, channel]
    x = signal.sosfiltfilt(signal.butter(2, cut, btype="highpass", fs=sr, output="sos"), x)
    # Bring out the cork/string transient, not the hiss or reflected noise.
    if snap:
        band = signal.butter(2, [2350, 7600], btype="bandpass", fs=sr, output="sos")
        t = (np.arange(len(x)) - pad) / sr
        lift = np.interp(t, [0, .005, .019, .040], [1, 1, .35, 0])
        x += signal.sosfiltfilt(band, x) * (10**(snap/20) - 1) * lift
    offset = round(pad * RATE / sr)
    return soxr.resample(x, sr, RATE, quality="VHQ")[offset:offset+n]


def room_return(t, level, start):
    # A real decay from 4.969 s, well past the direct strike. Even out the
    # reflections over 25 ms, then shorten the falloff for rapid exchanges.
    air = mic("fs-379325", start, 0, len(t), 420, 0)
    rms = np.sqrt(ndimage.uniform_filter1d(air**2, round(.025 * RATE)))
    air *= 10**(level / 20) / np.maximum(rms, .3 * rms.mean())
    return air * np.interp(t, [15, 34, 52, t[-1]], [0, .88, 1, .09]) * 10**(-np.maximum(0, t-52) / 500)


def strike(ms, source, channel, cut, snap, ring, tail, room):
    n = round(ms * RATE / 1000)
    t = np.arange(n) * 1000 / RATE
    key, start = dry[source]
    x = norm(mic(key, start, channel, n, cut, snap))
    gain = np.interp(t, [0, 2.5, 8, 20, 43, 70, 200],
                     [0, 0, ring, ring, .58*tail, tail, tail-5])
    x *= 10**(gain / 20)
    if key == "fs-455778":
        # Keep the first reflections but cut off neighbouring courts.
        x *= np.interp(t, [46, 90], [1, 0])
    if source == "edge":
        # A second loud impulse at 40 ms would sound like a double hit.
        x *= np.interp(t, [21, 37], [1, 0])
    if room is not None:
        # Stagger the windows so no two takes replay the same room tail.
        x += room_return(t, room, 5.05 + start % .145)
    # An isolated sample spike costs the whole stroke several dB on small
    # speakers. Ride just those peaks with a smooth look-ahead envelope.
    # Limit the change to about 3 dB and leave the ring untouched.
    peaks = ndimage.maximum_filter1d(np.abs(x), size=round(.001 * RATE))
    trim = np.minimum(1, .70 / np.maximum(.01, peaks))
    x *= ndimage.gaussian_filter1d(trim, .00021 * RATE)
    # The short lead-in prevents an edge click. The last part of the room
    # return falls into silence before the voice is returned to the pool.
    x *= np.minimum(1, t / .30)
    x *= np.sin(np.minimum(1, t[::-1] / min(62, ms * .32)) * np.pi/2)**2
    return x


def prepare():
    for name, params in contacts.items():
        layers[name] = strike(*params)

    # Put the apex just before the 110 ms sweet spot. A miss only has air
    # and the trailing swish of the follow-through, never another strike.
    for name, ms, start, speed, ch in [
        ("swing", 130, 4.702, 1.02, 0), ("swing-2", 130, 8.664, 1.08, 0),
        ("swing-power", 180, 11.877, 1.115, 0), ("whiff", 114, 3.186, .95, 1),
    ]:
        x = layer("fs-651857", start, ms, speed, 310, 11700, 10, ch)
        add(x, layer("fs-838769", .004, 115, 1.09, 385, 10500, 10),
            5 if name == "whiff" else 41, .47 if name == "swing-power" else .31)
        layers[name] = x

    def foot(at, ms, speed, hi=8000):
        return layer("fs-50725", at, ms, speed, 84, hi, 2)
    def rubber(ms, speed):
        return layer("fs-190558", .031, ms, speed, 860, 8450, 6)
    for name, at, speed, hi in [
        ("step", 3.326, 1.07, 7100), ("step-wood", 4.725, 1.04, 8000),
        ("step-deck", 13.274, .91, 5400), ("step-snow", 3.326, .88, 2050),
    ]:
        x = foot(at, 140, speed, hi)
        if name in ("step", "step-wood"):
            add(x, foot(6.898, 90, 1.14), 14, .20)
        layers[name] = x
    x = foot(2.553, 170, .94)
    add(x, rubber(155, .69), 12, .49)
    add(x, foot(4.725, 109, .96), 41, .47)
    layers["skid"] = x
    x = foot(12.884, 150, 1.06)
    add(x, foot(6.898, 110, 1.17), 27, .41)
    add(x, rubber(76, .82), 42, .11)
    layers["jump"] = np.pad(x, (0, round(.02 * RATE)))
    x = foot(13.274, 170, .84)
    add(x, foot(4.725, 139, .93), 25, .71)
    add(x, rubber(95, .74), 43, .13)
    layers["land"] = x

    # Thin cork and feather details under the existing earshot net and floor cues.
    x = layer(*dry["hall"], 70, 1.21, 350, 5900)
    x = np.pad(x, (0, round(.10 * RATE)))
    add(x, layer(*dry["c"], 55, 1.17, 740, 6400), 56, .24)
    add(x, layer(*dry["short"], 48, 1.37, 800, 4800), 96, .09)
    layers["floor"] = x
    layers["net-tape"] = layer(*dry["short"], 170, .86, 180, 3200)
    layers["net"] = layer(*dry["hall"], 200, .74, 300, 2450)


if __name__ == "__main__":
    load(Path(sys.argv[1]))
    prepare()
    path = HERE / "court-takes.flac"
    audio = np.concatenate([norm(y) * .90 for y in layers.values()])
    sf.write(path, audio, RATE, subtype="PCM_16")
    index = dict(rate=RATE, flacSha256=sha(path), counts={k: len(v) for k, v in layers.items()})
    index["strikes"] = {
        name: dict(take=take, recording=dry[take][0], start=dry[take][1], channel=ch)
        for name, (_, take, ch, *_) in contacts.items()
    }
    path.with_suffix(".json").write_text(json.dumps(index, indent=2) + "\n")
    print(f"{len(layers)} edited layers, {len(audio) / RATE:.3f} s")
