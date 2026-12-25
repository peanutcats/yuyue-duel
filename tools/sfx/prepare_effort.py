"""Edit verified human effort takes. Only needed to change the voice direction."""
from pathlib import Path
import argparse
import hashlib
import json
import os
import subprocess
import sys

import numpy as np
import parselmouth as pm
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
    'J': [.01], 'H': [.04], 'V': [.019], 'S': [.17],
    'G': [.05], 'X': [.05], 'E': [.024],
}
CAST = json.loads((HERE / 'effort-cast.json').read_text())
# Suffix, dry duration, output pitch relative to the role, vocal air, peak target (ms).
STROKES = [
    ('',       .254, 1.00, .58, 66),
    ('-drive', .151,  .91, .72, 43),
    ('-save',  .227,  .85, 1.7, 74),
    ('-clear', .197,  .87, 1.2, 59),
    ('-jump',  .279, 1.06, .62, 75),
]


def render_layers(work, sfx):
    # SFX models the athlete's mouth shape without introducing another pitched
    # voice. Earshot supplies turbulent air, never an entire pant on each hit.
    project = dict(schema='sound-effects/1', title='羽跃 · 角色气声层', seed=8631,
                   variants=1, channels=1, voices={}, sounds=[],
                   level=dict(mode='match', target_lufs=-22, ceiling_dbtp=-3, limit_db=3))
    for role, v in CAST.items():
        project['voices'][role] = dict(kind='whisper', size=v['size'], rate=7.0*v['pace'])
        project['sounds'].append(dict(id=role, category='voice', notes=v['note'], layers=[{
            'source':dict(type='voice', voice=role, syllables=[v['vowel']]),
            'env':dict(attack=.012, hold=.041, decay=.122),
            'filter':dict(type='highpass', cutoff=235)
        }]))
    path = work / 'breath-shapes.json'
    path.write_text(json.dumps(project, ensure_ascii=False, indent=2))
    subprocess.run([sys.executable, sfx, 'validate', path], check=True)
    subprocess.run([sys.executable, sfx, 'render', path, '--output', work / 'mouth'], check=True)
    subprocess.run([os.environ.get('EARSHOT', 'earshot'), 'make', '--spec', HERE / 'effort-breath.json',
                    '--mono', '--format', 'wav', '-o', work / 'breath'], check=True)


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


def frames(seconds):
    return round(RATE * seconds)


def read_mono(path):
    x, sr = sf.read(path)
    if x.ndim != 1 or not np.isfinite(x).all() or np.max(abs(x)) < .001:
        raise ValueError('Invalid layer ' + str(path))
    return soxr.resample(x, sr, RATE)


def envelope(x, seconds=.018):
    w = np.hanning(frames(seconds))
    return np.sqrt(np.maximum(0, signal.fftconvolve(x*x, w/w.sum(), 'same')))


def level(x):
    return x / max(envelope(x, .050).max(), 1e-5)


def performance(sources, key, role, pitch, peak, length):
    # Maintain the recorded pitch trajectory. Adjust vocal-tract length and
    # fundamental independently so older players need not speak in slow motion.
    start = frames(CUTS[key[0]][int(key[1:] or 0)])
    raw = sources[key[0]][start:start+frames(.315)]
    raw = np.pad(raw, (frames(.03), frames(.04)))
    voice = pm.Sound(raw, RATE)
    track = voice.to_pitch_ac(pitch_floor=85, pitch_ceiling=620, time_step=.004,
                              silence_threshold=.07, voicing_threshold=.45)
    f = track.selected_array['frequency']
    voiced = f[f > 0]
    native_size = .85 if key[0] in 'FGXE' else 1.
    formant = np.clip(native_size / role['size'], .88, 1.23)
    if len(voiced) >= 13:
        target = np.clip(pitch, np.median(voiced)*.64, np.median(voiced)*1.36)
        y = pm.praat.call([voice, track], 'Change gender', formant, target, .82, 1.).values[0]
    else:
        # A whispered or noisy save has no steady pitch to shift.
        y = soxr.resample(raw, RATE * formant, RATE)
    # Advance a long inhalation rather than waiting for it after contact.
    e = envelope(y)
    onset = np.flatnonzero(e > e.max()*.08)[0]
    cut = max(0, onset-frames(.005), np.argmax(e)-frames(peak*.001))
    x = np.pad(y[cut:cut+length], (0, max(0, cut + length - len(y))))
    detail = signal.sosfiltfilt(signal.butter(1, 1350, 'highpass', fs=RATE, output='sos'), x)
    return level(x + (10**(role['edge']/20) - 1)*detail)


def edit(role, kind, sources, mouth, breaths, seed):
    _, seconds, pitch, air, peak = STROKES[kind]
    length = frames(seconds / role['pace'])
    t = np.arange(length)/length
    pm.praat.run(f'random_initializeWithSeedUnsafelyButPredictably ({seed})')
    body = performance(sources, role['takes'][kind], role, role['hz'] * pitch, peak, length)
    # The whisper articulates the opening. The independent exhalation keeps
    # its natural turbulence on the release, longest on an emergency save.
    mouth = np.pad(mouth[:length], (0, max(0, length-len(mouth))))
    air_at = [.18, 1.55, 2.23, 3.50, 4.38, 5.67][seed % 6]
    start = frames(air_at - seconds*.48)
    air_take = breaths[(seed // 6) % 4][start:start+length]
    breath = .54*level(mouth) + .72*level(air_take)*np.sin(np.pi*t)**1.4
    x = body + breath * role['air'] * air
    # Leave a small, force-independent window at the front for the dry strings.
    x *= np.sin(np.minimum(t/.042, 1)*np.pi/2)**2
    x *= np.cos(np.maximum(0, (t-.52)/.48)*np.pi/2)**2
    wet = np.pad(x, (0, frames(.023)))
    for delay, gain in [(.014, .075), (.023, .041)]:
        offset = frames(delay)
        wet[offset:offset+length] += x * gain
    wet = np.pad(wet, (frames(.008), 0))
    wet = signal.sosfiltfilt(signal.butter(2, 100, 'highpass', fs=RATE, output='sos'), wet)
    wet[:frames(.006)] = 0
    wet[-320:] *= np.linspace(1, 0, 320)**2
    gain = (.87 if role['size'] < .76 else 1) * (1 + role['expression']*.6)
    return wet * min(.615/max(abs(wet)), gain*.14/envelope(wet, .060).max())


def main():
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument('recordings', type=Path)
    args.add_argument('work', type=Path)
    args.add_argument('--sfx', type=Path, help='Render fresh sound-effects and earshot layers')
    args.add_argument('--pack', action='store_true', help='Replace the offline release archive')
    opt = args.parse_args()
    work = opt.work
    work.mkdir(exist_ok=True, parents=True)
    if opt.sfx:
        render_layers(work, opt.sfx)
    sources = load(opt.recordings)
    breaths = [read_mono(work/'breath'/f'court_air_{i}.wav') for i in range(1, 5)]
    samples = {}
    (work/'mix').mkdir(exist_ok=True)
    for role, settings in CAST.items():
        if len(set(settings['takes'])) != len(STROKES) or len(settings['takes']) != len(STROKES):
            raise ValueError('Expected a different recording trim per stroke for ' + role)
        mouth = read_mono(work/'mouth'/'master'/f'{role}_01.wav')
        for kind, (suffix, *_rest) in enumerate(STROKES):
            key = f'voice-{role}{suffix}'
            seed = int.from_bytes(hashlib.sha256(key.encode()).digest()[:3], 'little')
            y = edit(settings, kind, sources, mouth, breaths, seed)
            if not np.isfinite(y).all() or not .1 < max(abs(y)) < .65:
                raise ValueError('Invalid effort take: ' + key)
            # WAV and FLAC backends round floating samples differently.
            # Quantize once so local previews match the packed source exactly.
            y = np.rint(y * 32768).astype(np.int16)
            sf.write(work/'mix'/(key+'.wav'), y, RATE, subtype='PCM_16')
            samples[key] = y
    if opt.pack:
        archive = HERE / 'effort-takes.flac'
        sf.write(archive, np.concatenate(list(samples.values())), RATE, subtype='PCM_16')
        index = dict(rate=RATE, flacSha256=sha(archive), castSha256=sha(HERE/'effort-cast.json'),
                     counts={k:len(v) for k,v in samples.items()})
        (HERE/'effort-takes.json').write_text(json.dumps(index, indent=2)+'\n')


if __name__ == '__main__':
    main()
