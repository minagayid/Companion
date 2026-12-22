from pathlib import Path
import os, subprocess, sys, threading, webbrowser
os.chdir(Path(__file__).resolve().parent)
exe=Path('.venv/Scripts/python.exe' if os.name=='nt' else '.venv/bin/python')
if not exe.exists() or not Path('.model').exists():
    subprocess.check_call([sys.executable,'setup.py',*sys.argv[1:]])
os.environ['COMPANION_MODEL']=Path('.model').read_text().strip()
os.environ['HF_HUB_OFFLINE']='1'
os.environ['OMP_NUM_THREADS']='3'
threading.Timer(1.5,lambda:webbrowser.open('http://127.0.0.1:8765')).start()
subprocess.run([str(exe),'serve.py'],check=True)
