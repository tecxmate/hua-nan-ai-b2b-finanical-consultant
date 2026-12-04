import csv,json,os,re,urllib.request,difflib,subprocess,sys
S=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))  # docs/video/intro
key=os.environ["ELEVENLABS_API_KEY"]; dg=os.environ["DEEPGRAM_API_KEY"]
V="Xb7hH8MSUJpSbSDYk0k2"
rows=list(csv.reader(open(f"{S}/build/lines.csv",encoding="utf-8")))[1:]
han=lambda s:"".join(re.findall(r"[一-鿿]",s))
def tts(text,out):
    body={"text":text,"model_id":"eleven_v3","language_code":"zh"}
    r=urllib.request.Request(f"https://api.elevenlabs.io/v1/text-to-speech/{V}?output_format=mp3_44100_128",data=json.dumps(body).encode(),headers={"xi-api-key":key,"Content-Type":"application/json"})
    open(out,"wb").write(urllib.request.urlopen(r).read())
def stt(f):
    r=urllib.request.Request("https://api.deepgram.com/v1/listen?model=nova-3&language=zh-TW",data=open(f,"rb").read(),headers={"Authorization":"Token "+dg,"Content-Type":"audio/mpeg"})
    return json.load(urllib.request.urlopen(r))["results"]["channels"][0]["alternatives"][0]["transcript"]
report={}
for r in rows:
    name=r[4].replace(".wav",""); text=r[3]; best=None
    for take in range(3):
        f=f"{S}/film/assets/vo/{name}-t{take}.mp3"; tts(text,f); tr=stt(f)
        score=difflib.SequenceMatcher(None,han(text),han(tr)).ratio()
        print(name,take,round(score,3),tr,flush=True)
        if not best or score>best[0]: best=(score,f,tr)
        if score>=0.97: break
    subprocess.run(["cp",best[1],f"{S}/film/assets/vo/{name}.mp3"])
    dur=float(subprocess.check_output(["ffprobe","-v","error","-show_entries","format=duration","-of","csv=p=0",best[1]]))
    report[name]={"score":round(best[0],3),"dur":round(dur,2),"heard":best[2]}
json.dump(report,open(f"{S}/film/assets/vo/report.json","w"),ensure_ascii=False,indent=1)
