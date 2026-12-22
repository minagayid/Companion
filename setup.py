"""Install into a project-local virtual environment. Only setup needs internet."""
from pathlib import Path
import subprocess, os, sys, json, hashlib, urllib.request, shutil, venv
ROOT=Path(__file__).resolve().parent
os.chdir(ROOT)
def digest(file):
    with file.open('rb') as stream:
        return hashlib.file_digest(stream,'sha256').hexdigest()

def install(lite=False):
    if sys.version_info < (3,11):
        raise SystemExit('Use Python 3.11 or 3.12.')
    exe=ROOT/('.venv/Scripts/python.exe' if os.name=='nt' else '.venv/bin/python')
    if not exe.exists():
        venv.create('.venv',with_pip=True)
    subprocess.check_call([str(exe),'-m','pip','install','--prefer-binary','-r','requirements.txt'])
    for name,entry in json.loads(Path('assets.json').read_text()).items():
        if name.endswith('gguf') and ('0.6B' in name)!=lite: continue
        file=Path(name)
        file.parent.mkdir(exist_ok=True,parents=True)
        if file.exists() and digest(file)==entry['sha256']: continue
        print('Downloading',name,flush=True)
        part=file.with_suffix(file.suffix+'.part')
        with urllib.request.urlopen(entry['url'],timeout=240) as src,part.open('wb') as dst:
            shutil.copyfileobj(src,dst,1024*1024)
        if digest(part)!=entry['sha256']:
            raise SystemExit('Checksum mismatch. File not installed: '+name)
        part.replace(file)
    Path('.model').write_text('Qwen3-0.6B-Q8_0.gguf' if lite else 'Qwen3-4B-Q4_K_M.gguf')
    print('Ready. Run python start.py')
if __name__=='__main__':
    install('--lite' in sys.argv)
