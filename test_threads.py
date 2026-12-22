"""An open thread, end to end: noticed, kept, mentioned once, then left alone."""
import time
from playwright.sync_api import sync_playwright

URL = 'http://127.0.0.1:8765'
SAID = 'I need to call my sister back tomorrow about the money.'


def wait(page, expression, timeout=30000, label=''):
    deadline = time.monotonic() + timeout / 1000
    while time.monotonic() < deadline:
        if page.evaluate(expression):
            return True
        page.wait_for_timeout(150)
    raise AssertionError('timed out: ' + (label or expression))


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    page = browser.new_page(viewport={'width': 1100, 'height': 800})
    page.goto(URL, wait_until='load')
    page.wait_for_timeout(1200)

    page.fill('#msg', SAID)
    page.click('#send')
    wait(page, "() => !document.querySelector('#send').disabled", 60000, 'reply')

    page.locator('nav.tabs').get_by_role('button', name='Memory', exact=True).click()
    threads = page.inner_text('#threads')
    print('notebook:', threads.replace('\n', ' | '))
    assert 'call my sister back' in threads, threads
    assert 'tomorrow' in threads, threads

    # Reopening straight away must not greet you again - you were just here.
    before = page.locator('#log .turn').count()
    page.reload(wait_until='load')
    page.wait_for_timeout(1500)
    assert page.locator('#log .turn').count() == before, 'greeted again after a five second gap'

    # Three hours later, the opening line picks the thread up.
    page.evaluate("""() => {
      const log = JSON.parse(localStorage.companionLog || '[]')
      log.forEach(t => t.ts -= 3 * 60 * 60 * 1000)
      localStorage.companionLog = JSON.stringify(log)
      localStorage.companionSeen = String(Date.now() - 3 * 60 * 60 * 1000)
    }""")
    page.reload(wait_until='load')
    wait(page, "() => document.querySelectorAll('#log .turn.them').length >= 3", 30000, 'opening')
    first = page.evaluate("() => Array.from(document.querySelectorAll('#log .turn.them p')).slice(-1)[0].textContent")
    print('opening three hours later:', first)
    assert 'Did you get to' in first, first

    # And once asked, it is not asked again.
    page.evaluate("""() => {
      const log = JSON.parse(localStorage.companionLog || '[]')
      log.forEach(t => t.ts -= 3 * 60 * 60 * 1000)
      localStorage.companionLog = JSON.stringify(log)
      localStorage.companionSeen = String(Date.now() - 3 * 60 * 60 * 1000)
    }""")
    page.reload(wait_until='load')
    page.wait_for_timeout(2000)
    again = page.evaluate("() => Array.from(document.querySelectorAll('#log .turn.them p')).slice(-1)[0].textContent")
    print('opening another three hours later:', again)
    assert 'Did you get to' not in again, again

    print('threads stored:', page.evaluate("() => localStorage.companionThreads"))
    browser.close()
print('Passed')
