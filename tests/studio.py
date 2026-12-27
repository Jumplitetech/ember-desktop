"""The video workspace without a window: makes a small test video, edits it, and looks at the result."""
import sys, time, json, queue, tempfile, pathlib, subprocess, hashlib
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parent.parent/'engine'))
from PySide6.QtWidgets import QApplication
import studio as S
q=QApplication(sys.argv[:1]); T=pathlib.Path(tempfile.mkdtemp()); P=T/'projects'; O=P/'demo'/'out'; O.mkdir(parents=True)
bad=[]
def expect(what,ok,more=''):
    print(('ok   ' if ok else 'FAIL ')+what,more,flush=True)
    if not ok: bad.append(what)
src=O/"001-it's a test.mp4"  # red, then green at 2 s, then blue at 4 s, with a tone
S.run('-f','lavfi','-i','color=red:s=540x960:r=30:d=2','-f','lavfi','-i','color=lime:s=540x960:r=30:d=2','-f','lavfi','-i','color=blue:s=540x960:r=30:d=2','-f','lavfi','-i','sine=440:d=6','-filter_complex','[0][1][2]concat=n=3:v=1[v]','-map','[v]','-map','3:a','-pix_fmt','yuv420p',src)
S.run('-f','lavfi','-i','color=white:s=400x300:r=25:d=1',T/'clip.mp4'); S.run('-f','lavfi','-i','color=yellow:s=100x100:d=1','-frames:v',1,T/'pic.png'); S.run('-f','lavfi','-i','sine=880:d=1',T/'beep.wav')
def at(f,t,x,y):
    r=subprocess.run([S.FFMPEG,'-loglevel','error','-ss',str(t),'-i',str(f),'-frames:v','1','-f','rawvideo','-pix_fmt','rgb24','-'],capture_output=True).stdout
    i=(int(y*960)*540+int(x*540))*3; return tuple(r[i:i+3])
def loud(f,a,b):
    r=subprocess.run([S.FFMPEG,'-loglevel','error','-ss',str(a),'-t',str(b-a),'-i',str(f),'-vn','-ac','1','-f','s16le','-'],capture_output=True).stdout
    import numpy as np; return float(np.sqrt(np.mean((np.frombuffer(r,np.int16)/32768.)**2)))
near=lambda c,d:all(abs(a-b)<40 for a,b in zip(c,d)); R,G,B,W,Y,N=(255,0,0),(0,255,0),(0,0,255),(255,255,255),(255,255,0),(11,16,32)
box=queue.Queue(); s=S.Studio(T/'data',box.put,(pathlib.Path(__file__).resolve().parent.parent/'client/public/assets'),P)
def wait(key,limit=40):
    end=time.time()+limit
    while time.time()<end:
        m=box.get(timeout=limit)
        if m.get('error'): return {'error':m['error']}
        if m.get(key) is not None: return m[key]
before=hashlib.sha1(src.read_bytes()).hexdigest(); sid=str(src)
s.ask({'do':'list'}); v=wait('videos'); expect('the video is listed',[x['id'] for x in v]==[sid]); expect('it gets a small picture',sid in wait('thumbs'))
s.ask({'do':'open','id':sid}); o=wait('opened'); expect('it opens with a preview',abs(o['duration']-6)<.1 and o['url'].endswith('.webm') and o['edits'] is None)
s.ask({'do':'open','id':'C:/Windows/win.ini'}); expect('a file outside the list is refused','error' in wait('opened'))
for k,f in(('clip','clip.mp4'),('picture','pic.png'),('sound','beep.wav')): s.picked(k,str(T/f)); expect(f'a {k} can be picked',wait('picked')['kind']==k)
E={'start':.5,'end':5.5,'items':[{'kind':'cut','from':2.5,'to':3.5},{'kind':'text','from':0,'to':2,'x':.5,'y':.2,'size':.05,'color':'#ffffff','text':"It's 100% ok: ñ, [x]; 'q'"},
 {'kind':'cover','from':0,'to':2,'x':.5,'y':.8,'w':.4,'h':.1,'style':'box'},{'kind':'cover','from':4,'to':6,'x':.5,'y':.8,'w':.4,'h':.1,'style':'blur'},
 {'kind':'picture','from':4,'to':6,'x':.5,'y':.5,'w':.2,'file':str(T/'pic.png')},{'kind':'clip','from':4,'to':4,'file':str(T/'clip.mp4')},
 {'kind':'mute','from':.5,'to':1.5},{'kind':'sound','from':4.5,'to':5.5,'volume':1,'file':str(T/'beep.wav')}]}
s.ask({'do':'draft','id':sid,'edits':E}); t=time.time(); s.ask({'do':'save','id':sid,'edits':E}); r=wait('saved'); print('     ',r,f'{time.time()-t:.1f} s')
if 'error' in r: expect('saving',False)
else:
    f=pathlib.Path(r['id'])  # red .5-2, green 2-2.5, green 3.5-4, white clip 1 s, blue 4-5.5
    expect('the new length is right',abs(r['seconds']-5)<.1); expect('it is a new file in edited',f.parent.name=='edited' and f.name.endswith('_edit1.mp4'))
    expect('the original is untouched',hashlib.sha1(src.read_bytes()).hexdigest()==before)
    c={k:at(f,*a) for k,a in dict(red=(.3,.1,.5),green=(2.2,.1,.5),clip=(3,.5,.5),pad=(3,.5,.05),blue=(4.5,.1,.5),pic=(4.5,.5,.5),hide=(.3,.5,.8),shown=(2.2,.5,.8),label=(.3,.5,.172),away=(2.2,.5,.172)).items()}; print('     ',c)
    expect('the parts are in order',near(c['red'],R) and near(c['green'],G) and near(c['clip'],W) and near(c['pad'],N) and near(c['blue'],B))
    expect('picture, cover and text show at their time',near(c['pic'],Y) and near(c['hide'],N) and near(c['shown'],G) and not near(c['label'],R) and near(c['away'],G))
    m=[loud(f,.1,.9),loud(f,1.1,1.4),loud(f,2.6,3.4),loud(f,3.6,3.9),loud(f,4.1,4.4)]; print('     ',[round(x,3) for x in m])
    expect('mute, clip and added sound',m[0]<.002<.05<m[1] and m[2]<.002 and m[4]>m[3]*1.2)
s.ask({'do':'open','id':sid}); expect('the draft comes back',len(wait('opened')['edits']['items'])==8)
s.ask({'do':'save','id':sid,'edits':{'start':0,'end':6,'items':[]}}); r=wait('saved'); expect('a second save gets its own name',r.get('name','').endswith('_edit2'))
s.ask({'do':'save','id':sid,'edits':{'start':0,'end':6,'items':[{'kind':'cut','from':0,'to':6}]}}); expect('cutting everything is refused','error' in wait('saved'))
s.ask({'do':'save','id':sid,'edits':{'start':0,'end':6,'items':[{'kind':'picture','from':0,'to':6,'file':'C:/Windows/Web/Wallpaper/Windows/img0.jpg'}]}}); expect('a file nobody picked is refused','error' in wait('saved'))
print('ALL PASSED' if not bad else 'FAILED: '+', '.join(bad)); sys.stdout.flush(); import os; os._exit(bool(bad))
