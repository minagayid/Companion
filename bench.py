"""Measure this computer against the running app.

Speed depends on the machine far more than on the model, so no number in the
README can tell you what you will feel. This does: start the app, then run

    .venv/bin/python bench.py

It sends a few ordinary turns to the local server, times the first word and the
whole reply, and reports the model's own token counts. Nothing leaves the
computer, and nothing is written.
"""
import json
import sys
import time
import urllib.request

URL = 'http://127.0.0.1:8765'
ORIGIN = {'Origin': URL, 'Content-Type': 'application/json'}

TURNS = [
    'Long day. My sister called about the wedding and I still have not answered her.',
    'I think I am avoiding it because she will ask about the money.',
    'What would you say if you were me?',
]


def stream(payload):
    """Return (seconds to first word, seconds to the end, reply text, timings)."""
    request = urllib.request.Request(URL + '/chat/stream', method='POST',
                                     data=json.dumps(payload).encode(), headers=ORIGIN)
    started = time.monotonic()
    first = None
    text = ''
    timings = {}
    with urllib.request.urlopen(request, timeout=900) as response:
        for raw in response:
            line = raw.decode().strip()
            if not line.startswith('data: '):
                continue
            event = json.loads(line[6:])
            if event.get('type') == 'delta' and first is None:
                first = time.monotonic() - started
            elif event.get('type') == 'done':
                text = event.get('text', '')
                timings = event.get('meta', {})
            elif event.get('type') == 'error':
                raise SystemExit('server said: ' + event.get('message', 'error'))
    return first, time.monotonic() - started, text, timings


def main():
    try:
        ready = json.load(urllib.request.urlopen(URL + '/ready', timeout=10))
    except Exception:
        raise SystemExit('The app is not running. Start it with python start.py first.')
    if not ready.get('ready'):
        raise SystemExit('No model loaded: ' + json.dumps(ready))
    print('model:', ready['model'])
    print()
    print(f'{"turn":>4}  {"first word":>11}  {"total":>7}  {"tokens":>6}  {"tok/s":>6}')
    history = []
    for index, text in enumerate(TURNS, 1):
        payload = dict(name='Bench', gender='Female', mood='Warm', mode='Chat', memory=[], threads=[],
                       clock='Tuesday 21:00', hour=21, gap_minutes=None, affect='steady',
                       messages=history + [dict(role='user', content=text)])
        first, total, reply, timings = stream(payload)
        history += [dict(role='user', content=text), dict(role='assistant', content=reply)]
        print(f'{index:>4}  {(first or 0):>10.1f}s  {total:>6.1f}s  {timings.get("tokens", 0):>6}  '
              f'{timings.get("tok_s", 0):>6}')
        print('      ' + reply.replace('\n', ' '))
    print()
    print('First word is what you wait for; total is what the reply costs. '
          'Both scale with the number of cores and the model size.')


if __name__ == '__main__':
    sys.exit(main())
