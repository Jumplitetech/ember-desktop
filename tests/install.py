"""The setup without sound or questions: what it writes, and whether the voice it got can speak. python install.py"""
import importlib.util, json, pathlib, re, sys, tempfile, threading
import numpy as np
ROOT = pathlib.Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location('ember_setup', ROOT / 'tools/setup.py'); S = importlib.util.module_from_spec(spec); spec.loader.exec_module(S)
bad = []
def expect(what, ok, more=''):
    print(('ok   ' if ok else 'FAIL ') + what, more, flush=True)
    if not ok: bad.append(what)
T = pathlib.Path(tempfile.mkdtemp()); (T / 'ember').mkdir()
S.write_settings(T, {'name': 'Ana "A" Test', 'business': 'Test Bakery', 'does': 'Bread and {cakes}.', 'tone': ''})
mine = json.loads((T / 'ember.json').read_text(encoding='utf-8')); profile = T / 'ember/BUSINESS.md'
expect('the business is in the settings', 'Test Bakery' in mine['about'] and 'Bread and {cakes}.' in mine['about'])
expect('the profile has the answers', 'Test Bakery' in profile.read_text(encoding='utf-8')); expect('what was skipped is marked', '[not filled in]' in profile.read_text(encoding='utf-8'))
profile.write_text('my own text', encoding='utf-8'); mine['projects'] = 'X:/mine'; (T / 'ember.json').write_text(json.dumps(mine), encoding='utf-8')
S.write_settings(T, {}); again = json.loads((T / 'ember.json').read_text(encoding='utf-8'))
expect('a second run keeps your changes', profile.read_text(encoding='utf-8') == 'my own text' and again == mine)
sys.path.insert(0, str(ROOT / 'engine'))
import brain, config
skills = re.findall(r'[A-Za-z]:/[^:]*?SKILL\.md', brain.RULES); expect('every skill Ember is told about is there', len(skills) == 9 and all(pathlib.Path(p).exists() for p in skills), str(len(skills)))
if (config.ROOT / 'voices').exists():
    import voice as V
    class Keep:
        def __init__(s): s.c = []; s.r = 0
        def begin(s): pass
        def enqueue(s, x, r): s.c.append(np.asarray(x)); s.r = r
        def end(s): pass
        def drain(s): pass
        def stop(s): pass
    keep = Keep(); quick = V.load('ember', keep); quick._stop = threading.Event(); quick._synthesize('Your invoice is ready, and it is in the invoices folder.')
    sound = np.concatenate(keep.c) if keep.c else np.zeros(1); seconds = len(sound) / (keep.r or 1)
    expect('the voice speaks', 1.5 < seconds < 8 and float(np.abs(sound).max()) > .05, f'{seconds:.1f} s')
else: print('     no voices folder, so the voice was not tried')
print('ALL PASSED' if not bad else 'FAILED: ' + ', '.join(bad)); sys.exit(bool(bad))
