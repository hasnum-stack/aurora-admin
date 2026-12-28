"""Browser test against a disposable Nginx+API database, or the public Mock preview."""
import os
import re
from playwright.sync_api import expect, sync_playwright

base = os.environ['AURORA_ORG_URL'].rstrip('/') + '/'
is_mock = os.getenv('AURORA_ORG_MOCK') == '1'
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv('CHROMIUM_EXECUTABLE') or None)
    context = browser.new_context(viewport={'width':1440,'height':1000}, locale='zh-CN')
    page = context.new_page()
    page.set_default_timeout(7000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    def button(text):
        return page.get_by_role('button', name=re.compile(text))
    def menu(text):
        page.get_by_role('navigation', name='主菜单').get_by_text(text, exact=True).click()
    def heading(text):
        expect(page.get_by_role('heading', name=text, exact=True)).to_be_visible()
    def login(username, password):
        page.get_by_label('登录账号').fill(username)
        page.get_by_label('密码', exact=True).fill(password)
        button('登录工作空间').click()
    page.goto(base)
    if is_mock:
        button('进入演示').click()
    else:
        login('admin', 'Aurora-Admin-2026!')
    heading('工作台')
    menu('组织权限')
    menu('部门管理')
    heading('部门管理')
    expect(page.get_by_text('组织结构',exact=True)).to_be_visible()
    if is_mock:
        expect(page.get_by_text('公开预览：组织示例仅供查看。',exact=False)).to_be_visible()
        expect(button('新建部门')).to_have_count(0)
        menu('角色管理')
        heading('角色管理')
        expect(page.get_by_text('系统管理员',exact=True)).to_be_visible()
        menu('用户管理')
        heading('用户管理')
        expect(page.get_by_text('演示管理员',exact=True)).to_be_visible()
    else:
        button('新建部门').click()
        page.get_by_label('部门名称').fill('浏览器测试部门')
        button('保存部门').click()
        expect(page.get_by_text('浏览器测试部门',exact=True)).to_be_visible()
        menu('角色管理')
        heading('角色管理')
        button('新建角色').click()
        page.get_by_label('角色名称').fill('浏览器测试角色')
        page.get_by_role('checkbox',name='项目管理',exact=True).check()
        page.get_by_role('checkbox',name='查看项目与统计',exact=True).check()
        page.get_by_label('查看项目与统计范围').click()
        page.get_by_text('仅本部门',exact=True).last.click()
        button('保存角色').click()
        expect(page.get_by_text('浏览器测试角色',exact=True)).to_be_visible()
        menu('用户管理')
        heading('用户管理')
        button('新建用户').click()
        page.get_by_label('姓名',exact=True).fill('浏览器新人')
        page.get_by_label('登录账号',exact=True).fill('browser-learner')
        page.get_by_label('初始密码',exact=True).fill('Browser-Learner-2026!')
        page.get_by_role('combobox',name='所属部门').click()
        page.get_by_text('浏览器测试部门',exact=True).last.click()
        page.get_by_role('combobox',name='分配角色').click()
        page.get_by_text('浏览器测试角色',exact=True).last.click()
        button('保存用户').click()
        expect(page.get_by_text('browser-learner',exact=True)).to_be_visible()
        button('个人菜单').click()
        page.get_by_text('退出登录',exact=True).click()
        heading('登录工作空间')
        login('browser-learner','Browser-Learner-2026!')
        heading('工作台')
        menu('项目管理')
        heading('项目管理')
        expect(page.get_by_role('navigation',name='主菜单').get_by_text('组织权限')).to_have_count(0)
        expect(page.get_by_text('企业运营平台升级',exact=True)).to_have_count(0)
        expect(button('新建项目')).to_have_count(0)
        page.goto(base+'#/org/users')
        expect(page.get_by_text('没有访问权限',exact=True)).to_be_visible()

        # Cookie changes in another tab must not promote this tab's cached UI or requests.
        page.goto(base+'#/list')
        heading('项目管理')
        previous_id = page.evaluate("async () => (await (await fetch('/api/session')).json()).id")
        other = page.context.new_page()
        other.goto(base+'#/login')
        other.get_by_label('登录账号').fill('admin')
        other.get_by_label('密码',exact=True).fill('Aurora-Admin-2026!')
        other.get_by_role('button',name='登录工作空间',exact=True).click()
        expect(other.get_by_role('heading',name='工作台')).to_be_visible()
        heading('登录工作空间')
        expect(button('新建项目')).to_have_count(0)
        mismatch = page.evaluate("""async id => {
            const r = await fetch('/api/projects', {headers:{'X-Aurora-Actor':String(id)}});
            return [r.status,r.headers.get('X-Aurora-Session-Changed')];
        }""",previous_id)
        assert mismatch == [409,'1'], mismatch
        expect(other.get_by_role('heading',name='工作台')).to_be_visible()
        other.close()
    assert not errors,errors
    print('PASS: organization navigation and ' + ('read-only mock example' if is_mock else 'department, role, account creation, restricted-login navigation, cross-tab actor binding'))
    browser.close()
