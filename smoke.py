"""Run separately with Playwright and the server already running."""
import os
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    mic=os.getenv("TEST_WAV")
    flags=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--use-file-for-fake-audio-capture='+mic] if mic else []
    browser=p.chromium.launch(executable_path=os.getenv('TEST_CHROME'),args=flags+['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage','--ignore-gpu-blocklist'])
    page=browser.new_page(reduced_motion='reduce',viewport={'width':1100,'height':920})
    errors=[]
    def wait_for(expr,timeout=40000):
        import time
        deadline=time.monotonic()+timeout/1000
        while not page.evaluate(expr):
            assert time.monotonic()<deadline,(expr,errors)
            page.wait_for_timeout(100)
    page.on('pageerror',lambda e:print(e) or errors.append(str(e)))
    page.on('console',lambda m:errors.append(m.text[:400]) if m.type=='error' else None)
    page.goto('http://127.0.0.1:8765')
    wait_for("document.querySelector('#badge').textContent===''")
    assert page.is_visible('#viewport')
    print(page.inner_text('#engine'))
    if os.getenv('CAPTURE'): page.screenshot(timeout=60000,path='/tmp/companion.png')
    page.select_option('#gender','Male')
    page.click('#zoom')
    page.get_by_text('Outfit',exact=True).click()
    page.select_option('#topwear','Striped')
    page.select_option('#specs','Round')
    page.select_option('#bottom','Skirt')
    page.select_option('#shoe','Boots')
    if os.getenv('CAPTURE'): page.screenshot(timeout=60000,path='/tmp/outfit.png')
    page.click('#flat')
    page.get_by_role('button',name='Memory',exact=True).click()
    page.fill('#fact','My dog is named Biscuit.')
    page.click('#remember')
    page.reload()
    page.get_by_role('button',name='Memory',exact=True).click()
    assert page.input_value('#facts input')=='My dog is named Biscuit.'
    page.get_by_text('Talk',exact=True).click()
    page.fill('#msg','What is the name of my dog?')
    page.click('#send')
    wait_for("!document.querySelector('#send').disabled",timeout=120000)
    print(page.inner_text('#log'))
    assert 'biscuit' in page.inner_text('#log').lower()
    assert 'my life' not in page.inner_text('#log').lower()
    page.click('#pin')
    assert page.input_value('#fact')=='What is the name of my dog?'
    assert page.locator('#facts input').count()==1
    page.get_by_text('Talk',exact=True).click()
    page.click('#clear')
    page.get_by_role('button',name='Memory',exact=True).click()
    page.get_by_text('Forget',exact=True).click()
    assert page.evaluate('localStorage.companionFacts')=='[]'
    page.get_by_text('Voice',exact=True).click()
    assert page.locator('#voice option').count()==3
    page.evaluate('''window.peak=0;setInterval(()=>window.peak=Math.max(window.peak,window.mouth()[0]),30)''')
    page.click('#preview')
    wait_for('window.peak>0.1',timeout=45000)
    print('Mouth response',page.evaluate('window.peak'))
    page.click('#stop')
    assert page.evaluate('window.mouth()[0]')==0
    if mic:
        page.get_by_text('Talk',exact=True).click()
        page.click('#mic')
        wait_for("document.querySelector('#mic').textContent==='Stop'")
        page.wait_for_timeout(4700)
        page.click('#mic')
        wait_for("document.querySelector('#msg').value.length>0")
        print('Draft',page.input_value('#msg'))
        assert 'green' in page.input_value('#msg').lower()
        assert page.locator('#log .me').count()==0
    page.set_viewport_size({'width':360,'height':760})
    for b in page.locator('nav button').all():
        b.click()
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    assert not errors,errors
    print('Passed')
