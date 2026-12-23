"""Dibuja los iconos: un peón sobre cuatro casillas."""
from PIL import Image, ImageDraw
N=1024; im=Image.new('RGB',(N,N),'#ecebd4'); d=ImageDraw.Draw(im)
d.rectangle((N//2,0,N,N//2),fill='#789a59'); d.rectangle((0,N//2,N//2,N),fill='#789a59')
def peon(g,c):
    d.ellipse((512-130-g,190-g,512+130+g,450+g),fill=c)
    d.rounded_rectangle((512-165-g,420-g,512+165+g,480+g),30,fill=c)
    d.polygon([(512-85-g,470),(512+85+g,470),(512+190+g,740),(512-190-g,740)],fill=c)
    d.rounded_rectangle((512-255-g,720-g,512+255+g,840+g),40,fill=c)
peon(22,'#22241f'); peon(0,'#fbfaf2')
for t in (180,192,512): im.resize((t,t),Image.LANCZOS).save(f'iconos/icono-{t}.png')
