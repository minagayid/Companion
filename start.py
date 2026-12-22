"""Start the local app, on the model this computer can actually hold."""
from pathlib import Path
import os, subprocess, sys, threading, webbrowser
import models

os.chdir(Path(__file__).resolve().parent)

model = models.choose(sys.argv[1:])
exe = Path('.venv/Scripts/python.exe' if os.name == 'nt' else '.venv/bin/python')

if not exe.exists() or not models.installed(model):
    subprocess.check_call([sys.executable, 'setup.py', '--model', model])

ok, message = models.check(model)
if message:
    print(message, flush=True)
if not ok:
    raise SystemExit(1)

os.environ['COMPANION_MODEL'] = models.MODELS[model]
os.environ['HF_HUB_OFFLINE'] = '1'
os.environ['OMP_NUM_THREADS'] = '3'
print('Model: ' + models.MODELS[model] + '  (' + str(models.needs_gb(model)) + ' GB with headroom)', flush=True)
threading.Timer(1.5, lambda: webbrowser.open('http://127.0.0.1:8765')).start()
subprocess.run([str(exe), 'serve.py'], check=True)
