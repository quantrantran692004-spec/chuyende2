import json,re,sys,numpy as np,onnxruntime as ort,time
from tokenizers import Tokenizer
D=json.load(open('data.json'))
def bank():
    R=[]
    for s in D['sit']:
        for e in s['ex']: R.append((e,s['roles'],('S',s['i']),s['text']))
    for k,by in D['jobs'].items():
        if k.startswith('@'): continue
        for who,l in by.items():
            for e in l: R.append((e,['lecturer','admin'] if who=='staff' else [who],('J',k),k))
    return R
class M:
    def __init__(s,d,pre=''):
        s.t=Tokenizer.from_file(d+'/tokenizer.json'); s.t.enable_truncation(64); s.t.no_padding()
        o=ort.SessionOptions(); s.s=ort.InferenceSession(d+'/model_quantized.onnx',o); s.pre=pre; s.n=[i.name for i in s.s.get_inputs()]
    def __call__(s,texts):
        out=[]
        for t in texts:
            e=np.array([s.t.encode(s.pre+t).ids]); f={'input_ids':e,'attention_mask':np.ones_like(e),'token_type_ids':np.zeros_like(e)}
            h=s.s.run(None,{k:f[k] for k in s.n})[0][0].mean(0); out.append(h/np.linalg.norm(h))
        return np.array(out)
def score(E,Q,R,k=1):
    res=[]
    for qs,qe in zip(D['q'],Q):
        ok=0;ok3=0
        for (role,text,src,fl),v in zip(qs,qe):
            idx=[i for i,r in enumerate(R) if role in r[1]]; sc=E[idx]@v; best={}
            for i,x in zip(idx,sc): best[R[i][2]]=max(best.get(R[i][2],(-9,))[0:1][0],x),R[i][3]
            top=sorted(best.values(),reverse=True)[:3]; rx=re.compile(src,re.I if 'i' in fl else 0)
            ok+=bool(rx.search(top[0][1])); ok3+=any(rx.search(t[1]) for t in top)
        res.append(f'{ok}/{len(qs)} top3 {ok3}')
    return res
if __name__=='__main__':
    R=bank(); print(len(R))
    for d,p in [('multilingual-e5-small','query: '),('paraphrase-multilingual-MiniLM-L12-v2','')]:
        m=M('./'+d,p); t=time.time(); E=m([r[0] for r in R]); dt=(time.time()-t)/len(R)
        print(d,f'{dt*1000:.1f}ms',score(E,[m([q[1] for q in qs]) for qs in D['q']],R))
