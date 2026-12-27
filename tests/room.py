"""A big local model and the natural voice take turns on the graphics card. python room.py turns|real   (real loads the big model)"""
import pathlib,re,subprocess,sys,tempfile,threading,time
import numpy as np
HERE=pathlib.Path(__file__).resolve().parent; sys.path=[str(HERE.parent/'engine')]+[p for p in sys.path if pathlib.Path(p or '.').resolve()!=HERE]
import voice as V, brain, local_tools as T
bad=0; T0=time.time()
def ok(name,v,note=''):
    global bad; bad+=not v; print('%5.1f'%(time.time()-T0),'PASS' if v else 'FAIL',name,note,flush=True)
class Keep:
    def begin(s): s.c=[]; s.e=threading.Event()
    def enqueue(s,x,r): s.c.append(np.asarray(x))
    def drain(s): s.e.wait(40)
    def end(s): s.e.set()
    def stop(s): s.e.set()
def free(): return int(subprocess.run(['nvidia-smi','--query-gpu=memory.free','--format=csv,noheader,nounits'],capture_output=True,text=True).stdout)
def ready(): 
    t=time.time()
    while not h.ready and time.time()-t<60: time.sleep(.2)
    return h.ready
k=Keep(); v=V.load('serena',k); h=V.HELPER_VOICE; ok('the natural voice gets ready',ready())
c=brain.Claude(pathlib.Path(tempfile.mkdtemp())/'c.txt',model='local'); c.room=lambda big: h.rest() if big else h.wake()
gone=[]; T.run=lambda *x:{'ok':True}
def go(text):
    out=[]; t=time.time(); r=c.run(text,lambda kind,d:out.append(d['text']) if kind=='delta' else None,lambda *x:'deny',threading.Event()); return r,''.join(out),time.time()-t
if sys.argv[1]=='real':
    before=free(); r,o,s=go('Say hello in one short sentence.'); ok('the big model answers with Ember\'s voice loaded before',r['ok'] and len(o)>1,'%.0f s, free before %d, now %d: %s'%(s,before,free(),o[:80]))
    ok('the voice rests',not h.ready and h._process.poll() is not None)
    r,o,s=go('What is two plus two? One short sentence.'); ok('the second answer is quick',s<15 and re.search('4|four',o,re.I),'%.1f s %s'%(s,o[:80]))
    c.model='best'; c._claude=lambda t,e,*x:(e('delta',{'text':'Hi.'}),{'ok':True})[1]; go('x'); ok('back at Claude the voice returns',ready(),'free %d'%free())
else:
    real=T.unload; T.unload=lambda m:gone.append(m); seen=[]
    c._ollama=lambda body,stop:(seen.append((body['model'],h.ready,h._process.poll() is None)),iter([{'message':{'content':'Hello.'}}]))[1]
    long='This is one quite long sentence, so that it is still being made when the big model starts its work.'
    w=threading.Thread(target=v.speak,args=(long,)); w.start(); time.sleep(.5); before=free(); r,o,s=go('hi'); w.join(20); full=sum(map(len,k.c))/24000
    time.sleep(1); ok('the voice left before the model started',seen==[('qwen-abliterated',False,False)],seen); ok('its memory is free',free()-before>800,'%d MB more'%(free()-before)); ok('the sentence was finished',full>4,'%.1f s of sound'%full)
    v.speak('The backup says this.'); ok('the backup speaks and does not wake it',len(k.c)>0 and h._process.poll() is not None)
    h.start(); ok('nothing else wakes it',h._process.poll() is not None)
    c.model='qwen4b'; go('hi'); ok('a small model gives the voice back',gone==['qwen-abliterated'] and ready(),gone)
    go('hi'); ok('a small model leaves it alone',h.ready and len(gone)==1)
    c.model='gemma'; go('hi'); ok('it rests again',not h.ready); c.model='best'; c._claude=lambda t,e,*x:(e('delta',{'text':'Hi.'}),{'ok':True})[1]; go('x'); ok('back at Claude the voice returns',ready() and gone[-1]=='gemma-abliterated')
    c.model='local'; go('hi'); h.close(); c.model='best'; go('x'); time.sleep(1); ok('it stays away when another voice was chosen',h._process.poll() is not None)
h.close(); T.__dict__.get('unload')('qwen-abliterated') if sys.argv[1]=='real' else None
print('ALL PASSED' if not bad else f'{bad} FAILED'); sys.exit(bool(bad))
