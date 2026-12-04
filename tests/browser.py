"""Run against a built site with Playwright and a Chromium executable."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1] / 'dist'


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


with ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=root)) as server, sync_playwright() as pw:
    Thread(target=server.serve_forever,daemon=True).start()
    base = f'http://127.0.0.1:{server.server_port}/'
    browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_EXECUTABLE'))
    page = browser.new_page(permissions=['clipboard-read','clipboard-write'])
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(base+'phrases/tariffs/')
    count=page.locator('tr').filter(has_text='2025').locator('td a').first
    expected=int(count.inner_text().split()[0].replace(',',''))
    count.click()
    page.wait_for_selector('#trend-results .read')
    assert page.inner_text('#match-title').startswith(str(expected)+' matching')
    page.locator('#trend-results .read').first.click()
    page.wait_for_selector('dialog mark')
    page.locator('dialog button').first.click()
    page.click('#edges')
    page.wait_for_selector('.comparison mark')
    page.get_by_text('Copy side-by-side link').click()
    url=page.evaluate('navigator.clipboard.readText()')
    page.goto('about:blank')
    page.goto(url)
    page.wait_for_selector('.comparison mark')
    assert page.locator('.comparison article').count()==2
    page.locator('dialog button').first.click()
    page.get_by_text('logement / itinérance').click()
    page.wait_for_function("document.querySelector('#legend').textContent.includes('logement')")
    page.select_option('#interval','month')
    page.wait_for_function("document.querySelector('#timeline strong').textContent.length===7")
    page.locator('#timeline button:enabled').first.click()
    page.wait_for_function("document.querySelector('#match-title').textContent.includes('logement') || document.querySelector('#match-title').textContent.includes('itinérance')")
    page.locator('#trend-results .read').first.click()
    page.wait_for_selector('dialog mark')
    page.locator('dialog button').first.click()
    page.set_viewport_size({'width':375,'height':800})
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    page.fill('#query','"housing"')
    page.wait_for_function("location.hash.includes('q=') && document.querySelector('#results [data-compare]')")
    page.locator('#results [data-compare]').first.click()
    page.locator('#results [data-compare]').nth(1).click()
    page.click('#compare-open')
    page.wait_for_selector('.comparison .detail-text')
    assert not errors, errors
    browser.close()
    server.shutdown()
    print('Passed linked counts, highlighted English and French notes, shared pair, mobile and archive comparison')
