# Lee la base de Lichess y guarda los primeros 24 movimientos por banda de nivel
import zstandard,sys,re,pickle,time
from collections import Counter
src=sys.argv[1]; t=time.time()
c=Counter(); w=b=0; res=b''; bullet=False; n=0
num=re.compile(rb'\d+\.+|\{[^}]*\}|[?!]+')
rd=zstandard.ZstdDecompressor().stream_reader(open(src,'rb'),read_size=1<<20)
resto=b''
RES={b'1-0':'W',b'0-1':'B',b'1/2-1/2':'D'}
while True:
    ch=rd.read(1<<24)
    if not ch: break
    ls=(resto+ch).split(b'\n'); resto=ls.pop()
    for l in ls:
        if not l: continue
        if l[0]==91:
            if l.startswith(b'[WhiteElo'): w=l[11:-2]
            elif l.startswith(b'[BlackElo'): b=l[11:-2]
            elif l.startswith(b'[Result'): res=l[9:-2]
            elif l.startswith(b'[Event '): bullet=b'ullet' in l
        elif not bullet and res in RES:
            try: m=(int(w)+int(b))/2
            except ValueError: continue
            banda='L' if m<1500 else 'H' if m>=1700 else 'M'
            mv=num.sub(b'',l[:700]).split()[:24]
            if len(mv)<8 : continue
            if mv[-1] in RES: mv.pop()
            c[(b' '.join(mv).decode(),banda,RES[res])]+=1; n+=1
print(n,len(c),Counter(k[1] for k in c.elements()),time.time()-t)
pickle.dump(c,open('lineas.pkl','wb'))
