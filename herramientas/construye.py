"""Junta árbol + evaluaciones + nombres y escribe libro.json. uso: construye.py carpeta_trabajo salida.json"""
import pickle,json,glob,sys,chess
from collections import deque
from nombres_es import traduce
W,OUT=sys.argv[1:3]
pos,prof,nombres,lineas=pickle.load(open(W+'/arbol.pkl','rb'))
ev={}
for f in glob.glob(W+'/ev_*_9.jsonl'):
    for l in open(f):
        try: k,d,p=json.loads(l); ev[k]=p
        except ValueError: pass
print('evaluadas',len(ev),'de',len(pos))
hijo={}
for k in pos:
    b=chess.Board(k+' 0 1')
    for u in set(pos[k])|{p[1][0] for p in ev.get(k,[])}:
        b.push_uci(u); hijo[k,u]=b.epd(); b.pop()
    if not ev.get(k) and not any(b.legal_moves): ev[k]=[]; 
# negamax hacia atrás: la evaluación de cada jugada sale de la posición resultante si está en el libro
val={k:(p[0][0] if p else (-30000 if chess.Board(k+' 0 1').is_check() else 0)) for k,p in ev.items()}
mov={}
for k in sorted(pos,key=lambda k:-prof[k]):
    if k not in val: continue
    m={}
    for q,(v,pv) in enumerate(ev[k]): m[pv[0]]=v
    for u in list(m)+list(pos[k]):
        h=hijo[k,u]
        if h in val and (prof[h]>prof[k] or u not in m): m[u]=-val[h]
    mov[k]=m
    if m: val[k]=max(m.values())
ini=chess.Board().epd(); ids={ini:0}; orden=[ini]; q=deque([ini])
while q:
    k=q.popleft()
    for u in sorted(pos[k],key=lambda u:-sum(pos[k][u][:3])):
        h=hijo[k,u]
        if h in pos and h not in ids: ids[h]=len(orden); orden.append(h); q.append(h)
print('alcanzables',len(orden))
P=[]; faltan=0
for k in orden:
    s=1 if ' w ' in k else -1; filas=[]; m=mov.get(k,{}); us=set(pos[k])|{p[1][0] for p in ev.get(k,[])[:4]}
    for u in us:
        a=pos[k].get(u,[0]*6); L=a[0]+a[1]//4; H=a[2]+a[1]//4; t=sum(a[3:]); e=m.get(u)
        if e is None: faltan+=1
        filas.append([u,ids.get(hijo[k,u],-1),L,H,None if e is None else s*e,round(100*(a[3]+a[4]/2)/t) if t else -1])
    filas.sort(key=lambda r:-(r[2]+r[3]))
    P.append(';'.join(','.join('' if x is None else str(x) for x in r) for r in filas))
N={ids[k]:i for i,k in enumerate(nombres)}
ap=[[e,n,traduce(n),ids[k]] for k,(e,n) in nombres.items()]
lin={}
for e,n,ms in lineas:
    b=chess.Board()
    for u in ms: b.push_uci(u)
    lin[b.epd()]=ms
for a,k in zip(ap,nombres): a.append(' '.join(lin[k]))
json.dump({'p':P,'a':ap},open(OUT,'w',encoding='utf8'),ensure_ascii=False,separators=(',',':'))
import os,gzip
print('posiciones',len(P),'aperturas',len(ap),'sin eval',faltan,'KB',os.path.getsize(OUT)//1024,'gz',len(gzip.compress(open(OUT,'rb').read()))//1024)
b=chess.Board()
for l in ['e2e4 e7e5 g1f3 b8c6 f1c4 g8f6','e2e4 c7c5','d2d4 d7d5 c2c4','e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 f3g5 d7d5 e4d5 f6d5']:
    b.reset(); [b.push_uci(u) for u in l.split()]; print(l,'->',P[ids[b.epd()]][:260])
