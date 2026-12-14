"""Pick, trim, level (−20 dBFS RMS of the sounding part, peak ≤ −1 dBFS) and encode the brush UI sound effects from
the takes in design/quality/se-takes (run there). The picks were made by measurement: one clean burst, a quick onset,
the least hiss above 6 kHz, the length the role needs (design/quality/rounds-kit.md)."""
import subprocess, numpy as np, json, wave
SR=48000
pick={'tap':'tap-3','confirm':'confirm-3','cancel':'cancel-3','swipe':'swipe-2','appear':'appear-2','reward':'reward-1','cutin':'cutin-1','transition':'transition-2','toast':'toast-3','error':'error-2'}
def load(f):
    raw=subprocess.run(['ffmpeg','-v','quiet','-i',f,'-ac','1','-ar',str(SR),'-f','f32le','-'],capture_output=True).stdout
    return np.frombuffer(raw,dtype=np.float32).copy()
out={}
for k,f in pick.items():
    x=load(f+'.mp3'); win=int(.005*SR)
    env=np.array([np.sqrt(np.mean(x[i:i+win]**2)) for i in range(0,len(x)-win,win)]); pk=env.max()
    thr=pk*10**(-40/20); on=max(0,np.argmax(env>thr)-1)*win; end=min(len(x),(len(env)-np.argmax(env[::-1]>thr))*win+int(.08*SR))
    y=x[on:end].astype(np.float64)
    fi=int(.004*SR); y[:fi]*=np.linspace(0,1,fi); fo=min(len(y)//3,int(.06*SR)); y[-fo:]*=np.linspace(1,0,fo)**2
    act=y[np.abs(y)>np.abs(y).max()*0.05]; rms=np.sqrt(np.mean(act**2))
    g=10**(-20/20)/rms; g=min(g,10**(-1/20)/np.abs(y).max()); y*=g
    pcm=(np.clip(y,-1,1)*32767).astype(np.int16)
    with wave.open(f'final/{k}.wav','wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
    subprocess.run(['ffmpeg','-v','quiet','-y','-i',f'final/{k}.wav','-ac','1','-b:a','96k',f'final/{k}.mp3'])
    out[k]=dict(src=f,ms=int(len(y)/SR*1000),gain_db=round(20*np.log10(g),1),peak_db=round(20*np.log10(np.abs(y).max()),1))
    print(k,out[k])
json.dump(out,open('final/picks.json','w'),indent=1)
