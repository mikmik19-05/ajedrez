# Evalúa con Stockfish las posiciones de un fragmento (reanudable). arg: i n nodos [max]
import pickle,sys,os,json,subprocess,time
i,n,N=map(int,sys.argv[1:4]); mx=int(sys.argv[4]) if len(sys.argv)>4 else 10**9
pos,prof,_,_=pickle.load(open('arbol.pkl','rb'))
ks=sorted(pos,key=lambda k:(-sum(sum(a[:3]) for a in pos[k].values()),prof[k],k))
rango={k:r for r,k in enumerate(ks)}; ks=ks[i::n]
fn=f'ev_{i}_{n}.jsonl'; hechos=set()
if os.path.exists(fn):
    for l in open(fn):
        try: hechos.add(json.loads(l)[0])
        except Exception: pass
p=subprocess.Popen(['../dl_sf/stockfish/stockfish-windows-x86-64-universal.exe'],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True,bufsize=1,creationflags=0x4000)
def w(s): p.stdin.write(s+'\n'); p.stdin.flush()
w('uci'); w('setoption name Threads value 1'); w('setoption name Hash value 64'); w('setoption name MultiPV value 4'); 
t=time.time(); f=open(fn,'a'); c=0
for k in ks:
    if k in hechos: continue
    w('position fen '+k+' 0 1'); w(f'go nodes {800000 if rango[k]<2000 else N}'); pv={}; dep=0
    while True:
        l=p.stdout.readline().split()
        if not l: continue
        if l[0]=='bestmove': break
        if 'multipv' in l and 'score' in l and 'pv' in l and 'lowerbound' not in l and 'upperbound' not in l:
            s=l.index('score'); m=l.index('pv'); dep=int(l[l.index('depth')+1])
            v=int(l[s+2]); v=v if l[s+1]=='cp' else (30000-abs(v))*(1 if v>0 else -1)
            pv[int(l[l.index('multipv')+1])]=[v,l[m+1:m+7]]
    f.write(json.dumps([k,dep,[pv[q] for q in sorted(pv)]])+'\n'); c+=1
    if c%20==0: f.flush()
    if c>=mx: break
f.close(); w('quit'); print(i,c,round(time.time()-t,1),'s; ultima prof',dep)
