"""Prepare licensed school field recordings, retaining the old build command name."""
from pathlib import Path
import urllib.request,hashlib,subprocess
ROOT=Path(__file__).resolve().parents[1]
CACHE=ROOT/'tools/cache/school-recordings';CACHE.mkdir(parents=True,exist_ok=True)
SOURCES=[('hallway','https://cdn.freesound.org/previews/159/159740_221578-hq.mp3','189c1f44fd6120fae438b6301584e8e0b6c40d91f30b73736f4aa27d4763ae32'),('classroom','https://cdn.freesound.org/previews/648/648659_10933546-hq.mp3','bdb5a2e1b40bdcec49cf7c3752c186e355e58499ec7d0578022da599d9291bf8')]
for name,url,expected in SOURCES:
    path=CACHE/(name+'.mp3')
    if not path.exists() or hashlib.sha256(path.read_bytes()).hexdigest()!=expected:
        print('Downloading',name,flush=True)
        temp=path.with_suffix('.download')
        with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'Mozilla/5.0'}),timeout=120) as response, temp.open('wb') as out:
            while chunk:=response.read(128*1024):out.write(chunk)
        if hashlib.sha256(temp.read_bytes()).hexdigest()!=expected:raise RuntimeError('Recording checksum mismatch: '+name)
        temp.replace(path)
subprocess.run(['C:/Program Files/Blender Foundation/Blender 4.5/blender.exe','--factory-startup','--background','--python',str(ROOT/'tools/prepare_school_recordings.py')],check=True,cwd=ROOT)
