"""Shows the fire in every state in a window of its own, without microphone or Claude. First argument: a folder that holds client/dist."""
import json, sys, time, tempfile, pathlib
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parent.parent/'engine'))
from PySide6.QtWidgets import QApplication
from PySide6.QtCore import QTimer, Qt
import app as A
if len(sys.argv)>1: A.ROOT=pathlib.Path(sys.argv[1])
out=(pathlib.Path(__file__).resolve().parent.parent/'tests/out'); out.mkdir(exist_ok=True)
q=QApplication(sys.argv[:1]); a=A.App(data=pathlib.Path(tempfile.mkdtemp()),hotkeys=False)
a.session.start=lambda:None; a._warm=lambda:None; a.keys={'push_to_talk':'ctrl+alt+j'}
a.window.setAttribute(Qt.WA_ShowWithoutActivating); a.window.move(40,40); a.start(); a.session._thread=None
page=a.window.view.page(); bad=[]; tries=[0]; seen={}
def js(code,then=lambda r:None): page.runJavaScript(code,0,then)
def expect(what,ok):
    print(('ok   ' if ok else 'FAIL ')+what,flush=True)
    if not ok: bad.append(what)
def shot(n): a.window.grab().save(str(out/n))
FIRE="(()=>{const c=document.querySelector('.hearth canvas'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let h=0,r=0,b=0;for(let i=0;i<d.length;i+=4){h=(h*31+d[i]+d[i+1]*3+d[i+2]*7)|0;if(d[i+3]>150){r+=d[i];b+=d[i+2]}}return JSON.stringify([h,r,b,document.querySelector('.hearth p').textContent])})()"
def look(name): js(FIRE,lambda r:seen.__setitem__(name,json.loads(r)))
def sound(who): a.bridge.emit_json({'type':'audio','who':who,'rms':0.07})
S=lambda **k:a._meta(state={'mic_muted':False,**k})
def fill():
    e=lambda i,who,text,**k:a._meta(entry={'id':i,'who':who,'at':time.time()-83,'text':text,'status':'completed',**k})
    e('1','you','What does each computer do?',by='voice',status='sent')
    e('2','assistant','Here is the plan.\n\n**Who does what**\n\n| Machine | Job |\n| --- | --- |\n| Desktop | **Pictures** |\n| Laptop | Videos |\n\n1. Test first\n2. Then split\n\n- Keep it `simple`\n- <b>not html</b> 2 * 3 * 4')
def job(status): a._meta(entry={'id':'4','who':'assistant','at':time.time()-83,'text':'I start with the script.','status':status,'actions':[{'id':'c','label':'Read the plan','detail':'','kind':'','state':'done'},{'id':'d','label':'Make the pictures for the video','detail':'','kind':'','state':'running'}]})
STEPS=[(300,fill),(100,lambda:S(listening=True)),(2500,lambda:(shot('fire_listening.png'),look('l1'))),(1500,lambda:look('l2')),
 (50,lambda:(job('working'),S(listening=True,acting=True))),(2500,lambda:(shot('fire_working.png'),look('w1'))),(300,lambda:look('w2')),
 (50,lambda:S(speaking=True)),(1500,lambda:sound('assistant')),(60,lambda:(shot('fire_speaking.png'),look('s1'))),(300,lambda:look('s2')),
 (50,lambda:a._meta(question={'response_id':'r','prompt':'Set up the folder','options':['Allow',"Don't allow"],'detail':'','voice':False})),(1500,lambda:(shot('fire_asking.png'),look('a1'))),
 (50,lambda:(a._meta(question=None),job('completed'),a._meta(state={'mic_muted':True}))),(2500,lambda:(shot('fire_ready.png'),look('r1'))),
 (50,lambda:js("(()=>{const t=document.body.innerText;return JSON.stringify([!!document.querySelector('table td strong'),!t.includes('**'),t.includes('<b>not html</b> 2 * 3 * 4')])})()",lambda r:seen.__setitem__('rich',json.loads(r)))),
 (50,lambda:a.window.resize(430,720)),(900,lambda:(shot('fire_narrow.png'),js("document.documentElement.scrollWidth<=innerWidth",lambda r:seen.__setitem__('narrow',r)))),
 (50,lambda:a.window.resize(900,520)),(900,lambda:(shot('fire_low.png'),js("getComputedStyle(document.querySelector('.hearth')).display=='none'&&getComputedStyle(document.querySelector('.small-fire')).display=='block'",lambda r:seen.__setitem__('low',r)))),(500,q.quit)]
def step():
    if STEPS: w,do=STEPS.pop(0); QTimer.singleShot(w,lambda:(do(),step()))
def ready(r):
    if r: return step()
    tries[0]+=1
    if tries[0]>100: expect('the window opened',False); return q.quit()
    QTimer.singleShot(200,wait)
def wait(): js("!!document.querySelector('.hearth canvas')",ready)
wait(); q.exec(); g=seen.get
print({k:v for k,v in seen.items()})
if g('l1') and g('r1'):
    expect('listening stands still',g('l1')[0]==g('l2')[0]); expect('listening is warm',g('l1')[1]>g('l1')[2]*1.5)
    expect('working moves',g('w1')[0]!=g('w2')[0]); expect('working is blue',g('w1')[2]>g('w1')[1]*1.5)
    expect('speaking moves',g('s1')[0]!=g('s2')[0]); expect('speaking is warm',g('s1')[1]>g('s1')[2]*1.5)
    expect('titles',[g(k)[3] for k in('l1','w1','s1','a1','r1')]==["I'm listening",'Working on it','Speaking','I need your OK','Ready when you are'])
    expect('bold and tables, no html',all(g('rich') or [0])); expect('narrow window',bool(g('narrow'))); expect('low window',bool(g('low')))
else: expect('all states were seen',False)
print('ALL PASSED' if not bad else 'FAILED: '+', '.join(bad)); sys.exit(bool(bad))
