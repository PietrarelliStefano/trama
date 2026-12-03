# Synthesised SFX for the reels (48 kHz stereo WAV). Designed to sound like real foley, not beeps.
import numpy as np
from scipy.signal import butter, sosfilt
from scipy.io import wavfile

R = 48000
rng = np.random.default_rng(7)


def t_(d):
    return np.arange(int(d * R)) / R


def bp(x, lo, hi, order=4):
    return sosfilt(butter(order, [lo, hi], 'band', fs=R, output='sos'), x)


def lp(x, f, order=4):
    return sosfilt(butter(order, f, 'low', fs=R, output='sos'), x)


def hp(x, f, order=2):
    return sosfilt(butter(order, f, 'high', fs=R, output='sos'), x)


def env(t, a, d):
    return np.minimum(t / a, 1.0) * np.exp(-np.maximum(t - a, 0) / d)


def save(name, x, width=0.0, peak=0.89):
    x = x / (np.max(np.abs(x)) + 1e-9) * peak
    if width > 0:  # tiny decorrelation for a bit of stereo
        d = int(0.0007 * R)
        r = np.concatenate([np.zeros(d), x[:-d]])
        st = np.stack([x, (1 - width) * x + width * r], 1)
    else:
        st = np.stack([x, x], 1)
    fade = int(0.004 * R)
    st[-fade:] *= np.linspace(1, 0, fade)[:, None]
    wavfile.write(f'audio/{name}.wav', R, (st * 32767).astype(np.int16))


# kick: leather slap on the ball + low thump of the ball body
t = t_(0.45)
slap = bp(rng.standard_normal(t.size), 900, 4200) * env(t, 0.0008, 0.012)
body = np.sin(2 * np.pi * (95 + 120 * np.exp(-t * 60)) * t) * env(t, 0.002, 0.06)
tail = lp(rng.standard_normal(t.size), 600) * env(t, 0.003, 0.05) * 0.4
save('kick', 0.9 * slap + 1.0 * body + tail)

# whoosh: noise through a band that sweeps up and back, bell-shaped envelope
t = t_(0.6)
n = rng.standard_normal(t.size)
out = np.zeros_like(n)
blocks = 24
for i in range(blocks):
    a, b = i * t.size // blocks, (i + 1) * t.size // blocks
    k = i / (blocks - 1)
    c = 400 + 2600 * np.sin(np.pi * k) ** 1.5
    out[a:b] = bp(n, c * 0.6, min(c * 1.6, 20000), 2)[a:b]
shape = np.sin(np.pi * np.clip(t / 0.6, 0, 1)) ** 2.2
save('whoosh', lp(out * shape, 9000), width=0.35)

# pop: wooden tap for A / B / C and the focus ring
t = t_(0.18)
tap = np.sin(2 * np.pi * 880 * t) * env(t, 0.0005, 0.018) + 0.5 * np.sin(2 * np.pi * 1760 * t) * env(t, 0.0005, 0.008)
click = hp(rng.standard_normal(t.size), 3000) * env(t, 0.0002, 0.0015) * 0.6
save('pop', tap + click)

# tick: lighter, drier tap (pressure starts)
t = t_(0.1)
save('tick', np.sin(2 * np.pi * 1350 * t) * env(t, 0.0003, 0.01) + hp(rng.standard_normal(t.size), 4000) * env(t, 0.0002, 0.001) * 0.5)

# no: short referee whistle (pea trill ~ 28 Hz on a 2.9 kHz tone, with breath)
t = t_(0.42)
trill = 0.65 + 0.35 * np.sin(2 * np.pi * 28 * t)
tone = np.sin(2 * np.pi * (2900 + 25 * np.sin(2 * np.pi * 28 * t)) * t) + 0.25 * np.sin(2 * np.pi * 5800 * t)
breath = bp(rng.standard_normal(t.size), 2000, 6000) * 0.15
e = np.minimum(t / 0.015, 1) * np.minimum((0.42 - t) / 0.06, 1)
save('no', lp((tone * trill + breath) * e, 9000), peak=0.6)

# yes: two soft mallet notes going up (fifth), warm
t = t_(0.7)
def note(f, at):
    tt = np.clip(t - at, 0, None)
    on = (t >= at)
    return on * (np.sin(2 * np.pi * f * tt) + 0.3 * np.sin(2 * np.pi * 2 * f * tt)) * env(tt + 1e-6, 0.004, 0.18)
save('yes', lp(note(587.3, 0) + note(880, 0.09), 5000), width=0.3, peak=0.7)

# tile: soft rising tone for the end card
t = t_(0.5)
save('tile', lp(note(440, 0)[: t.size] + 0.8 * note(659.3, 0.07)[: t.size], 4000), width=0.3, peak=0.6)
print('ok')
