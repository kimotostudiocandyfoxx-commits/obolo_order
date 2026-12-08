src=open('regen_mi.py').read().split("idx = json.load")[0]
exec(src)
for i,t in enumerate(['これ。……いい。','これ、いい。','これ……いい。']):
    raw=f'{H}/vo/try{i}.raw.wav'; tts1('Mi','(calm) '+t,raw); out=f'{H}/vo/try{i}.wav'
    subprocess.run(['ffmpeg','-v','error','-y','-i',raw,'-af',TRIM,'-ac','1','-ar','44100',out],check=True); os.remove(raw)
    print(i,t,asr(out), subprocess.run(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',out],capture_output=True,text=True).stdout.strip())
