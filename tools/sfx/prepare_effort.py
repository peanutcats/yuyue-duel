"""Edit verified human effort takes. Only needed to change the voice direction."""
from pathlib import Path
import hashlib
import json
import sys

import numpy as np
from scipy import signal
import soundfile as sf
import soxr

HERE = Path(__file__).resolve().parent
RATE = 44100
# Trim points in seconds. Each family includes different consonants and releases.
CUTS = {
    'M': [.044, 1.56, 3.45, 4.86, 6.74, 7.21, 8.56, 11., 13.25, 16.17, 16.65,
          17.78, 19.92, 20.81, 21.79, 23.01, 23.82, 24.19, 25.81, 27., 27.42, 28.15],
    'A': [.045, 1.45, 2.70, 3.87, 5.11, 6.28, 7.60, 8.72, 9.91, 11.16, 12.44, 13.66, 14.77],
    'F': [.12, .938, 2.05, 3.07, 3.71, 4.82, 6.73, 7.39, 11.13, 11.85, 13.55],
    'J': [.01], 'H': [.04], 'B': [0], 'V': [.019], 'S': [.17],
    'G': [.05], 'X': [.05], 'E': [.024], 'T': [.028],
}
# Character, accent (smash), short attack (drive), recovery (save),
# vocal tract shift in semitones, presence boost in dB, breath proportion.
ROLES = [
    ('lingfeng', 'M6', 'M14', 'J', 1.25, 2, .22),
    ('canglan', 'G', 'F2', 'F7', -2.0, -2, .23),
    ('xiaohong', 'M7', 'M12', 'M5', -.6, 1, .12),
    ('ranran', 'F4', 'F0', 'F6', .35, 2, .27),
    ('ruibao', 'A5', 'A4', 'A1', -1.6, 1, .32),
    ('xingxing', 'E', 'F1', 'F2', .8, 1, .16),
    ('dingding', 'J', 'M16', 'S', .55, 1, .19),
    ('houzi', 'V', 'M13', 'M10', 1.7, 3, .30),
    ('lu', 'M8', 'M4', 'M17', -1.0, -1, .14),
    ('laochen', 'M9', 'M5', 'H', -1.9, -2, .24),
    ('guoge', 'T', 'A10', 'A3', -2.3, 2, .29),
    ('tianchu', 'M3', 'M2', 'M19', -1.35, -2, .13),
    ('zhu', 'A0', 'A3', 'A1', -.7, -3, .20),
    ('bobo', 'A11', 'H', 'A10', -1.4, -1, .28),
    ('miaomiao', 'X', 'F0', 'F3', -.45, 3, .16),
    ('mage', 'M11', 'M17', 'M20', -.9, 2, .22),
    ('nan', 'A4', 'M20', 'A3', -2.1, -2, .15),
    ('zhuzhu', 'F8', 'F1', 'F7', -2.55, -1, .20),
    ('sun', 'A6', 'A10', 'A2', -2., 0, .38),
    ('dong', 'A2', 'A3', 'A12', -1.2, -2, .24),
    ('pupil', 'M0', 'J', 'M13', 3.25, 3, .17),
    ('linyu', 'B', 'M1', 'M4', .75, 1, .24),
    ('muqiu', 'G', 'F2', 'F6', .65, -2, .31),
    ('xiaoguan', 'M15', 'M19', 'S', -.4, -1, .27),
    ('tengzong', 'M18', 'M16', 'M5', 1.35, 3, .24),
]


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def load(root):
    sources = {}
    for key, s in json.loads((HERE / 'effort-sources.json').read_text())['sources'].items():
        path = root / (s['page'].split('/')[-1] + '.mp3')
        if sha(path) != s['sha256']:
            raise ValueError('Unexpected original recording: ' + str(path))
        x, sr = sf.read(path, always_2d=True)
        mono = soxr.resample(x.mean(axis=1), sr, RATE)
        sources[key] = signal.sosfilt(signal.butter(2, [108, 10300], 'bandpass', fs=RATE, output='sos'), mono)
    return sources


def trim(sources, key, speed, length):
    start = round(RATE * CUTS[key[0]][int(key[1:] or 0)])
    x = sources[key[0]][start:start + round(length * speed) + 64]
    y = soxr.resample(x, RATE * speed, RATE)[:length]
    return np.pad(y / max(abs(y)), (0, length - len(y)))


def edit(sources, key, kind, semitones, presence, breath, air):
    speed = 2 ** ((semitones + [0, .4, -.55][kind]) / 12)
    # Preserve the vowel under the string decay. Saves get a longer air release.
    length = round(RATE * [.296, .168, .226][kind] / speed)
    t = np.arange(length) / RATE
    y = trim(sources, key, speed, length)
    bright = signal.sosfiltfilt(signal.butter(1, 1550, 'highpass', fs=RATE, output='sos'), y)
    y += (10 ** (presence / 20) - 1) * bright
    h = trim(sources, air, speed * (.8 if kind == 2 else 1), length)
    y += breath * [.38, .8, 1.45][kind] * h
    y *= np.sin(np.minimum(t / .007, 1) * np.pi / 2) ** 2
    y *= np.sin(np.minimum((t[-1] - t) / [.077, .044, .055][kind], 1) * np.pi / 2) ** 2
    # Brief reflections in the same room. Leave the first few ms to the racket.
    dry = y.copy()
    for delay, level in [(.013, .095), (.024, .052)]:
        n = round(delay * RATE)
        y[n:] += dry[:-n] * level
    y = np.pad(y, (round(.006 * RATE), 0))
    y[-400:] *= np.linspace(1, 0, 400)
    # Keep different crest factors at comparable short-term energy.
    rms = np.sqrt(np.max(signal.convolve(y*y, np.ones(2646)/2646, 'same')))
    return y * min(.61 / max(abs(y)), .134 / rms)


def main(root):
    sources = load(root)
    samples = {}
    for i, (role, smash, drive, save, shift, presence, breath) in enumerate(ROLES):
        for kind, (suffix, key) in enumerate(zip(('', '-drive', '-save'), (smash, drive, save))):
            air = ['F5', 'F9', 'F10'][(i + kind) % 3]
            samples['voice-' + role + suffix] = edit(sources, key, kind, shift, presence, breath, air)
    archive = HERE / 'effort-takes.flac'
    sf.write(archive, np.concatenate(list(samples.values())), RATE, subtype='PCM_16')
    index = dict(rate=RATE, flacSha256=sha(archive), counts={k: len(v) for k, v in samples.items()})
    (HERE / 'effort-takes.json').write_text(json.dumps(index, indent=2) + '\n')


if __name__ == '__main__':
    main(Path(sys.argv[1]))
