"""Test personal workbench and center through a built Pages demo or a disposable API preview."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
import os
import re

from playwright.sync_api import expect, sync_playwright

root = Path(__file__).resolve().parents[1]
live = bool(os.getenv('AURORA_URL'))
artifacts = root / 'artifacts' / ('api-preview' if live else 'workspace-preview')
artifacts.mkdir(exist_ok=True, parents=True)
server = None
if live:
    url = os.environ['AURORA_URL'].rstrip('/') + '/'
else:
    server = ThreadingHTTPServer(('127.0.0.1', 0), partial(SimpleHTTPRequestHandler, directory=root / 'dist'))
    Thread(target=server.serve_forever, daemon=True).start()
    url = f'http://127.0.0.1:{server.server_port}/'

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv('CHROMIUM_EXECUTABLE') or None, headless=True)
    context = browser.new_context(viewport={'width': 1440, 'height': 1000}, locale='zh-CN')
    page = context.new_page()
    page.set_default_timeout(10000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))

    def heading(name):
        expect(page.get_by_role('heading', name=name, exact=True)).to_be_visible()

    def menu(name):
        page.get_by_role('navigation', name='主菜单').get_by_text(name, exact=True).click()

    def button(name):
        return page.get_by_role('button', name=re.compile(re.escape(name)))

    def login(role):
        if live:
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
        heading('工作台')

    def profile():
        button('个人菜单').click()
        page.get_by_role('menuitem', name='个人中心').click()
        heading('个人中心')

    def logout():
        button('个人菜单').click()
        page.get_by_role('menuitem', name='退出登录').click()
        heading('登录工作空间')

    def section(name):
        page.get_by_role('navigation', name='个人中心导航').get_by_role('button', name=name).click()
        heading(name)

    page.goto(url)
    login('admin')
    expect(page.get_by_role('navigation', name='主菜单').get_by_text('个人中心')).to_have_count(0)
    expect(page.get_by_text('我的待办', exact=True)).to_be_visible()
    menu('运营概览')
    heading('运营概览')
    menu('应用中心')
    heading('应用中心')
    menu('工作台')
    heading('工作台')
    expect(page.get_by_role('link', name=re.compile('运营概览')).last).to_be_visible()
    page.screenshot(path=artifacts / 'workbench.png', animations='disabled', full_page=True)
    button('个人菜单').click()
    expect(page.get_by_role('menuitem', name='个人中心')).to_be_visible()
    page.screenshot(path=artifacts / 'workbench-avatar-menu.png', animations='disabled')
    page.keyboard.press('Escape')

    button('新建待办').click()
    dialog = page.get_by_role('dialog', name='新建待办')
    dialog.get_by_label('任务名称').fill('工作台验收待办')
    dialog.get_by_role('button', name=re.compile(r'保\s*存')).click()
    task = page.get_by_role('button', name=re.compile('工作台验收待办'))
    expect(task).to_be_visible()
    page.reload()
    expect(task).to_be_visible()
    task.locator('xpath=..').get_by_role('checkbox', name='完成任务').click()
    page.get_by_role('tab', name=re.compile('已完成')).click()
    expect(task).to_be_visible()

    profile()
    expect(page.get_by_role('navigation', name='主菜单').get_by_text('个人中心')).to_have_count(0)
    heading('基础资料')
    page.screenshot(path=artifacts / 'personal-center.png', full_page=True, animations='disabled')
    old_name = page.get_by_label('姓名', exact=True).input_value()
    page.get_by_label('姓名', exact=True).fill('工作台验收账号')
    page.get_by_label('个人简介').fill('端到端验收')
    button('保存修改').click()
    expect(button('个人菜单')).to_contain_text('工作台验收账号')
    section('消息偏好')
    toggle = page.get_by_role('switch')
    toggle.click()
    expect(toggle).to_have_attribute('aria-checked', 'false')
    page.reload()
    expect(toggle).to_have_attribute('aria-checked', 'false')
    section('登录记录')
    expect(page.get_by_role('table')).to_be_visible()
    section('账号安全')
    if not live:
        expect(page.get_by_text('演示身份没有真实密码', exact=False)).to_be_visible()
    section('基础资料')
    expect(page.get_by_label('姓名', exact=True)).to_have_value('工作台验收账号')
    page.get_by_label('姓名', exact=True).fill(old_name)
    page.get_by_label('个人简介').fill('')
    button('保存修改').click()
    expect(button('个人菜单')).to_contain_text(old_name)
    section('消息偏好')
    toggle.click()
    expect(toggle).to_have_attribute('aria-checked', 'true')
    logout()
    page.goto(url + '#/')
    login('viewer')
    expect(page.get_by_text('工作台验收待办')).to_have_count(0)
    expect(page.get_by_role('navigation', name='主菜单').get_by_text('系统设置')).to_have_count(0)
    button('管理快捷入口').click()
    expect(page.get_by_role('checkbox', name='系统设置')).to_have_count(0)
    page.get_by_role('dialog', name='管理快捷入口').get_by_role('button', name=re.compile(r'取\s*消')).click()
    page.set_viewport_size({'width': 390, 'height': 844})
    expect(page.get_by_text('我的待办', exact=True)).to_be_visible()
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    profile()
    heading('基础资料')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.screenshot(path=artifacts / 'personal-center-mobile.png', full_page=True, animations='disabled')
    assert not errors, errors
    browser.close()
    print('PASS: workbench, persisted todo, personal profile, preferences, role isolation, mobile')

if server:
    server.shutdown()
