# Une partidas y nombres ECO en un grafo de posiciones (las transposiciones se juntan)
import pickle,chess,csv,sys,time
from collections import defaultdict
UM=int(sys.argv[2]); t=time.time()
c=pickle.load(open('lineas.pkl','rb'))
L=[]
for (m,b,r),n in c.items(): L.append((m.split(' '),b,r,n))
L.sort(key=lambda x:x[0])
# pos[epd]= {uci:[nL,nM,nH, wL,dL,bL (todas las bandas)]}
pos=defaultdict(lambda:defaultdict(lambda:[0]*6)); prof={}; malos=0
def rec(lo,hi,d,board):
    global malos
    k=board.epd(); prof[k]=min(prof.get(k,99),d); P=pos[k]
    i=lo
    while i<hi and len(L[i][0])<=d: i+=1
    while i<hi:
        s=L[i][0][d]; j=i; st=[0]*6
        while j<hi and L[j][0][d]==s:
            _,b,r,n=L[j]; st['LMH'.index(b)]+=n; st[3+'WDB'.index(r)]+=n; j+=1
        tot=sum(st[:3])
        if tot>=UM:
            try: mv=board.parse_san(s)
            except ValueError: malos+=1; i=j; continue
            u=mv.uci(); a=P[u]
            for q in range(6): a[q]+=st[q]
            if d+1<24:
                board.push(mv); rec(i,j,d+1,board); board.pop()
        i=j
rec(0,len(L),0,chess.Board())
n1=len(pos)
nombres={}; lineas=[]
for f in 'abcde':
    for r in csv.DictReader(open(sys.argv[1]+'/'+f+'.tsv',encoding='utf8'),delimiter='\t'):
        b=chess.Board(); ms=[]
        for d,s in enumerate(x for x in r['pgn'].split() if not x[0].isdigit()):
            k=b.epd(); prof[k]=min(prof.get(k,99),d); mv=b.parse_san(s); pos[k][mv.uci()]; ms.append(mv.uci()); b.push(mv)
        k=b.epd(); prof[k]=min(prof.get(k,99),len(ms)); pos[k]; nombres[k]=(r['eco'],r['name']); lineas.append((r['eco'],r['name'],ms))
print('umbral',UM,'pos partidas',n1,'total',len(pos),'nombres',len(nombres),len(lineas),'malos',malos,round(time.time()-t))
from collections import Counter
print(sorted(Counter(prof.values()).items()))
if len(sys.argv)>3: pickle.dump(({k:dict(v) for k,v in pos.items()},prof,nombres,lineas),open('arbol.pkl','wb'))
