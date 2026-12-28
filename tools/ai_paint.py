"""Portraits for 銀海戰記 with the local Animagine XL pipeline (C:/LongmenTactics/tools/ai_art.py, ai_cut.py).

    C:/sdenv/Scripts/python tools/ai_paint.py [ids|all] [seed]
        art/ai/<id>_portrait.png   painting 896 x 1152
        art/cut/<id>.webp          cut 384 x 384
Work already on disk is skipped.
"""
import json, os, sys, time
sys.path.insert(0, 'C:/LongmenTactics/tools')
import ai_art
from ai_cut import portrait as cut_portrait

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ART = os.path.join(ROOT, 'art')
# science fiction pilots: modern clothes are fine; keep fantasy armour and glowing bits out
ai_art.NEG = ai_art.NEG.replace('modern clothes, ', '') + ', fantasy armor, glowing, sparkles, medieval'


def prompt(c):
    face = c.get('face', '')
    neg = ai_art.PLAIN_NEG if face.startswith('!') else ''
    face = face.lstrip('!')
    return f"{c['ptags']}{', ' + face if face else ''}, solo, upper body, looking at viewer, white background, muted colors, {ai_art.QUALITY}", neg


def main():
    cast = json.load(open(os.path.join(ART, 'cast.json'), encoding='utf-8'))
    if len(sys.argv) > 1 and sys.argv[1] != 'all':
        cast = {k: v for k, v in cast.items() if k in sys.argv[1].split(',')}
    seed = int(sys.argv[2]) if len(sys.argv) > 2 else 11
    sfx = '' if seed == 11 else f'_{seed}'
    todo = [k for k in cast if not os.path.exists(os.path.join(ART, 'ai', f'{k}_portrait{sfx}.png'))]
    P, t0 = None, time.time()
    for i, k in enumerate(todo):
        P = P or ai_art.pipe(False)
        pr, neg = prompt(cast[k])
        img = ai_art.paint(P, pr, 896, 1152, seed, False, neg)
        img.save(os.path.join(ART, 'ai', f'{k}_portrait{sfx}.png'))
        cut_portrait(img).save(os.path.join(ART, 'cut', f'{k}{sfx}.webp'), quality=88)
        print(f'portrait {i + 1}/{len(todo)} {k} {time.time() - t0:.0f}s', flush=True)


if __name__ == '__main__':
    main()
