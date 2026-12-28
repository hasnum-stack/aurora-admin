"""Exercise the production app at a GitHub Pages-like subpath, or at AURORA_ENTRY."""
from contextlib import contextmanager
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
import re
from threading import Thread

from playwright.sync_api import expect, sync_playwright

root = Path(__file__).resolve().parents[1]
artifacts = root / 'artifacts'
artifacts.mkdir(exist_ok=True)


@contextmanager
def entry_url():
    remote = os.getenv('AURORA_URL')
    if remote:
        yield remote.rstrip('/') + '/'
        return
    entry = os.getenv('AURORA_ENTRY')
    if entry:
        yield (root / entry).as_uri()
        return
    # Serve only the built site, mounted one level below the domain root.
    class Handler(SimpleHTTPRequestHandler):
        def do_GET(self):
            if not self.path.startswith('/aurora-admin/'):
                self.send_error(404)
                return
            self.path = self.path.removeprefix('/aurora-admin')
            super().do_GET()

        def log_message(self, *_):
            pass

    with ThreadingHTTPServer(('127.0.0.1', 0), partial(Handler, directory=root / 'dist')) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            yield f'http://127.0.0.1:{server.server_port}/aurora-admin/'
        finally:
            server.shutdown()


with entry_url() as url, sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv('CHROMIUM_EXECUTABLE') or None, headless=True)
    page = browser.new_page(viewport={'width': 1440,'height': 1000}, locale='zh-CN')
    page.set_default_timeout(6000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))

    def button(name):
        return page.get_by_role('button', name=re.compile(name))

    def login(role):
        if os.getenv('AURORA_URL'):
            page.get_by_label('登录账号').fill(role)
            page.get_by_label('密码', exact=True).fill(
                os.environ.get('AURORA_TEST_ADMIN_PASSWORD', 'Aurora-Admin-2026!') if role == 'admin'
                else os.environ.get('AURORA_TEST_VIEWER_PASSWORD', 'Aurora-Viewer-2026!')
            )
            button('登录工作空间').click()
        else:
            if role == 'viewer':
                page.get_by_text('只读访客', exact=True).click()
            button('进入演示').click()

    def heading(name):
        expect(page.get_by_role('heading', name=name, exact=True)).to_be_visible()

    def menu(name):
        page.get_by_role('navigation',name='主菜单').get_by_text(name, exact=True).click()

    def snap(name):
        page.screenshot(path=artifacts / f'{name}.png', full_page=True, animations='disabled')

    def sidebar_metrics(compact):
        nav = page.get_by_role('navigation', name='主菜单')
        metrics = nav.evaluate("""nav => {
          const sidebar = nav.parentElement;
          const menu = nav.querySelector('[role="menu"]');
          return {
            width: sidebar.getBoundingClientRect().width,
            client: sidebar.clientWidth,
            scroll: sidebar.scrollWidth,
            menuRight: menu.getBoundingClientRect().right,
            sidebarRight: sidebar.getBoundingClientRect().left + sidebar.clientWidth
          };
        }""")
        assert metrics['width'] == (80 if compact else 236), metrics
        assert metrics['scroll'] <= metrics['client'], metrics
        assert metrics['menuRight'] <= metrics['sidebarRight'] + 0.5, metrics

    def activity_geometry(check_hover=False):
        # Inspect every row (including the final active item), but never style Ant Design's internals.
        avatars = page.locator('main .ant-timeline .ant-avatar')
        expect(avatars.first).to_be_visible()

        def check():
            items = avatars.evaluate_all("""els => els.map(el => {
              const icon = el.getBoundingClientRect();
              const rail = el.closest('.ant-timeline-item')
                .querySelector('.ant-timeline-item-rail')?.getBoundingClientRect();
              const centerX = r => (r.left + r.right) / 2;
              return {width: icon.width, height: icon.height, center: centerX(icon),
                radius: getComputedStyle(el).borderTopLeftRadius,
                railOffset: rail?.height ? Math.abs(centerX(icon) - centerX(rail)) : null};
            })""")
            assert len(items) >= 2, items
            assert any(item['railOffset'] is not None for item in items), items
            for item in items:
                assert abs(item['width'] - 32) < 0.5 and abs(item['height'] - 32) < 0.5, items
                assert item['radius'] == '50%' or item['radius'].endswith('px') and float(item['radius'][:-2]) >= 16, items
                assert abs(item['center'] - items[0]['center']) <= 1, items
                assert item['railOffset'] is None or item['railOffset'] <= 1, items

        check()
        if check_hover:
            for avatar in avatars.all():
                # AntD's inset hit-area belongs to the icon wrapper, not the avatar span.
                wrapper = avatar.locator('xpath=..')
                wrapper.hover()
                assert wrapper.evaluate("el => el.matches(':hover')")
                check()

    try:
        page.goto(url)
        heading('登录工作空间')
        snap('login')
        login('admin')
        heading('工作台')
        menu('运营概览')
        heading('运营概览')
        expect(page.get_by_text('智能客服工作台', exact=True)).to_be_visible()
        chart = page.get_by_label(re.compile(r'新增和完成(任务|项目)趋势'))
        old = chart.text_content()
        page.get_by_text('近 30 天',exact=True).click()
        expect(chart).not_to_have_text(old)
        page.get_by_text('近 7 天',exact=True).click()
        snap('dashboard')
        menu('项目管理')
        heading('项目管理')
        facet = page.get_by_role('img', name=re.compile('各部门项目数量'))
        expect(facet).to_have_attribute('aria-label', re.compile('前端研发 3 项'))
        expect(facet.locator('svg')).to_be_visible()
        # A real click filters the table, while the facet keeps the other departments.
        box = page.wait_for_function("""() => {
          const shell = document.querySelector('.appearance-shell');
          if (!shell) return false;
          const color = getComputedStyle(shell).getPropertyValue('--primary').trim().toLowerCase();
          const paths = document.querySelectorAll('[aria-label^="各部门项目数量"] svg path[fill]');
          const bar = Array.from(paths).find(path => path.getAttribute('fill').toLowerCase() === color);
          const rect = bar?.getBoundingClientRect();
          return rect?.width > 0 ? {x: rect.x, y: rect.y, width: rect.width, height: rect.height} : false;
        }""").json_value()
        bar_x = box['x'] + box['width'] / 2
        bar_y = box['y'] + box['height'] / 2
        page.mouse.click(bar_x, bar_y)
        expect(page.get_by_text('当前：前端研发', exact=True)).to_be_visible()
        expect(page.get_by_text('智能客服工作台', exact=True)).to_have_count(0)
        expect(facet).to_have_attribute('aria-label', re.compile('产品设计 2 项'))
        page.mouse.click(bar_x, bar_y)
        expect(page.get_by_text('智能客服工作台', exact=True)).to_be_visible()
        # Confirm the status filter changes counts without depending on chart selection.
        page.get_by_role('combobox', name='项目状态').click()
        page.get_by_text('已完成', exact=True).last.click()
        expect(facet).to_have_attribute('aria-label', re.compile('前端研发 1 项'))
        expect(facet).to_have_attribute('aria-label', re.compile('业务研发 0 项'))
        button('重置').click()
        expect(facet).to_have_attribute('aria-label', re.compile('前端研发 3 项'))
        search = page.get_by_placeholder('搜索项目名称、编号...')
        search.fill('智能客服')
        expect(page.get_by_text('智能客服工作台',exact=True)).to_be_visible()
        expect(page.get_by_text('企业运营平台升级',exact=True)).to_have_count(0)
        expect(facet).to_have_attribute('aria-label', re.compile('产品设计 1 项'))
        expect(facet).to_have_attribute('aria-label', re.compile('前端研发 0 项'))
        with page.expect_download() as download:
            button('导出 CSV').click()
        csv = download.value.path().read_text(encoding='utf-8-sig')
        assert '智能客服工作台' in csv and '企业运营平台升级' not in csv
        search.clear()
        expect(page.get_by_text('企业运营平台升级',exact=True)).to_be_visible()
        snap('projects')
        page.get_by_title('2',exact=True).click()
        expect(page.get_by_text('权限中心重构',exact=True)).to_be_visible()
        expect(facet).to_have_attribute('aria-label', re.compile('前端研发 3 项'))
        search.fill('不存在的项目')
        button('新建项目').click()
        page.get_by_placeholder('输入项目名称').fill('自动化测试项目')
        if os.getenv('AURORA_URL'):
            page.get_by_role('dialog').get_by_role('combobox', name='所属部门').click()
            page.get_by_text('AURORA 工作空间 / 前端研发', exact=True).last.click()
        button('创建项目').click()
        created = page.get_by_text('自动化测试项目',exact=True)
        expect(created).to_be_visible()
        expect(facet).to_have_attribute('aria-label', re.compile('前端研发 4 项'))
        page.reload()
        expect(created).to_be_visible()
        expect(facet).to_have_attribute('aria-label', re.compile('前端研发 4 项'))
        page.get_by_role('row').filter(has_text='自动化测试项目').get_by_role('button',name=re.compile('编\\s*辑')).click()
        page.get_by_placeholder('输入项目名称').fill('测试项目二')
        button('保存修改').click()
        page.get_by_text('测试项目二',exact=True).click()
        expect(page.get_by_text('项目详情',exact=True)).to_be_visible()
        page.keyboard.press('Escape')
        button('更多操作 测试项目二').click()
        page.get_by_text('删除',exact=True).click()
        page.get_by_role('dialog').get_by_role('button',name=re.compile('删\\s*除')).click()
        expect(page.get_by_text('测试项目二',exact=True)).to_have_count(0)
        expect(facet).to_have_attribute('aria-label', re.compile('前端研发 3 项'))
        menu('多级路由')
        menu('项目报表')
        menu('交付进度')
        heading('交付进度')
        expect(page).to_have_url(url+'#/demo/reports/delivery')
        page.reload()
        heading('交付进度')
        expect(page.locator('header')).to_contain_text('项目报表')
        snap('nested')
        button('查看团队分布').click()
        heading('团队分布')
        menu('团队成员')
        heading('团队成员')
        menu('动态记录')
        heading('动态记录')
        activity_geometry(check_hover=True)
        page.mouse.move(0, 0)
        snap('activity')
        sidebar_metrics(False)
        button('收起侧栏').click()
        expect(button('展开侧栏')).to_be_visible()
        sidebar_metrics(True)
        snap('sidebar-collapsed')
        partition = page.get_by_role('navigation', name='主菜单').get_by_role('img', name='partition')
        partition.hover()
        page.get_by_role('menuitem', name=re.compile('项目报表')).hover()
        page.get_by_role('menuitem', name=re.compile('交付进度')).click()
        heading('交付进度')
        sidebar_metrics(True)
        button('展开侧栏').click()
        expect(button('收起侧栏')).to_be_visible()
        sidebar_metrics(False)
        menu('系统设置')
        heading('系统设置')
        page.get_by_label('工作空间名称').fill('云端测试')
        button('保存设置').click()
        expect(page.get_by_text('云端测试',exact=True)).to_be_visible()
        button('个人菜单').click()
        page.get_by_text('退出登录',exact=True).click()
        heading('登录工作空间')
        page.goto(url+'#/settings')
        expect(page).to_have_url(url+'#/login')
        login('viewer')
        heading('工作台')
        page.goto(url+'#/settings')
        expect(page.get_by_text('没有访问权限',exact=True)).to_be_visible()
        menu('项目管理')
        heading('项目管理')
        expect(button('新建项目')).to_have_count(0)
        expect(page.get_by_text('企业运营平台升级',exact=True)).to_be_visible()
        page.set_viewport_size({'width':390,'height':844})
        button('打开菜单').click()
        menu('运营概览')
        heading('运营概览')
        expect(chart).to_be_visible()
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        expect(page.get_by_text('偏好已保存',exact=True)).to_have_count(0)
        snap('mobile')
        button('打开菜单').click()
        menu('项目管理')
        expect(facet.locator('svg')).to_be_visible()
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        snap('mobile-projects')
        button('打开菜单').click()
        menu('动态记录')
        heading('动态记录')
        activity_geometry()
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        snap('mobile-activity')
        assert not errors, errors
        print('PASS: login, charts, department facet, filters, CSV, pagination, CRUD, persistence, deep route reload, settings, visitor guard, timeline alignment, collapsed submenus, mobile; no page errors')
    except Exception:
        print(page.url, page.locator('body').inner_text()[:1000], errors)
        snap('failure')
        raise
    finally:
        browser.close()
