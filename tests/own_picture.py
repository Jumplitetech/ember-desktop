"""The person's own picture in a real window, without microphone or Claude. First argument: a folder that holds client/dist."""
import os, pathlib, sys, tempfile, time
ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'engine'))
from PySide6.QtCore import Qt
from PySide6.QtGui import QColor, QImage
from PySide6.QtWidgets import QApplication
import app as A
if len(sys.argv) > 1: A.ROOT = pathlib.Path(sys.argv[1])
out = ROOT / 'tests/out'; out.mkdir(exist_ok=True); T = pathlib.Path(tempfile.mkdtemp()); bad = []
def expect(what, ok, more=''):
    print(('ok   ' if ok else 'FAIL ') + what, more, flush=True)
    if not ok: bad.append(what)
q = QApplication(sys.argv[:1]); a = A.App(data=T / 'data', hotkeys=False); a.session.start = lambda: None; a._warm = lambda: None
notices = []; meta = a._meta; a._meta = lambda **k: (notices.append(k.get('notice')), meta(**k))
a.window.setAttribute(Qt.WA_ShowWithoutActivating); a.window.move(40, 40); a.start(); a.session._thread = None
page = a.window.view.page()
def pump(seconds):
    end = time.time() + seconds
    while time.time() < end: q.processEvents(); time.sleep(.002)
def ask(code):
    got = []; page.runJavaScript(code, 0, got.append); end = time.time() + 5
    while not got and time.time() < end: q.processEvents(); time.sleep(.002)
    return got[0] if got else None
def wait(code, limit=10):
    end = time.time() + limit
    while time.time() < end:
        if ask(f'!!({code})'): return True
        pump(.1)
    return False
IMG = "document.querySelector('.hearth [data-look=avatar] img')"
expect('it starts as the fire', wait("document.querySelector('.hearth canvas')")); pump(1); a.window.grab().save(str(out / 'public_fire.png'))
a.on_message({'type': 'metadata', 'data': {'look': 'own'}}); pump(.5)
expect('without a picture it stays the fire', ask("!!document.querySelector('.hearth canvas')"))
ask("[...document.querySelectorAll('button')].find(b=>b.innerText.trim()=='Settings').click()")
expect('Settings offers to choose a picture', wait("[...document.querySelectorAll('aside button')].find(b=>b.innerText.trim()=='Choose a picture')"))
(T / 'broken.png').write_text('no picture'); a.use_avatar(str(T / 'broken.png'))
expect('a broken file is refused', not a.picture.exists() and any('could not be read' in (n or '') for n in notices))
wide = QImage(1600, 900, QImage.Format.Format_RGB32); wide.fill(QColor('#20a060')); wide.setText('Author', 'secret name'); wide.save(str(T / 'mine.png')); a.use_avatar(str(T / 'mine.png'))
kept = QImage(str(a.picture)); expect('a square copy is kept', (kept.width(), kept.height()) == (768, 768)); expect('without the notes of the original', 'Author' not in kept.textKeys())
expect('the picture is shown', wait(f"{IMG} && {IMG}.naturalWidth==768")); expect('the choice is kept', A.Settings(T / 'data/settings.json')['look'] == 'own')
a.window.grab().save(str(out / 'public_settings.png')); ask("[...document.querySelectorAll('aside button')].find(b=>b.innerText.trim()=='Close').click()")
meta(state={'mic_muted': False, 'speaking': True}); pump(.5); shadow = f"{IMG}.parentElement.style.boxShadow"; quiet = ask(shadow)
a.bridge.emit_json({'type': 'audio', 'who': 'assistant', 'rms': .16, 'pitch': 800}); pump(.08); expect('the ring glows with the voice', ask(shadow) != quiet)
a.window.grab().save(str(out / 'public_avatar.png'))
a.on_message({'type': 'metadata', 'data': {'look': 'avatar'}}); expect("Ember's avatar shows", wait("document.querySelector('.hearth canvas[data-look=avatar]')"))
pump(1.5); expect('the graphics card draws it', ask("!document.querySelector('.hearth canvas').classList.contains('invisible')")); a.window.grab().save(str(out / 'public_ember.png'))
def face():
    got = a.window.grab().toImage().scaled(560, 390); return bytes(got.constBits())
still = face(); pump(.5); expect('it moves', face() != still)
a.on_message({'type': 'metadata', 'data': {'look': 'fire'}}); expect('back to the fire', wait("document.querySelector('.hearth canvas:not([data-look])')"))
print('ALL PASSED' if not bad else 'FAILED: ' + ', '.join(bad), flush=True); os._exit(bool(bad))
