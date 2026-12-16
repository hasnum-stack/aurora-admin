"""Exercise appearance from the compiled Pages demo or a real API-backed AURORA_URL."""
from contextlib import contextmanager
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
import re
from threading import Thread

from playwright.sync_api import expect, sync_playwright

web = Path(__file__).resolve().parents[1]
artifacts = web / 'artifacts'
artifacts.mkdir(exist_ok=True)
live = bool(os.getenv('AURORA_URL'))
presets = [
    ('aurora', '极光蓝', '#3e63ec'),
    ('ocean', '深海青', '#0d9488'),
    ('forest', '森林绿', '#2e7d52'),
    ('nebula', '星云紫', '#7856d8'),
    ('amber', '琥珀橙', '#c76a18'),
]


@contextmanager
def entry_url():
    if live:
        yield os.environ['AURORA_URL'].rstrip('/') + '/'
        return

    class Handler(SimpleHTTPRequestHandler):
        def do_GET(self):
            if not self.path.startswith('/aurora-admin/'):
                self.send_error(404)
                return
            self.path = self.path.removeprefix('/aurora-admin')
            super().do_GET()

        def log_message(self, *_):
            pass

    with ThreadingHTTPServer(('127.0.0.1', 0), partial(Handler, directory=web / 'dist')) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        yield f'http://127.0.0.1:{server.server_port}/aurora-admin/'
        server.shutdown()


def open_palette(page):
    trigger = page.get_by_role('button', name='外观设置', exact=True)
    trigger.click()
    panel = page.get_by_role('region', name='工作空间外观')
    expect(panel).to_be_visible()
    return panel


def current(page, id, opacity, primary=None):
    shell = page.locator('.appearance-shell')
    expect(shell).to_have_attribute('data-background', id)
    page.wait_for_function(
        """([id, opacity, primary]) => {
        const el = document.querySelector('.appearance-backdrop');
        if (!el) return false;
        const computed = getComputedStyle(el);
        const theme = getComputedStyle(el.parentElement);
        return computed.opacity === String(opacity) &&
          (!primary || theme.getPropertyValue('--primary').trim().toLowerCase() === primary) &&
          computed.backgroundImage.includes(id);
        }""",
        arg=[id, opacity, primary],
    )


def placed_root(page):
    bg = page.locator('.appearance-backdrop')
    box = bg.bounding_box()
    assert box and (box['x'], box['y'], box['width'], box['height']) == (
        0, 0, page.viewport_size['width'], page.viewport_size['height'],
    ), box


def login(page, name='admin'):
    if live:
        page.get_by_label('登录账号').fill(name)
        page.get_by_label('密码', exact=True).fill(
            os.environ.get(f'AURORA_TEST_{name.upper()}_PASSWORD', f'Aurora-{name.capitalize()}-2026!'),
        )
        page.get_by_role('button', name='登录工作空间', exact=True).click()
    else:
        if name == 'viewer':
            page.get_by_text('只读访客', exact=True).click()
        page.get_by_role('button', name=re.compile('进入演示')).click()
    expect(page.get_by_role('button', name='个人菜单', exact=True)).to_be_visible()


def logout(page):
    page.get_by_role('button', name='个人菜单').click()
    page.get_by_text('退出登录', exact=True).click()
    expect(page.get_by_role('heading', name='登录工作空间', exact=True)).to_be_visible()


def settle(panel):
    expect(panel.get_by_role('status')).to_have_text('调整后自动保存')


with entry_url() as url, sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv('CHROMIUM_EXECUTABLE') or None, headless=True)
    context = browser.new_context(viewport={'width': 1440, 'height': 1000}, locale='zh-CN')
    page = context.new_page()
    page.set_default_timeout(6500)
    errors = []
    puts = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('request', lambda req: puts.append(req.post_data_json)
            if req.method == 'PUT' and req.url.endswith('/appearance') else None)
    page.goto(url)
    expect(page.get_by_role('heading', name='登录工作空间', exact=True)).to_be_visible()
    current(page, 'aurora', 0.12)
    placed_root(page)
    panel = open_palette(page)
    panel.get_by_role('button', name='星云紫').click()
    current(page, 'nebula', 0.12)
    assert page.evaluate("!Object.keys(localStorage).some(k => k.startsWith('aurora-appearance-'))")
    assert not puts
    page.keyboard.press('Escape')
    expect(panel).to_be_hidden()
    login(page)
    # Use only disposable test accounts: this smoke intentionally changes and saves their preferences.
    current(page, 'aurora', 0.12)
    panel = open_palette(page)
    expect(panel.get_by_role('button', name='极光蓝')).to_have_attribute('aria-pressed', 'true')
    assert panel.locator('img').count() == 5
    page.wait_for_function(
        """() => Array.from(document.querySelectorAll('[aria-label="工作空间外观"] img')).every(i => i.complete && i.naturalWidth > 0)"""
    )
    for id, label, color in presets[1:] + [presets[0], presets[2]]:
        panel.get_by_role('button', name=label).click()
        current(page, id, 0.12, color)
        assert page.locator('.appearance-backdrop').evaluate("""async el => {
          const photo = new Image();
          photo.src = getComputedStyle(el).backgroundImage.slice(5, -2);
          await photo.decode();
          return photo.naturalWidth >= 1000;
        }""")
        expect(panel.get_by_role('button', name=label)).to_have_attribute('aria-pressed', 'true')
        settle(panel)
    assert not live or puts[-1]['theme'] == {'colorPrimary': '#2E7D52'}
    slider = panel.get_by_role('slider', name='背景浓度')
    rail = slider.locator('xpath=..').bounding_box()
    thumb = slider.bounding_box()
    assert rail and thumb
    before = len(puts)
    y = thumb['y'] + thumb['height'] / 2
    page.mouse.move(thumb['x'] + thumb['width'] / 2, y)
    page.mouse.down()
    page.mouse.move(rail['x'] + 2, y, steps=8)
    current(page, 'forest', 0)
    assert len(puts) == before
    page.mouse.move(rail['x'] + rail['width'] / 2, y, steps=10)
    assert len(puts) == before
    page.mouse.move(rail['x'] + rail['width'] - 1, y, steps=10)
    current(page, 'forest', 0.30)
    assert len(puts) == before
    page.mouse.up()
    settle(panel)
    if live:
        assert puts[before:] == [{
            'themeBackgroundId': 'forest',
            'backgroundOpacity': 0.30,
            'theme': {'colorPrimary': '#2E7D52'},
        }], puts
    page.screenshot(path=artifacts / 'appearance-forest.png', animations='disabled')
    primary = page.get_by_role('button', name=re.compile('新建项目')).first
    expect(primary).to_have_css('background-color', 'rgb(46, 125, 82)')
    expect(page.locator('main .ant-card').first).to_have_css('background-color', 'rgb(255, 255, 255)')
    trend = page.get_by_label(re.compile('新增和完成(项目|任务)趋势'))
    expect(trend.locator('polyline[stroke="#2e7d52" i]')).to_have_count(1)
    expect(trend.locator('polyline[stroke="#37b497" i]')).to_have_count(1)
    page.keyboard.press('Escape')
    page.reload()
    current(page, 'forest', 0.30, '#2e7d52')
    page.locator('nav').get_by_text('项目管理', exact=True).click()
    chart = page.get_by_role('img', name=re.compile('各部门项目数量'))
    bar = chart.locator('path[fill="#2e7d52" i]').first
    expect(bar).to_be_visible()
    bar.click()
    expect(page.get_by_text(re.compile('当前：'))).to_be_visible()
    expect(page.locator('main table').first).to_be_visible()
    expect(page.locator('main .ant-table').first).to_have_css('background-color', 'rgb(255, 255, 255)')
    if live:
        other = browser.new_context(locale='zh-CN').new_page()
        other.goto(url)
        login(other)
        current(other, 'forest', 0.30, '#2e7d52')
        other.context.close()

        # Delay the real GET after a stale local cache is displayed. No complete PUT may
        # leave the browser until server values arrive, otherwise an untouched field is lost.
        page.evaluate("""() => {
          const key = Object.keys(localStorage).find(k => k.startsWith('aurora-appearance-v1:api:'));
          const old = JSON.parse(localStorage.getItem(key));
          localStorage.setItem(key, JSON.stringify({...old, backgroundOpacity: 0.12}));
        }""")
        page.add_init_script("""(() => {
          const fetchOriginal = window.fetch.bind(window);
          window.fetch = async (...args) => {
            const [req] = args;
            if (req instanceof Request && req.method === 'GET' && req.url.endsWith('/api/appearance')) {
              window.appearanceReadPending = true;
              window.fetch = fetchOriginal;
              await new Promise(resolve => { window.releaseAppearanceRead = resolve; });
            }
            return fetchOriginal(...args);
          };
        })()""")
        page.reload()
        page.wait_for_function("window.appearanceReadPending === true")
        current(page, 'forest', 0.12)
        panel = open_palette(page)
        expect(panel.get_by_role('status')).to_have_text('正在同步已保存外观…')
        expect(panel.get_by_role('button', name='琥珀橙')).to_be_disabled()
        expect(panel.get_by_role('slider', name='背景浓度')).to_have_attribute('aria-disabled', 'true')
        assert len(puts) == before + 1
        page.evaluate('window.releaseAppearanceRead()')
        current(page, 'forest', 0.30)
        settle(panel)
        expect(panel.get_by_role('button', name='琥珀橙')).to_be_enabled()
        page.route('**/api/appearance', lambda route: route.fulfill(status=503, json={'message': '离线'})
                   if route.request.method == 'PUT' else route.continue_())
        panel.get_by_role('button', name='琥珀橙').click()
        current(page, 'amber', 0.30)
        expect(panel.get_by_role('status')).to_have_text('外观未保存，当前仅预览')
        page.unroute('**/api/appearance')
        panel.get_by_role('button', name='重试').click()
        settle(panel)
        panel.get_by_role('button', name='森林绿').click()
        settle(panel)
        page.keyboard.press('Escape')
    logout(page)
    current(page, 'aurora', 0.12)
    login(page, 'viewer')
    page.goto(url + '#/')
    expect(page.get_by_role('heading', name='运营概览', exact=True)).to_be_visible()
    current(page, 'aurora', 0.12)
    page.set_viewport_size({'width': 390, 'height': 844})
    panel = open_palette(page)
    panel.get_by_role('button', name='深海青').click()
    current(page, 'ocean', 0.12, '#0d9488')
    settle(panel)
    placed_root(page)
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.screenshot(path=artifacts / 'appearance-mobile.png', animations='disabled')
    panel.evaluate("""el => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))""")
    box = panel.bounding_box()
    assert box and box['x'] >= -1 and box['width'] + box['x'] <= 391, box
    page.keyboard.press('Escape')
    page.get_by_role('button', name='打开菜单').click()
    nav = page.get_by_role('navigation', name='主菜单')
    expect(nav).to_be_visible()
    color, bg, active = nav.evaluate("""nav => {
      const parent = getComputedStyle(nav.parentElement);
      const selected = nav.querySelector('[role=menuitem].ant-menu-item-selected');
      return [parent.getPropertyValue('--primary').trim().toLowerCase(), parent.backgroundColor,
        selected && getComputedStyle(selected).color];
    }""")
    assert color == '#0d9488' and '0.68' in bg and active == 'rgb(13, 148, 136)', (color, bg, active)
    nav.get_by_text('项目管理', exact=True).click()
    expect(page.get_by_role('heading', name='项目管理', exact=True)).to_be_visible()
    logout(page)
    login(page)
    current(page, 'forest', 0.30, '#2e7d52')
    assert not errors, errors
    print('Appearance browser test passed:', 'API' if live else 'Pages Mock')
    browser.close()
