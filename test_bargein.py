"""Barge-in, proven with real recorded speech.

Chrome is given a recorded 16 kHz clip as its microphone and told to allow it
without a prompt. The test then does what a person does: lets the companion
talk, interrupts mid-sentence, checks that nothing queued resumes, and that the
interruption turns into dictation instead.

Needs: the app running (no model required), Piper voices for playback, and the
Whisper files for transcription. Set TEST_CHROME to a browser executable and
FAKE_MIC to a 16 kHz mono WAV.
"""
import os
import time
from playwright.sync_api import sync_playwright

URL = 'http://127.0.0.1:8765'
MIC = os.getenv('FAKE_MIC', '/tmp/fake-mic.wav')
CHROME = os.getenv('TEST_CHROME', '/usr/bin/google-chrome')
SENTENCES = ('This is the first thing I want to say to you, and it is a long sentence so that '
             'there is no gap to hide in while the test decides what to do. '
             'And here is the second one, which takes a moment. '
             'There is a third as well, so the queue is not empty.')

COUNT_SPEAK = """
window.__speak = 0
const realFetch = window.fetch
window.fetch = function (...args) {
  if (String(args[0]).indexOf('/speak') >= 0) window.__speak++
  return realFetch.apply(this, args)
}
"""


def wait(page, expression, timeout=30000, label=''):
    deadline = time.monotonic() + timeout / 1000
    while time.monotonic() < deadline:
        if page.evaluate(expression):
            return True
        page.wait_for_timeout(100)
    raise AssertionError('timed out: ' + (label or expression))


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=CHROME, args=[
        '--no-sandbox', '--autoplay-policy=no-user-gesture-required',
        '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream',
        '--use-file-for-fake-audio-capture=' + MIC])
    page = browser.new_page(viewport={'width': 1100, 'height': 800})
    page.add_init_script(COUNT_SPEAK)
    page.goto(URL, wait_until='load')
    page.wait_for_timeout(1500)

    # Speak three sentences, the way a streamed reply would arrive.
    page.evaluate("text => { enqueueSpeech(text); flushSpeech() }", SENTENCES)
    wait(page, "() => window.__speak >= 1", 20000, 'first speech')
    wait(page, "() => window.mouth()[0] > 0.05", 20000, 'audible speech')
    before = page.evaluate("() => window.__speak")
    assert page.evaluate("() => window.mouth()[0]") > 0.05, 'nothing was playing when the interrupt was due'
    print(f'speaking, /speak calls so far: {before}, queue {page.evaluate("() => window.speechQueue()")}')

    # Interrupt mid-sentence with the microphone.
    page.click('#mic')
    quiet = time.monotonic()
    wait(page, "() => window.mouth()[0] === 0", 3000, 'silence after interrupt')
    print(f'went quiet {time.monotonic() - quiet:.2f}s after the interrupt')
    wait(page, "() => (document.querySelector('#mic').className || '').includes('rec')", 10000, 'recording')

    # Nothing queued may resume: no new speech for three seconds.
    page.wait_for_timeout(3000)
    after = page.evaluate("() => window.__speak")
    mouth = page.evaluate("() => window.mouth()[0]")
    queue = page.evaluate("() => window.speechQueue()")
    print(f'after three quiet seconds: /speak calls {after}, mouth {mouth}, queue {queue}')
    assert mouth == 0, 'audio resumed after the interrupt'
    assert queue == 0, f'{queue} sentences were still queued after the interrupt'

    # Stop the mic: what was recorded becomes a draft, not a sent message.
    sent_before = page.locator('#log .turn.me').count()
    page.click('#mic')
    wait(page, "() => document.querySelector('#msg').value.length > 3", 60000, 'transcript')
    draft = page.input_value('#msg')
    print('draft:', draft)
    assert 'green' in draft.lower(), draft
    assert page.locator('#log .turn.me').count() == sent_before, 'the draft sent itself'

    # And the next turn speaks from a clean queue.
    page.locator('nav.tabs').get_by_role('button', name='Voice', exact=True).click()
    page.check('#read')
    page.locator('nav.tabs').get_by_role('button', name='Talk', exact=True).click()
    page.fill('#msg', 'Tell me something.')
    page.click('#send')
    wait(page, "() => window.mouth()[0] > 0.05", 45000, 'speech on the next turn')
    print('next turn speaks again:', page.evaluate("() => window.__speak"))
    browser.close()
print('Passed')
