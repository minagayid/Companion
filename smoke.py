"""Browser integration checks for Companion.

Run with the local server already running and Playwright installed in a separate
environment:  python smoke.py
Optional: TEST_CHROME=/path/to/chrome  CAPTURE=1 to write screenshots to /tmp.
Nothing here touches the network; every check runs against 127.0.0.1.
"""
import os
import sys
import time
from playwright.sync_api import sync_playwright

URL = 'http://127.0.0.1:8765'
SHOTS = '/tmp'


def wait(page, expression, timeout=120000, label=''):
    deadline = time.monotonic() + timeout / 1000
    while time.monotonic() < deadline:
        if page.evaluate(expression):
            return True
        page.wait_for_timeout(150)
    raise AssertionError('timed out waiting for ' + (label or expression))


def main():
    errors = []
    with sync_playwright() as p:
        browser = p.chromium.launch(
            executable_path=os.getenv('TEST_CHROME'),
            args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
                  '--disable-dev-shm-usage', '--ignore-gpu-blocklist'])
        page = browser.new_page(reduced_motion='reduce', viewport={'width': 1200, 'height': 900})
        page.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
        page.on('console', lambda m: errors.append('console: ' + m.text[:300]) if m.type == 'error' else None)

        page.goto(URL, wait_until='load')

        # Stage: either the 3D rig or the drawn presence. Neither may look like a crash.
        wait(page, "() => !!document.body.dataset.rig", 40000, 'stage decided')
        rig = page.evaluate("() => document.body.dataset.rig")
        print('rig:', rig)
        if rig == 'present':
            assert page.is_visible('#viewport'), 'rig loaded but the canvas is hidden'
        else:
            assert page.is_visible('#disc'), 'no rig and no drawn presence'
            assert page.locator('#view3').is_hidden(), 'the 3D switch should be hidden without a rig'

        # An opening line exists before the player says anything.
        wait(page, "() => document.querySelectorAll('#log .turn.them').length >= 1", 30000, 'opening line')
        print('opening:', page.inner_text('#log .turn.them p'))
        assert page.locator('#log .divider').count() >= 1, 'the thread should be dated'

        # Conversation: the player's turn appears at once, the reply when it lands.
        page.fill('#msg', 'My dog is called Biscuit and I live in Alexandria.')
        page.click('#send')
        wait(page, "() => document.querySelectorAll('#log .turn.me').length === 1", 10000, 'own message')
        assert page.locator('#log .turn.me').inner_text().find('Biscuit') >= 0
        wait(page, "() => !document.querySelector('#send').disabled", 150000, 'reply')
        assert page.locator('#log .turn.them').count() >= 2, 'no reply arrived'
        reply = page.evaluate("() => Array.from(document.querySelectorAll('#log .turn.them p')).slice(-1)[0].textContent")
        print('reply:', reply)
        assert reply.strip(), 'empty reply'
        engine = page.inner_text('#engine')
        print('engine:', engine)
        if 'SCRIPTED' in engine.upper():
            assert page.locator('#log .flag').count() >= 1, 'a scripted reply must say so'
        if os.getenv('CAPTURE'):
            page.screenshot(path=SHOTS + '/companion-talk.png')

        # Memory: keep a fact, and it survives a reload.
        page.locator('nav.tabs').get_by_role('button', name='Memory', exact=True).click()
        page.fill('#fact', 'My dog is called Biscuit.')
        page.click('#remember')
        assert page.locator('#facts input').count() == 1
        page.reload()
        page.locator('nav.tabs').get_by_role('button', name='Memory', exact=True).click()
        assert page.input_value('#facts input') == 'My dog is called Biscuit.'
        # The conversation survived the reload too, and the notebook kept the guess.
        page.locator('nav.tabs').get_by_role('button', name='Talk', exact=True).click()
        assert page.locator('#log .turn').count() >= 3, 'the thread should survive a reload'
        page.locator('nav.tabs').get_by_role('button', name='Memory', exact=True).click()
        print('noticed:', page.inner_text('#noticed')[:160].replace('\n', ' | '))
        print('threads:', page.inner_text('#threads')[:160].replace('\n', ' | '))

        # Drafting a memory from the last thing said.
        page.locator('nav.tabs').get_by_role('button', name='Talk', exact=True).click()
        page.click('#pin')
        assert 'Biscuit' in page.input_value('#fact')

        # Starting over clears the thread but keeps what was kept.
        page.locator('nav.tabs').get_by_role('button', name='Talk', exact=True).click()
        page.click('#clear')
        wait(page, "() => document.querySelectorAll('#log .turn').length === 1", 15000, 'fresh thread')
        assert page.locator('#facts input').count() == 1

        # Look and Outfit still drive the drawing.
        page.locator('nav.tabs').get_by_role('button', name='Look', exact=True).click()
        page.select_option('#gender', 'Male')
        assert page.is_visible('#facialLabel')
        page.locator('nav.tabs').get_by_role('button', name='Outfit', exact=True).click()
        page.select_option('#specs', 'Round')
        page.select_option('#bottom', 'Skirt')

        # Voice: only when the local voices are installed.
        page.locator('nav.tabs').get_by_role('button', name='Voice', exact=True).click()
        voices = page.locator('#voice option').count()
        print('voices:', voices)
        if voices:
            page.evaluate("() => { window.peak = 0; setInterval(() => { window.peak = Math.max(window.peak, window.mouth()[0]) }, 30) }")
            page.click('#preview')
            wait(page, "() => window.peak > 0.1", 45000, 'speech activity')
            page.click('#stop')
            assert page.evaluate("() => window.mouth()[0]") == 0

        # Narrow layout: nothing may overflow sideways.
        page.set_viewport_size({'width': 360, 'height': 760})
        for label in ('Look', 'Outfit', 'Voice', 'Talk', 'Memory'):
            page.get_by_role('button', name=label, exact=True).click()
            assert page.evaluate("() => document.documentElement.scrollWidth <= innerWidth"), label + ' overflows'
        if os.getenv('CAPTURE'):
            page.locator('nav.tabs').get_by_role('button', name='Talk', exact=True).click()
            page.screenshot(path=SHOTS + '/companion-narrow.png')

        browser.close()

    blocking = [e for e in errors if 'mpfb.glb' not in e and 'Failed to load resource' not in e]
    assert not blocking, blocking
    print('Passed')


if __name__ == '__main__':
    sys.exit(main())
