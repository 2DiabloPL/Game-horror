"""Blender's aud decodes MP3 locally; export subdued, seamless mono ambience."""
import aud,numpy as np,wave,json,hashlib
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
rate=24000
sources=[('hallway','hallway','conleec','AMB_School_Hallway_001.wav','https://freesound.org/people/conleec/sounds/159740/',.06,.18),('classroom','school-room','Elenalostale','SCHOOL CLASSROOM AMBIENCE','https://freesound.org/people/Elenalostale/sounds/648659/',.035,.14)]
report=[]
for cache_name,name,author,title,url,rms,peak in sources:
    source=ROOT/'tools/cache/school-recordings'/(cache_name+'.mp3')
    a=aud.Sound(str(source)).limit(10,70).resample(rate,3).data().mean(axis=1).astype(np.float64)
    assert len(a)>rate*55,'Recording excerpt too short'
    # Remove microphone/ventilation rumble; keep the natural voice/chair texture.
    f=np.fft.rfftfreq(len(a),1/rate)
    eq=(1-np.exp(-(f/120)**4))*np.exp(-(f/4500)**6)
    a=np.fft.irfft(np.fft.rfft(a)*eq,len(a))
    a*=rms/max(1e-8,float(np.sqrt(np.mean(a*a))))
    a=peak*np.tanh(a/peak)
    nfade=int(rate*1.5);fade=np.linspace(0,1,nfade,endpoint=False)
    a=np.concatenate([a[nfade:-nfade],a[-nfade:]*(1-fade)+a[:nfade]*fade])
    target=ROOT/'public/assets/audio'/(name+'.wav')
    with wave.open(str(target),'wb') as out:
        out.setparams((1,2,rate,0,'NONE','not compressed'))
        out.writeframes((np.clip(a,-1,1)*32767).astype('<i2').tobytes())
    item={'file':target.name,'title':title,'author':author,'page':url,'license':'CC0 1.0','licenseUrl':'https://creativecommons.org/publicdomain/zero/1.0/','sourceSha256':hashlib.sha256(source.read_bytes()).hexdigest(),'sourceFormat':'public high-quality MP3 preview','excerptSeconds':[10,70],'loopCrossfadeSeconds':1.5,'duration':len(a)/rate,'rms':float(np.sqrt(np.mean(a*a))),'peak':float(np.max(np.abs(a)))}
    report.append(item);print('RECORDED_AMBIENCE',json.dumps(item))
(ROOT/'public/assets/audio/school-sources.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
