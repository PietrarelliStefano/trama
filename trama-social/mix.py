# Mix: voce sopra a tutto, effetti abbassati mentre parla la voce (sidechain), musica opzionale in ducking, -14 LUFS.
# Uso: python3 mix.py events.json video.mp4 out.mp4 [musica.mp3]
import json, subprocess, sys
ev = json.load(open(sys.argv[1])); video = sys.argv[2]; out = sys.argv[3]; music = sys.argv[4] if len(sys.argv) > 4 else None
vol = {'whoosh': 0.35, 'kick': 0.8, 'pop': 0.45, 'tick': 0.35, 'tile': 0.45, 'no': 0.4, 'yes': 0.45}
T = ev['total']
inputs = ['-i', video]; fx, vo = [], []
graph = []
for i, e in enumerate(ev['ev']):
    ms = int(e['t'] * 1000); idx = i + 1
    if e['s'].startswith('vo:'):
        inputs += ['-i', e['s'][3:]]
        # voce: pulizia, presenza, compressione leggera, livellata a -16 LUFS prima del mix
        graph.append(f"[{idx}:a]aformat=sample_rates=48000:channel_layouts=stereo,highpass=f=85,"
                     f"equalizer=f=250:t=q:w=1.2:g=-2,equalizer=f=3500:t=q:w=1.5:g=2,"
                     f"acompressor=threshold=-20dB:ratio=3:attack=8:release=120:makeup=2,"
                     f"loudnorm=I=-16:TP=-2:LRA=7,adelay={ms}|{ms}[v{i}]")
        vo.append(f"[v{i}]")
    else:
        inputs += ['-i', f"audio/{e['s']}.wav"]
        graph.append(f"[{idx}:a]aformat=sample_rates=48000:channel_layouts=stereo,volume={vol[e['s']]},adelay={ms}|{ms}[s{i}]")
        fx.append(f"[s{i}]")
if vo:
    graph.append(f"{''.join(vo)}amix=inputs={len(vo)}:normalize=0,apad,atrim=0:{T},asplit=3[voice][key1][key2]")
else:  # no voice (R2, R5): silent voice bus, so effects and music are not ducked
    graph.append(f"anullsrc=r=48000:cl=stereo,atrim=0:{T},asplit=3[voice][key1][key2]")
if fx:
    graph.append(f"{''.join(fx)}amix=inputs={len(fx)}:normalize=0,apad,atrim=0:{T}[fxraw]")
else:  # no effects (reels with voice and music only)
    graph.append(f"anullsrc=r=48000:cl=stereo,atrim=0:{T}[fxraw]")
graph.append("[fxraw][key1]sidechaincompress=threshold=0.03:ratio=4:attack=5:release=250[fx]")
if music:
    m = len(ev['ev']) + 1
    import os
    inputs += ['-ss', os.environ.get('MUSIC_SS', '0'), '-i', music]
    graph.append(f"[{m}:a]aformat=sample_rates=48000:channel_layouts=stereo,atrim=0:{T},volume=0.3,afade=t=out:st={T-1.5}:d=1.5[mraw]")
    graph.append("[mraw][key2]sidechaincompress=threshold=0.02:ratio=8:attack=20:release=400[mu]")
    graph.append("[voice][fx][mu]amix=inputs=3:normalize=0[pre]")
else:
    graph.append("[key2]anullsink")
    graph.append("[voice][fx]amix=inputs=2:normalize=0[pre]")
graph.append(f"[pre]atrim=0:{T},loudnorm=I=-14:TP=-1.5:LRA=11[a]")
cmd = ['ffmpeg', '-loglevel', 'error', '-y', *inputs, '-filter_complex', ';'.join(graph), '-map', '0:v', '-map', '[a]',
       '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest', out]
subprocess.run(cmd, check=True); print('ok', out)
