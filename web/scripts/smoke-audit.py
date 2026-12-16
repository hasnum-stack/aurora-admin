"""Chromium checks for the audit UI. For AURORA_URL, use a disposable demo database."""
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


with entry_url() as url, sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv('CHROMIUM_EXECUTABLE') or None, headless=True)
    context = browser.new_context(viewport={'width': 1440, 'height': 1000}, locale='zh-CN', timezone_id='Asia/Shanghai')
    page = context.new_page()
    page.set_default_timeout(8000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))

    def button(name):
        return page.get_by_role('button', name=re.compile(name))

    def heading(name):
        expect(page.get_by_role('heading', name=name, exact=True)).to_be_visible()

    def menu(name):
        page.get_by_role('navigation', name='主菜单').get_by_text(name, exact=True).click()

    def login(name='admin', password=None):
        if live:
            page.get_by_label('登录账号').fill(name)
            page.get_by_label('密码', exact=True).fill(password or f'Aurora-{name.title()}-2026!')
            button('登录工作空间').click()
        else:
            if name == 'viewer':
                page.get_by_text('只读访客', exact=True).click()
            button('进入演示').click()
        expect(button('个人菜单')).to_be_visible()

    def logout():
        button('个人菜单').click()
        page.get_by_text('退出登录', exact=True).click()
        heading('登录工作空间')

    def select(label, value):
        page.get_by_role('combobox', name=label).click()
        page.get_by_text(value, exact=True).last.click()

    def open_detail(row):
        row.get_by_role('button', name='查看', exact=True).click()
        drawer = page.get_by_role('dialog', name='审计详情')
        expect(drawer).to_be_visible()
        return drawer

    def filters_apply():
        page.get_by_role('button', name=re.compile(r'查\s*询')).click()

    def filters_reset():
        page.get_by_role('button', name=re.compile(r'重\s*置')).click()

    def close_detail():
        page.keyboard.press('Escape')
        expect(page.get_by_role('dialog', name='审计详情')).to_be_hidden()

    page.goto(url)
    login()
    heading('运营概览')
    if not live:
        page.evaluate("""() => {
          const key = 'aurora-session-v3';
          const old = JSON.parse(sessionStorage.getItem(key));
          old.state.user.permissions = old.state.user.permissions.filter(code => code !== 'audit.read');
          sessionStorage.setItem(key, JSON.stringify(old));
        }""")
        page.reload()
        heading('运营概览')
    expect(page.get_by_role('navigation', name='主菜单').get_by_text('动态记录', exact=True)).to_be_visible()

    if live:
        # Change a real role via UI. The exact same grant will open the custom account's audit menu.
        menu('组织权限')
        menu('角色管理')
        heading('角色管理')
        button('新建角色').click()
        page.get_by_label('角色名称').fill('审计验收角色')
        page.get_by_role('checkbox', name='查看项目与统计', exact=True).check()
        button('保存角色').click()
        role_row = page.get_by_role('row').filter(has_text='审计验收角色')
        expect(role_row).to_be_visible()
        role_row.get_by_role('button', name='编辑授权').click()
        page.get_by_role('checkbox', name='查看全企业操作审计', exact=True).check()
        button('保存角色').click()
        expect(page.get_by_role('dialog')).to_be_hidden()

    menu('项目管理')
    heading('项目管理')
    button('新建项目').click()
    page.get_by_placeholder('输入项目名称').fill('审计验收项目')
    if live:
        page.get_by_role('dialog').get_by_role('combobox', name='所属部门').click()
        page.get_by_text('AURORA 工作空间 / 前端研发', exact=True).last.click()
    button('创建项目').click()
    expect(page.get_by_text('审计验收项目', exact=True)).to_be_visible()

    if live:
        # Exercise pagination with actual API operations on the disposable project.
        result = page.evaluate("""async () => {
          const me = await (await fetch('/api/session')).json();
          const headers = {'X-Aurora-Actor': String(me.id), 'Content-Type': 'application/json'};
          const list = await (await fetch('/api/projects', {headers})).json();
          const project = list.find(p => p.name === '审计验收项目');
          const failure = await fetch('/api/projects', {method:'POST', headers, body:'{}'});
          const {name, owner, ownerId, team, departmentId, deadline} = project;
          const statuses = [];
          for (const progress of Array.from({length: 21}, (_, i) => i + 1)) {
            const res = await fetch('/api/projects/' + encodeURIComponent(project.id), {
              method: 'PUT', headers,
              body: JSON.stringify({name, owner, ownerId, team, departmentId, status: '进行中', deadline, progress}),
            });
            statuses.push(res.status);
          }
          return {failure: failure.status, statuses};
        }""")
        assert result == {'failure': 400, 'statuses': [200] * 21}, result

    menu('操作审计')
    heading('操作审计中心')
    expect(page).to_have_url(url + '#/audit')
    if not live:
        expect(page.get_by_text('演示数据：', exact=False)).to_be_visible()
    stats = page.get_by_role('region', name='今日审计概况')
    expect(stats).to_contain_text('权限变更')
    expect(page.locator('tbody tr[data-row-key]').first).to_contain_text('审计验收项目')
    snapshot = stats.inner_text()

    page.get_by_title('2', exact=True).click()
    expect(page.get_by_title('2', exact=True)).to_have_class(re.compile('pagination-item-active'))
    filters_reset()
    expect(page.get_by_title('1', exact=True)).to_have_class(re.compile('pagination-item-active'))

    page.get_by_label('关键词', exact=True).fill('没这个演示操作人')
    filters_apply()
    expect(page.get_by_text('没有符合条件的操作记录', exact=True)).to_be_visible()
    assert stats.inner_text() == snapshot
    filters_reset()

    select('业务模块', '角色管理')
    select('操作类型', '修改')
    select('操作结果', '成功')
    filters_apply()
    label = '审计验收角色' if live else '交付主管'
    row = page.get_by_role('row').filter(has_text=label)
    expect(row).to_be_visible()
    drawer = open_detail(row)
    expect(drawer.get_by_role('heading', name='权限变更')).to_be_visible()
    expect(drawer.get_by_text('查看全企业操作审计', exact=True)).to_be_visible()
    expect(drawer.get_by_text('audit.read', exact=True)).to_be_visible()
    expect(drawer.get_by_text('新增', exact=True)).to_be_visible()
    page.screenshot(path=artifacts / 'audit-detail.png', animations='disabled')
    close_detail()
    filters_reset()

    select('操作结果', '失败')
    filters_apply()
    fail = page.locator('tbody tr[data-row-key]').first
    expect(fail).to_contain_text('失败')
    drawer = open_detail(fail)
    expect(drawer.get_by_text('此记录没有可比较的快照')).to_be_visible()
    close_detail()
    filters_reset()

    if live:
        page.evaluate("""() => {
          const original = window.fetch.bind(window);
          window.fetch = async (req, ...rest) => {
            if (req instanceof Request && new URL(req.url).searchParams.get('keyword') === '延迟查询') {
              window.auditOldRequest = req;
              window.fetch = original;
              await new Promise(resolve => { window.releaseAuditRequest = resolve; });
            }
            return original(req, ...rest);
          };
        }""")
        page.get_by_label('关键词', exact=True).fill('延迟查询')
        filters_apply()
        page.wait_for_function('!!window.auditOldRequest')
        page.get_by_label('关键词', exact=True).fill('审计验收项目')
        filters_apply()
        expect(page.locator('tbody tr[data-row-key]').first).to_contain_text('审计验收项目')
        assert page.evaluate('window.auditOldRequest.signal.aborted')
        page.evaluate('window.releaseAuditRequest()')
        expect(page.locator('tbody tr[data-row-key]').first).to_contain_text('审计验收项目')
        filters_reset()
        page.route('**/api/audit-logs?*', lambda route: route.fulfill(status=503, json={'message': '暂不可用'}))
        page.get_by_label('关键词', exact=True).fill('管理员')
        filters_apply()
        expect(page.get_by_text('暂不可用')).to_be_visible()
        page.unroute('**/api/audit-logs?*')
        button('重试').click()
        expect(page.locator('tbody tr[data-row-key]').first).to_contain_text('管理员')
        filters_reset()

    page.screenshot(path=artifacts / 'audit-desktop.png', animations='disabled')
    page.set_viewport_size({'width': 390, 'height': 844})
    heading('操作审计中心')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    drawer = open_detail(page.locator('tbody tr[data-row-key]').first)
    assert drawer.bounding_box()['width'] <= 390
    page.screenshot(path=artifacts / 'audit-mobile.png', animations='disabled')
    close_detail()
    page.set_viewport_size({'width': 1440, 'height': 1000})

    if live:
        menu('用户管理') if page.get_by_text('用户管理', exact=True).is_visible() else (menu('组织权限'), menu('用户管理'))
        heading('用户管理')
        button('新建用户').click()
        page.get_by_label('姓名', exact=True).fill('演示审计员')
        page.get_by_label('登录账号', exact=True).fill('audit-browser-reader')
        page.get_by_label('初始密码', exact=True).fill('Audit-Reader-2026!')
        select('所属部门', 'AURORA 工作空间 / 前端研发')
        select('分配角色', '审计验收角色')
        button('保存用户').click()
        expect(page.get_by_text('audit-browser-reader', exact=True)).to_be_visible()
        logout()
        login('audit-browser-reader', 'Audit-Reader-2026!')
        heading('操作审计中心')
        assert page.evaluate("""async () => {
          const actor = await (await fetch('/api/session')).json();
          return (await fetch('/api/audit-logs', {headers:{'X-Aurora-Actor':String(actor.id)}})).status;
        }""") == 200

    logout()
    login('viewer')
    expect(page.get_by_role('navigation', name='主菜单').get_by_text('操作审计', exact=True)).to_have_count(0)
    page.goto(url + '#/audit')
    expect(page.get_by_text('没有访问权限', exact=True)).to_be_visible()
    if live:
        assert page.evaluate("""async () => {
          const actor = await (await fetch('/api/session')).json();
          return (await fetch('/api/audit-logs', {headers:{'X-Aurora-Actor':String(actor.id)}})).status;
        }""") == 403
    assert not errors, errors
    print('PASS: audit filters, options, detail diff, pagination, responsive layout, access guard:', 'API' if live else 'Pages Mock')
    browser.close()
