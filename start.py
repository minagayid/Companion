"""Start the app on the path that works here: a free hosted model by default,
the local llama.cpp model with --local."""
from pathlib import Path
import os, subprocess, sys, threading, webbrowser
import models

os.chdir(Path(__file__).resolve().parent)

KEY_FILE = Path('.companion-key')


def hosted_key():
    """A free Groq key from the environment or from a file the player saved."""
    key = os.environ.get('COMPANION_API_KEY', '').strip()
    if key:
        return key
    try:
        key = KEY_FILE.read_text(encoding='utf-8').strip()
    except OSError:
        key = ''
    if key:
        return key
    if not sys.stdin.isatty():
        return ''
    print('This app answers from a free hosted model. It needs a free API key once:\n'
          '  1. open https://console.groq.com/keys\n'
          '  2. create a key (free, no card)\n'
          'Paste it here, or press Enter to run the model locally instead.', flush=True)
    try:
        key = input('key: ').strip()
    except EOFError:
        key = ''
    if key:
        KEY_FILE.write_text(key + '\n', encoding='utf-8')
        try:
            KEY_FILE.chmod(0o600)
        except OSError:
            pass
        print('Saved to .companion-key (git-ignored). Delete it any time.', flush=True)
    return key


local = ('--local' in sys.argv[1:] or
         os.environ.get('COMPANION_PROVIDER', '').strip().lower() == 'local')
key = '' if local else hosted_key()
if not local and key:
    os.environ['COMPANION_PROVIDER'] = os.environ.get('COMPANION_PROVIDER', 'groq')
    os.environ['COMPANION_API_KEY'] = key
    print('Model: hosted (' + (os.environ.get('COMPANION_API_MODEL') or 'provider default') + ') - local model not used', flush=True)
    threading.Timer(1.5, lambda: webbrowser.open('http://127.0.0.1:8765')).start()
    sys.exit(subprocess.run([sys.executable, 'serve.py']).returncode)

if not local:
    print('No key given, so running the local model. It needs about 4 GB of free memory\n'
          'and downloads the model on first start. --local does this on purpose.', flush=True)

# The server must inherit the selected local path, even with a saved hosted key.
os.environ['COMPANION_PROVIDER'] = 'local'
model = models.choose([a for a in sys.argv[1:] if a != '--local'])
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
