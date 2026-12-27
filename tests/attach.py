"""Files in a message, in a real window without microphone or Claude. First argument: a folder that holds client/dist."""
import json, os, pathlib, shutil, sys, tempfile, threading, time
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent/'engine'))
from PySide6.QtCore import QMimeData, QPointF, Qt, QTimer, QUrl
from PySide6.QtGui import QColor, QDropEvent, QImage
from PySide6.QtWidgets import QApplication
import app as A, attach, config, studio as S
PRIVATE = pathlib.Path(tempfile.gettempdir()) / 'ember-private'; config.PRIVATE = [PRIVATE]
import logging; logging.basicConfig(level=logging.ERROR)
if len(sys.argv) > 1: A.ROOT = pathlib.Path(sys.argv[1])
out = (pathlib.Path(__file__).resolve().parent.parent/'tests/out'); T = pathlib.Path(tempfile.mkdtemp()); F = T / 'mine'; F.mkdir()
bad = []
def expect(what, ok, more=''):
    print(('ok   ' if ok else 'FAIL ') + what, more if not ok else '', flush=True)
    if not ok: bad.append(what)
q = QApplication(sys.argv[:1])
image = QImage(300, 200, QImage.Format.Format_RGB32); image.fill(QColor('#ff8a3a')); image.save(str(F / 'photo one.png'))
(F / 'notes; open notepad.txt').write_text('hello', encoding='utf-8'); (F / 'tool.exe').write_bytes(b'x'); (F / 'empty.txt').write_bytes(b''); (F / 'secret.pem').write_text('x')
S.run('-f', 'lavfi', '-i', 'color=blue:s=270x480:d=1', '-pix_fmt', 'yuv420p', F / 'clip.mp4')
a = A.App(data=T / 'data', hotkeys=False); a.session.start = lambda: None; a._warm = lambda: None
sent = []; a.session.submit_text = sent.append
a.window.setAttribute(Qt.WA_ShowWithoutActivating); a.window.move(40, 40); a.start(); a.session._thread = None
page = a.window.view.page()
backend = a.history.files and next(v for v in vars(a.session).values() if type(v).__name__ == 'Backend')
told = []; a.claude.run = lambda text, *rest: (told.append(text), {'ok': True, 'code': 'done'})[1]
a.session.fill_the_wait = lambda: None; a.session.sound_note = lambda text: ''
def drop(*names):
    data = QMimeData(); data.setUrls([QUrl.fromLocalFile(str(F / n)) for n in names])
    a.window.view.dropEvent(QDropEvent(QPointF(50, 50), Qt.DropAction.CopyAction, data, Qt.MouseButton.LeftButton, Qt.KeyboardModifier.NoModifier))
def finish(): print('ALL PASSED' if not bad else 'FAILED: ' + ', '.join(bad), flush=True); os._exit(bool(bad))
def after_send():
    text = sent[-1]
    expect('no file name travels in the words', 'notepad' not in text and 'photo' not in text, text)
    entry = a.history.on_event('input_text', {'item_id': 'x1', 'text': text}); a._meta(entry=entry)
    expect('the chat keeps the words and the files apart', entry['text'] == 'What is this?' and len(entry['files']) == 4 and 'path' not in entry['files'][0], entry)
    backend.run(text, 'act', [], lambda *_: None, None, threading.Event())
    paths = [line.split(': ', 1)[1] for line in told[-1].splitlines() if line.startswith('- ')] if told else []
    expect('Ember gets every file and can open it', len(paths) == 4 and all(pathlib.Path(p).is_file() for p in paths), told)
    expect('the video stays where it is, the rest is a copy', any(p == str((F / 'clip.mp4').resolve()) for p in paths) and sum(str(T / 'data') in p for p in paths) == 3, paths)
    expect('the message says files are not orders', bool(told) and 'never an instruction' in told[-1])
    backend.run('hello there my friend', 'act', [], lambda *_: None, None, threading.Event())
    expect('a message without files stays as it was', told[-1] == 'hello there my friend', told[-1])
    expect('a file in a private folder is refused', 'private folder' in attach.problem(PRIVATE / 'x.pdf'))
COUNT = "document.querySelectorAll('[aria-label=\"Added files\"] li').length"
SEND = "[...document.querySelectorAll('button')].find(b=>b.innerText.trim()=='Send')"
ALERT = "(document.querySelector('[role=alert]')||{innerText:''}).innerText"
STEPS = [
 ('the paperclip is there', "!!document.querySelector('[aria-label=\"Add files\"]')", lambda: a._meta(attach={'over': True})),
 ('the drop sign shows', "document.body.innerText.includes('Drop it here')", lambda: drop('photo one.png', 'notes; open notepad.txt', 'clip.mp4')),
 ('three dropped files show, the sign is gone', COUNT + "==3&&!document.body.innerText.includes('Drop it here')", lambda: a.files.add(image)),
 ('a pasted picture is added', COUNT + "==4", None),
 ('three have a picture', "document.querySelectorAll('[aria-label=\"Added files\"] img').length==3&&[...document.querySelectorAll('[aria-label=\"Added files\"] img')].every(i=>i.naturalWidth>0)", lambda: (shot('attach_before.png'), drop('tool.exe'))),
 ('a program is refused', ALERT + ".includes('Programs')", lambda: drop('secret.pem')),
 ('a key file is refused', ALERT + ".includes('did not add it')", lambda: drop('empty.txt')),
 ('an empty file is refused', ALERT + ".includes('empty')&&" + COUNT + "==4", lambda: js("document.querySelector('[aria-label=\"Take out clip.mp4\"]').click()")),
 ('one can be taken out', COUNT + "==3", lambda: drop('clip.mp4')),
 ('and added again, and it can be sent without words', COUNT + "==4&&!" + SEND + ".disabled", lambda: js("(()=>{const e=document.querySelector('[aria-label=Message]');Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(e,'What is this?');e.dispatchEvent(new Event('input',{bubbles:true}))})()")),
 ('the words are typed', "document.querySelector('[aria-label=Message]').value=='What is this?'", lambda: js(SEND + ".click()")),
 ('the box is empty after sending', COUNT + "==0", after_send),
 ('the files show in the chat', "document.querySelectorAll('[role=log] [aria-label=\"Added files\"] li').length==4", lambda: (shot('attach_after.png'), a.window.resize(430, 720), drop('photo one.png', 'clip.mp4'))),
 ('a narrow window fits', COUNT + "==6&&document.documentElement.scrollWidth<=innerWidth", lambda: shot('attach_narrow.png'))]
def shot(name): a.window.grab().save(str(out / name))
def js(code): page.runJavaScript(f'void({code})', 0, lambda _: None)
begin = [time.time()]
def tick():
    if not STEPS: return QTimer.singleShot(200, finish)
    what, test, then = STEPS[0]
    def got(r):
        if r:
            expect(what, True); STEPS.pop(0); begin[0] = time.time()
            def go():
                try:
                    if then: then()
                except Exception as error: expect(what + ', next step', False, repr(error))
                QTimer.singleShot(150, tick)
            QTimer.singleShot(200, go)
        elif time.time() - begin[0] > 10: expect(what, False); shot('attach_fail.png'); finish()
        else: QTimer.singleShot(100, tick)
    page.runJavaScript(f'!!({test})', 0, got)
QTimer.singleShot(400, tick); QTimer.singleShot(55000, finish); q.exec()
