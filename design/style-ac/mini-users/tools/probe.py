from mini import *
ST={'saturn':dict(seat=(0.36,0.69,0.195),ride=(0.5,0.29,0.11),mine=(0.74,0.47)),
 'jupiter':dict(seat=(0.33,0.86,0.195),ride=(0.3,0.4,0.11),mine=(0.24,0.49)),
 'mercury':dict(seat=(0.7,0.78,0.189),ride=(0.74,0.3,0.11),mine=(0.48,0.42)),
 'uranus':dict(seat=(0.72,0.79,0.189),ride=(0.8,0.39,0.118),mine=(0.62,0.62))}
def pos(n):
    c=ST[n]; s=H/1536; cropx=(1024*s-W)*FOCUS[n]
    sx,sf,sh=c['seat']; rx,ry,rh=c['ride']; mx,my=c['mine']
    return dict(seat=(sx*W,sf*H-sh*H*0.55,sh*H*1.1),ride=(rx*W,ry*H,rh*H*1.5),mine=(mx*1024*s-cropx,my*1536*s,0.075*H))
if __name__=='__main__':
    out=[]
    for n in ['moon','saturn','jupiter','mercury','uranus']:
        bg=stage(n)
        if n in ST:
            for k,(x,y,h) in pos(n).items(): bg=put_obj(bg,n,k,x,y,h,RIM[n])
        d=ImageDraw.Draw(bg)
        for yy in range(0,H,100): d.line((0,yy,W,yy),fill=(255,255,255,70)); d.text((4,yy),str(yy),fill=(255,255,0),font=font(20))
        for xx in range(0,W,100): d.line((xx,0,xx,H),fill=(255,255,255,70)); d.text((xx+2,4),str(xx),fill=(255,255,0),font=font(20))
        out.append(bg.convert('RGB').resize((390,844)))
    sh=Image.new('RGB',(390*5+40,844),(20,20,20))
    for i,o in enumerate(out): sh.paste(o,(i*398,0))
    sh.save('/tmp/claude-0/-home-user-obolo-order/794a7819-a302-59ed-8e14-86bdf35a73e4/scratchpad/miniusers/probe.jpg',quality=85)
