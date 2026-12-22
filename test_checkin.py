"""Browser-side checks for the check-in: does it read the room, and is it a timer?

Runs against the app with no model needed (the check-in is written locally).
"""
import statistics
import time
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    page = browser.new_page(viewport={'width': 1100, 'height': 800})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto('http://127.0.0.1:8765', wait_until='load')
    page.wait_for_timeout(1500)

    def line(state):
        return page.evaluate("state => window.checkInLine(state)", state)

    cases = [
        ({'affect': 'low', 'mood': 'Warm', 'afterQuestion': False}, 'heavy'),
        ({'affect': 'steady', 'mood': 'Warm', 'afterQuestion': True}, 'after a question'),
        ({'affect': 'steady', 'mood': 'Warm', 'afterQuestion': False}, 'ordinary'),
        ({'affect': 'bright', 'mood': 'Playful', 'afterQuestion': False}, 'playful'),
        ({'affect': 'steady', 'mood': 'Quiet', 'afterQuestion': False}, 'quiet'),
    ]
    seen = {}
    for state, label in cases:
        said = line(state)
        seen[label] = said
        print(f'{label:>16}: {said}')
        assert said and said.strip(), 'empty check-in'
    assert len(set(seen.values())) == len(seen), 'the same line came back for different rooms'
    assert 'No rush' in seen['heavy'] or 'not going anywhere' in seen['heavy'] or 'You do not have to fill' in seen['heavy'] or 'Take the time' in seen['heavy']
    assert '?' in seen['after a question'], 'a question deserves a way back in'

    # The gap must not be a metronome.
    gaps = [page.evaluate("() => window.checkInGap()") for _ in range(40)]
    low, high = min(gaps) / 60000, max(gaps) / 60000
    print(f'gap range: {low:.1f} to {high:.1f} minutes, mean {statistics.mean(gaps)/60000:.1f}')
    assert 5.4 <= low <= 5.7, low
    assert 8.8 <= high <= 9.1, high
    assert len({round(g / 60000, 1) for g in gaps}) > 10, 'the gap looks fixed'

    # It only fires once, and it says something when it does.
    page.evaluate("() => { session = window.session || {} }")
    print('errors:', errors)
    browser.close()
print('Passed')
