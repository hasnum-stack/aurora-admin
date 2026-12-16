"""Run after pnpm exec rsbuild build --mode development --config build-config/chart-test.config.ts."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
from threading import Thread

from playwright.sync_api import expect, sync_playwright

root = Path(__file__).resolve().parents[1]


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


with ThreadingHTTPServer(('127.0.0.1', 0), partial(Handler, directory=root / 'dist-chart-test')) as server:
    Thread(target=server.serve_forever, daemon=True).start()
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(executable_path=os.getenv('CHROMIUM_EXECUTABLE') or None)
            page = browser.new_page()
            page.set_default_timeout(6000)
            errors = []
            page.on('pageerror', lambda error: errors.append(str(error)))
            page.goto(f'http://127.0.0.1:{server.server_port}/')
            chart = page.get_by_label('Chart lifecycle fixture')
            svg = chart.locator('svg')

            def click(name):
                page.get_by_role('button', name=name, exact=True).click()

            def stats():
                return page.evaluate('window.chartStats')

            expect(svg).to_be_visible()
            expect(svg.get_by_text('2', exact=True).first).to_be_visible()
            initial_ready = stats()['ready']
            assert initial_ready >= 1 and stats()['dispose'] == initial_ready - 1, stats()
            click('Equal option')
            assert stats()['option'] == 0 and stats()['ready'] == initial_ready, stats()
            # Click the actual series SVG path, not an internal ECharts dispatch.
            bar = chart.locator('path[fill="#5070dd"]').first
            expect(bar).to_be_visible()
            box = bar.bounding_box()
            assert box and box['width'] > 0
            page.mouse.click(box['x'] + box['width'] / 4, box['y'] + box['height'] / 2)
            assert stats()['click'] == '1:Design', stats()
            click('Changed option')
            expect(svg.get_by_text('3', exact=True).first).to_be_visible()
            assert stats()['option'] == 1 and stats()['ready'] == initial_ready, stats()
            click('Resize')
            expect(svg).to_have_attribute('width', '480')
            assert stats()['resize'] >= 1, stats()
            click('Visibility')
            click('Changed option')
            assert stats()['option'] == 1, stats()
            click('Visibility')
            expect(svg.get_by_text('4', exact=True).first).to_be_visible()
            assert stats()['option'] == 2, stats()
            click('Mount toggle')
            expect(svg).to_have_count(0)
            assert stats()['dispose'] == initial_ready, stats()
            click('Visibility')
            click('Mount toggle')
            expect(svg).to_have_count(0)
            assert stats()['ready'] == initial_ready, stats()
            click('Visibility')
            expect(svg).to_be_visible()
            expect(svg.get_by_text('4', exact=True).first).to_be_visible()
            assert stats()['ready'] == initial_ready + 1, stats()
            click('Mount toggle')
            assert stats()['dispose'] == initial_ready + 1 and not errors, (stats(), errors)
            delayed = page.get_by_label('Delayed chart fixture')
            expect(page.get_by_text('Loading chart container')).to_be_visible()
            assert page.evaluate('window.delayedChartStats.ready') == 0
            click('Attach or replace container')
            expect(delayed).to_have_attribute('data-host', '1')
            expect(delayed.locator('svg').get_by_text('10', exact=True).first).to_be_visible()
            page.wait_for_function('delayedChartStats.ready === 1 && delayedChartStats.dispose === 0')
            click('Attach or replace container')
            expect(delayed).to_have_attribute('data-host', '2')
            expect(delayed.locator('svg').get_by_text('20', exact=True).first).to_be_visible()
            page.wait_for_function('delayedChartStats.ready === 2 && delayedChartStats.dispose === 1')
            click('Detach container')
            expect(delayed).to_have_count(0)
            page.wait_for_function('delayedChartStats.dispose === 2')
            click('Attach or replace container')
            expect(delayed.locator('svg')).to_be_visible()
            page.wait_for_function('delayedChartStats.ready === 3')
            assert not errors, errors
            browser.close()
            print('PASS: StrictMode, same options, changed options, latest click callback, resize, initially hidden, dispose, delayed/replaced DOM containers')
    finally:
        server.shutdown()
