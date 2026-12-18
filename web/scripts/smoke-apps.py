"""End-to-end form app flow. AURORA_URL must use a disposable PostgreSQL database."""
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
    context = browser.new_context(viewport={'width': 1440, 'height': 1080}, locale='zh-CN', timezone_id='Asia/Shanghai')
    page = context.new_page()
    page.set_default_timeout(8000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))

    def snap(name):
        page.screenshot(path=artifacts / f"apps-{'api' if live else 'mock'}-{name}.png", animations='disabled', style='.ant-message {display:none !important}')
    def button(label, scope=page):
        return scope.get_by_role('button', name=re.compile(''.join(re.escape(c)+r'\s*' for c in label)))
    def heading(name):
        expect(page.get_by_role('heading', name=name, exact=True)).to_be_visible()
    def nav(label):
        return page.get_by_role('navigation', name='主菜单').get_by_text(label,exact=True)
    def select(label,value,scope=page):
        scope.get_by_role('combobox',name=label).click()
        page.get_by_text(value,exact=True).last.click()
    def login(name='admin'):
        if live:
            page.get_by_label('登录账号').fill(name)
            page.get_by_label('密码',exact=True).fill(f'Aurora-{name.title()}-2026!')
            button('登录工作空间').click()
        else:
            if name=='viewer':
                page.get_by_text('只读访客',exact=True).click()
            button('进入演示').click()
        expect(button('个人菜单')).to_be_visible()
    def logout():
        button('个人菜单').click()
        page.get_by_text('退出登录',exact=True).click()
        heading('登录工作空间')
    def publish():
        button('发布').first.click()
        button('确认发布').click()
        expect(page.get_by_text('新版本已发布',exact=True)).to_be_visible()
    def group(name):
        page.get_by_role('tree',name='应用菜单树').get_by_text(name,exact=True).click()

    canvas = page.locator('[data-form-canvas]')
    rows = canvas.locator('[data-canvas-field]')
    marker = page.locator('[data-insertion]')

    def grab(label):
        source = button(f'添加{label}')
        box = source.bounding_box()
        assert box, f'Missing palette button: {label}'
        page.mouse.move(box['x'] + box['width'] / 2, box['y'] + box['height'] / 2)
        page.mouse.down()

    def point_at(box, x=.5, y=.5):
        assert box
        page.mouse.move(box['x'] + box['width'] * x, box['y'] + box['height'] * y, steps=12)

    page.goto(url)
    login()
    nav('应用中心').click()
    heading('应用中心')
    button('新建应用').click()
    page.get_by_label('应用名称',exact=True).fill('请假管理')
    page.get_by_label('应用说明',exact=True).fill('创建请假记录，统一管理假期类型、时间与事由。')
    select('起始模板','请假管理示例',page.get_by_role('dialog'))
    button('创建并设计').click()
    heading('表单设计')
    design_hash = page.url.split('#',1)[1]
    app_hash = design_hash.removesuffix('/design')
    expect(page.get_by_text('6 / 40 字段',exact=True)).to_be_visible()
    grab('单行文本')
    point_at(rows.nth(2).bounding_box(), x=.25, y=.85)
    expect(marker).to_have_attribute('data-insertion', '3')
    expect(marker).to_have_text('在此添加「单行文本」')
    expect(page.locator('[data-dnd-overlay]').get_by_text('单行文本',exact=True)).to_be_visible()
    expect(rows).to_have_count(6)
    snap('drag-insertion')
    page.mouse.up()
    expect(rows).to_have_count(7)
    expect(rows.nth(3)).to_have_attribute('data-active', 'true')
    expect(marker).to_have_count(0)
    expect(page.get_by_label('字段名称')).to_have_value('单行文本')
    snap('drag-selected')
    page.get_by_label('字段名称').fill('交接安排')
    button('上移交接安排').click()
    expect(page.get_by_label('字段名称')).to_have_value('交接安排')
    button('保存草稿').click()
    expect(page.get_by_text('草稿已保存',exact=True)).to_be_visible()
    snap('designer')
    button('预览').click()
    expect(page.get_by_role('dialog').get_by_label('交接安排')).to_be_visible()
    page.keyboard.press('Escape')
    publish()
    page.get_by_role('link',name='应用中心',exact=True).first.click()
    heading('应用中心')
    page.get_by_role('heading',name='请假管理',exact=True).wait_for()
    snap('center')
    button('菜单',page.get_by_role('region',name='可访问的应用')).click()
    button('新建一级分组').click()
    page.get_by_label('分组名称').fill('组织协作')
    button('加子分组').click()
    page.get_by_label('分组名称').fill('考勤与假期')
    button('添加应用').click()
    expect(page.get_by_text('组织协作 / 考勤与假期 / 请假管理',exact=True)).to_be_visible()
    button('保存菜单').click()
    expect(page.get_by_text('菜单已更新',exact=True)).to_be_visible()
    expect(nav('组织协作')).to_be_visible()
    snap('menu')
    nav('组织协作').click()
    nav('考勤与假期').click()
    nav('请假管理').click()
    heading('请假管理')
    expect(page).to_have_url(url+'#'+app_hash)
    button('新增记录').click()
    drawer=page.get_by_role('dialog',name=re.compile('新增记录'))
    drawer.get_by_label('申请人').fill('林夏')
    select('请假类型','年假',drawer)
    for label,value in [('开始日期','2026-12-22'),('结束日期','2026-12-23')]:
        drawer.get_by_label(label).fill(value)
        drawer.get_by_label(label).press('Enter')
    drawer.get_by_label('请假天数').press_sequentially('2')
    drawer.get_by_label('交接安排').fill('评审交由同组同事跟进')
    drawer.get_by_label('请假事由').fill('个人事务')
    snap('entry')
    button('保存记录',drawer).click()
    expect(page.get_by_role('row').filter(has_text='林夏')).to_be_visible()
    expect(page.get_by_role('row').filter(has_text='林夏')).to_contain_text('2026-12-22')
    snap('records')
    page.reload()
    heading('请假管理')
    expect(nav('请假管理')).to_be_visible()
    expect(page.get_by_role('row').filter(has_text='林夏')).to_be_visible()

    # Change a published field label and verify the old record still uses the stored V1 schema.
    page.get_by_role('link',name='表单设计',exact=False).click()
    heading('表单设计')
    page.get_by_label('字段名称').fill('填写人')
    publish()
    expect(page.get_by_text('已发布 · V2',exact=True)).to_be_visible()
    page.get_by_role('link',name='打开线上表单',exact=True).click()
    heading('请假管理')
    expect(page.get_by_role('columnheader',name='填写人',exact=True)).to_be_visible()
    button('详情',page.get_by_role('row').filter(has_text='林夏')).click()
    detail=page.get_by_role('dialog',name=re.compile('记录详情'))
    expect(detail.get_by_text('表单版本 V1',exact=True)).to_be_visible()
    expect(detail.get_by_text('申请人',exact=True)).to_be_visible()
    page.keyboard.press('Escape')
    button('编辑',page.get_by_role('row').filter(has_text='林夏')).click()
    drawer=page.get_by_role('dialog',name=re.compile('编辑记录'))
    drawer.get_by_label('请假事由').fill('探亲')
    button('保存记录',drawer).click()
    expect(page.get_by_role('row').filter(has_text='探亲')).to_be_visible()

    # Reposition the leaf to root using the menu editor without changing ID or records.
    nav('应用中心').click()
    page.get_by_role('tab',name='菜单管理').click()
    group('请假管理')
    select('移动到','一级菜单')
    button('保存菜单').click()
    expect(nav('请假管理')).to_be_visible()
    nav('请假管理').click()
    expect(page).to_have_url(url+'#'+app_hash)
    expect(page.get_by_role('row').filter(has_text='探亲')).to_be_visible()

    # No grant => direct route denied. Read grant => entry + details, but no writes.
    logout()
    page.goto(url+'#'+app_hash)
    login('viewer')
    expect(page.get_by_text('应用不可访问',exact=True)).to_be_visible()
    expect(nav('请假管理')).to_have_count(0)
    logout()
    login()
    nav('应用中心').click()
    button('授权').click()
    roles=page.get_by_role('dialog',name=re.compile('角色授权'))
    viewer=roles.get_by_role('row').filter(has_text=re.compile('访客|普通成员'))
    viewer.get_by_role('combobox').click()
    page.get_by_text('仅查看',exact=True).last.click()
    button('保存授权',roles).click()
    expect(roles).to_be_hidden()
    logout()
    page.goto(url+'#'+app_hash)
    login('viewer')
    heading('请假管理')
    expect(nav('请假管理')).to_be_visible()
    expect(button('新增记录')).to_have_count(0)
    expect(page.get_by_role('row').filter(has_text='探亲')).to_be_visible()
    if not live:
        logout()
        login()
        nav('应用中心').click()
        button('新建应用').click()
        page.get_by_label('应用名称',exact=True).fill('空白表单示例')
        select('起始模板','空白应用',page.get_by_role('dialog'))
        button('创建并设计').click()
        heading('表单设计')
        grab('日期')
        point_at(canvas.bounding_box())
        expect(canvas.get_by_text('松开添加「日期」')).to_be_visible()
        snap('drag-empty')
        page.mouse.up()
        expect(rows).to_have_count(1)
        expect(page.get_by_label('字段名称')).to_have_value('日期')

        # First position, then keyboard/click add to end with no duplicate.
        grab('下拉选择')
        point_at(rows.first.bounding_box(), y=.12)
        expect(marker).to_have_attribute('data-insertion', '0')
        page.mouse.up()
        expect(rows.first).to_contain_text('下拉选择')
        button('添加数字').press('Enter')
        expect(rows).to_have_count(3)
        expect(rows.last).to_contain_text('数字')
        button('添加单行文本').click()
        expect(rows).to_have_count(4)
        expect(rows.last).to_contain_text('单行文本')

        # Cancellation never modifies the draft or property selection.
        grab('日期')
        point_at(rows.first.bounding_box(), y=.2)
        expect(marker).to_have_attribute('data-insertion', '0')
        page.keyboard.press('Escape')
        expect(marker).to_have_count(0)
        point_at(button('添加日期').bounding_box())
        page.mouse.up()
        expect(rows).to_have_count(4)
        expect(page.get_by_label('字段名称')).to_have_value('单行文本')

        # Just outside the canvas: an overlapping drag ghost is not a valid target.
        grab('日期')
        point_at(rows.first.bounding_box(), y=.2)
        expect(marker).to_have_count(1)
        point_at(canvas.bounding_box(), x=-.01, y=.25)
        expect(marker).to_have_count(0)
        page.mouse.up()
        expect(rows).to_have_count(4)

        for _ in range(35):
            button('添加数字').click()
        expect(rows).to_have_count(39)
        canvas.evaluate('(node) => { node.scrollTop = 0 }')
        view = canvas.bounding_box()
        page_scroll = page.evaluate('window.scrollY')
        grab('日期')
        point_at(view, y=.983)
        expect(marker).to_have_attribute('data-insertion', '39')
        assert canvas.evaluate('(node) => node.scrollTop') > 1000
        assert page.evaluate('window.scrollY') == page_scroll
        page.mouse.up()
        expect(rows).to_have_count(40)
        expect(rows.last).to_have_attribute('data-active', 'true')
        expect(rows.last).to_contain_text('日期')
        expect(marker).to_have_count(0)
        expect(button('添加日期')).to_be_disabled()
        grab('日期')
        point_at(canvas.bounding_box(), y=.7)
        page.mouse.up()
        expect(rows).to_have_count(40)
        expect(marker).to_have_count(0)
        print('PASS: drag overlay, empty and middle placement, first slot, keyboard, click, Escape, outside, canvas-only scroll and field cap')
    assert not errors, errors
    print('PASS: create, design, draft, preview, publish, three-level menu, records, version history, menu move, role authorization:', 'API' if live else 'Pages Mock')
    browser.close()
