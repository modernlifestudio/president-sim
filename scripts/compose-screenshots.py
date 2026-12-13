import sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter
raw, out, W, H = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
F = '/usr/share/fonts/truetype/sand-box/google/Archivo Black/ArchivoBlack-Regular.ttf'
slots = [('america','WIN 270'),('gov','PASS YOUR BUDGET'),('bill','535 VOTES. YOURS.'),('seg_Orders','SIGN THE ORDER'),('seg_Situation_Room','COMMAND THE CRISIS'),('metric','EVERY NUMBER EXPLAINED'),('election-office','WIN THE MIDTERMS')]
NAVY=(20,33,61); RED=(184,41,47); IVORY=(246,243,236)
import os
os.makedirs(out, exist_ok=True)
for i,(name,cap) in enumerate(slots,1):
    c = Image.new('RGB',(W,H),NAVY); d = ImageDraw.Draw(c)
    band = int(H*0.19)
    # caption: wrap to max 2 lines, largest size that fits
    words = cap.split(); lines=[cap]
    size = int(W*0.13)
    def fits(lines,size):
        f=ImageFont.truetype(F,size); return all(d.textlength(l,font=f) <= W*0.88 for l in lines)
    while not fits(lines,size) and size>40:
        if len(lines)==1 and len(words)>1 and size < int(W*0.10):
            h=(len(words)+1)//2; lines=[' '.join(words[:h]),' '.join(words[h:])]; size=int(W*0.12); continue
        size-=4
    f=ImageFont.truetype(F,size); lh=int(size*1.08); total=lh*len(lines); y=int(band*0.55 - total/2)+20
    for l in lines:
        tw=d.textlength(l,font=f); d.text(((W-tw)/2,y),l,font=f,fill=(255,255,255)); y+=lh
    d.rectangle([W*0.42, band-14, W*0.58, band-4], fill=RED)
    shot = Image.open(f'{raw}/{name}.png').convert('RGB')
    sw = int(W*0.86); sh = int(shot.height*sw/shot.width)
    maxh = H-band-40
    if sh>maxh: sh=maxh; sw=int(shot.width*sh/shot.height)
    shot = shot.resize((sw,sh), Image.LANCZOS)
    r = 48; m = Image.new('L',(sw,sh),0); ImageDraw.Draw(m).rounded_rectangle([0,0,sw,sh],r,fill=255)
    x=(W-sw)//2; y0=band+30
    sh_layer = Image.new('L',(sw+60,sh+60),0); ImageDraw.Draw(sh_layer).rounded_rectangle([30,30,sw+30,sh+30],r,fill=140); sh_layer=sh_layer.filter(ImageFilter.GaussianBlur(18))
    c.paste((0,0,0),(x-30,y0-20),sh_layer)
    c.paste(shot,(x,y0),m)
    c.save(f'{out}/{i:02d}-{name}.png')
    print(out, i, cap, c.size)

