"""Which model to run, and whether this computer can hold it.

One place decides, so setup, start and the docs cannot disagree.
"""
import sys
from pathlib import Path

MODELS = {'4b': 'Qwen3-4B-Q4_K_M.gguf', 'lite': 'Qwen3-0.6B-Q8_0.gguf'}
DEFAULT = '4b'
HEADROOM_GB = 0.8          # KV cache, compute buffers, the rest of the process


def choose(argv):
    """--model 4b|lite, with --lite kept as an alias for older instructions."""
    model = DEFAULT
    if '--lite' in argv:
        model = 'lite'
    if '--model' in argv:
        index = argv.index('--model')
        want = (argv[index + 1] if index + 1 < len(argv) else '').lower()
        if want not in MODELS:
            raise SystemExit('--model takes one of: ' + ', '.join(MODELS))
        model = want
    return model


def path_for(model, root=Path('.')):
    return Path(root) / 'models' / MODELS[model]


def installed(model, root=Path('.')):
    return path_for(model, root).exists()


def needs_gb(model, root=Path('.')):
    file = path_for(model, root)
    if not file.exists():
        return None
    return round(file.stat().st_size / 1e9 + HEADROOM_GB, 1)


def available_gb():
    """Free memory the operating system is willing to hand out, if it will say."""
    try:
        with open('/proc/meminfo') as table:
            for line in table:
                if line.startswith('MemAvailable:'):
                    return int(line.split()[1]) / 1e6
    except OSError:
        pass
    try:
        import ctypes
        class MemoryStatus(ctypes.Structure):
            _fields_ = [('length', ctypes.c_ulong), ('load', ctypes.c_ulong),
                        ('total', ctypes.c_ulonglong), ('free', ctypes.c_ulonglong),
                        ('total_page', ctypes.c_ulonglong), ('free_page', ctypes.c_ulonglong),
                        ('total_virtual', ctypes.c_ulonglong), ('free_virtual', ctypes.c_ulonglong),
                        ('extended', ctypes.c_ulonglong)]
        status = MemoryStatus()
        status.length = ctypes.sizeof(MemoryStatus)
        if ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(status)):
            return status.total / 1e9
    except Exception:
        pass
    try:
        import os
        page = os.sysconf('SC_PAGE_SIZE')
        total = os.sysconf('SC_PHYS_PAGES')
        return page * total / 1e9
    except (AttributeError, ValueError, OSError):
        return None


def check(model, root=Path('.')):
    """(ok, message). Refuses only when the weights plainly cannot be mapped."""
    need = needs_gb(model, root)
    have = available_gb()
    if need is None or have is None:
        return True, ''
    other = 'lite' if model != 'lite' else '4b'
    if have < need * 0.75:
        return False, (f'{MODELS[model]} needs about {need:.1f} GB of free memory and this computer '
                       f'reports {have:.1f} GB.\n'
                       f'Start the smaller model instead:  python start.py --model {other}')
    if have < need:
        return True, (f'Warning: {MODELS[model]} wants about {need:.1f} GB and this computer reports '
                      f'{have:.1f} GB free. It may be slow, or killed for memory.\n'
                      f'The smaller model is:  python start.py --model {other}')
    return True, ''
