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

    def verify_node_header(node, label):
        header = node.locator(':scope > [data-node-header]')
        heading = header.locator('[data-node-heading]')
        actions = header.locator('[data-node-actions]')
        expect(heading).to_have_text('')
        expect(heading.get_by_role('button')).to_have_count(1)
        handle = heading.get_by_role('button', name=f'拖动{label}', exact=True)
        expect(handle).to_be_visible()
        expect(actions.get_by_role('button')).to_have_count(3)
        for action in ('上移', '下移', '删除'):
            expect(actions.get_by_role('button', name=f'{action}{label}', exact=True)).to_be_visible()
        assert handle.bounding_box()['x'] < actions.bounding_box()['x']

    def verify_field_preview(row, control):
        preview = row.locator('[data-field-preview]')
        toolbar = row.locator(':scope > [data-node-header]')
        expect(preview).to_have_attribute('inert', '')
        expect(control).to_be_visible()
        assert not control.evaluate("(node) => node.matches(':disabled')")
        label_box = preview.locator('label').bounding_box()
        control_box = control.bounding_box()
        preview_box = preview.bounding_box()
        toolbar_box = toolbar.bounding_box()
        assert label_box['y'] + label_box['height'] <= control_box['y'] + 1
        assert toolbar_box['y'] + toolbar_box['height'] <= label_box['y'] + 1
        assert abs(control_box['width'] - preview_box['width']) <= 1
        assert abs(control_box['x'] - preview_box['x']) <= 1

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
    for row, control in [(0, '.ant-input'), (1, '.ant-select'), (2, '.ant-picker'), (4, '.ant-input-number')]:
        field_row = rows.nth(row)
        verify_field_preview(field_row, field_row.locator(control))
    verify_node_header(rows.first, '申请人')
    expect(rows.first.locator('label')).to_have_text('申请人')
    expect(rows.first.locator('label')).to_have_class(re.compile('ant-form-item-required'))
    point_at(rows.nth(1).locator('.ant-select').bounding_box())
    page.mouse.down()
    page.mouse.up()
    expect(rows.nth(1)).to_have_attribute('data-active', 'true')
    expect(page.get_by_label('字段名称')).to_have_value('请假类型')
    expect(page.locator('.ant-select-dropdown:visible')).to_have_count(0)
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
        expect(marker).to_have_text('松开添加「日期」')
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
        expect(marker).to_have_attribute('data-insertion', '39', timeout=12000)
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
    if live:
        logout()
        login()
    else:
        button('保存草稿').click()
        expect(page.get_by_text('草稿已保存',exact=True)).to_be_visible()
    def verify_layout():
        nav('应用中心').click()
        button('新建应用').click()
        page.get_by_label('应用名称',exact=True).fill('设备借用申请')
        select('起始模板','空白应用',page.get_by_role('dialog'))
        button('创建并设计').click()
        heading('表单设计')
        root = canvas.locator('[data-layout-zone="root"]')
        columns = canvas.locator('[data-zone-kind="col"]')
        card = canvas.locator('[data-zone-kind="card"]')
        tab_zone = canvas.locator('[data-zone-kind="tab"]:visible')

        def drop_into(label, scope):
            grab(label)
            point_at(scope.bounding_box())
            expect(marker).to_have_attribute('data-drop-parent', scope.get_attribute('data-layout-zone'))
            page.mouse.up()

        drop_into('行布局', root)
        expect(columns).to_have_count(2)
        button('加一列', canvas).click()
        expect(columns).to_have_count(3)
        button('删除列', canvas.locator('[data-node-kind="col"]').last).click()
        expect(columns).to_have_count(2)
        drop_into('单行文本', columns.nth(0))
        page.get_by_label('字段名称').fill('借用人')
        drop_into('卡片布局', columns.nth(1))
        page.get_by_label('布局名称').fill('归还安排')
        drop_into('日期', card)
        page.get_by_label('字段名称').fill('预计归还日期')
        nested_date = card.locator('[data-canvas-field]')
        for width in (1440, 1150, 640):
            page.set_viewport_size({'width': width, 'height': 1080})
            verify_field_preview(nested_date, nested_date.locator('.ant-picker'))
        page.set_viewport_size({'width': 1440, 'height': 1080})
        button('添加标签页布局').click()
        expect(page.get_by_role('tab',name='标签页 1',exact=True)).to_be_visible()
        page.get_by_role('tab',name='标签页 2',exact=True).click()
        page.get_by_label('布局名称').fill('借用数量')
        for kind, label in [('row', '行布局'), ('card', '归还安排'), ('tabs', '标签页布局')]:
            verify_node_header(canvas.locator(f'[data-node-kind="{kind}"]'), label)
        expect(canvas.locator('[data-node-kind="col"] > [data-node-header] [data-move-node]')).to_have_count(0)
        drop_into('数字', tab_zone)
        page.get_by_label('字段名称').fill('设备数量')
        page.get_by_role('switch',name='填写必填').click()

        # Click (including keyboard activation) selects a layout; dragging does not act as a click.
        card_handle = page.get_by_role('button',name='拖动归还安排',exact=True)
        card_handle.click()
        expect(card_handle).to_have_attribute('aria-current', 'true')
        expect(page.get_by_label('布局名称')).to_have_value('归还安排')
        tabs_handle = page.get_by_role('button',name='拖动标签页布局',exact=True)
        tabs_handle.press('Enter')
        expect(tabs_handle).to_have_attribute('aria-current', 'true')
        point_at(card_handle.bounding_box())
        page.mouse.down()
        point_at(columns.nth(0).bounding_box(), y=.8)
        expect(marker).to_have_attribute('data-drop-parent', columns.nth(0).get_attribute('data-layout-zone'))
        page.keyboard.press('Escape')
        page.mouse.up()
        expect(columns.nth(1).locator('[data-node-kind="card"]')).to_have_count(1)
        expect(tabs_handle).to_have_attribute('aria-current', 'true')

        # Move an existing field across containers rather than duplicating its value definition.
        mover = page.get_by_role('button',name='拖动借用人',exact=True)
        point_at(mover.bounding_box())
        page.mouse.down()
        point_at(tab_zone.bounding_box(), y=.15)
        expect(marker).to_have_attribute('data-drop-parent', tab_zone.get_attribute('data-layout-zone'))
        snap('layout-drag')
        page.mouse.up()
        expect(columns.nth(0).get_by_text('借用人',exact=True)).to_have_count(0)
        expect(tab_zone.get_by_text('借用人',exact=True)).to_be_visible()
        expect(rows).to_have_count(3)
        # A different tab can receive a drag even though its pane is not visible.
        tab_one = canvas.locator('[data-layout-tab-target]').filter(has_text='标签页 1')
        point_at(page.get_by_role('button',name='拖动借用人',exact=True).bounding_box())
        page.mouse.down()
        point_at(tab_one.bounding_box())
        expect(marker).to_have_attribute('data-drop-mode', 'tab')
        page.mouse.up()
        expect(canvas.get_by_role('tab',name='标签页 1',exact=True)).to_have_attribute('aria-selected','true')
        expect(tab_zone.get_by_text('借用人',exact=True)).to_be_visible()
        expect(canvas.locator('[data-canvas-field]:visible')).to_have_count(2)
        canvas.get_by_role('tab',name='借用数量',exact=True).click()
        expect(tab_zone.get_by_text(re.compile('^设备数量'))).to_be_visible()
        snap('layout-designer')

        button('保存草稿').click()
        expect(page.get_by_text('草稿已保存',exact=True)).to_be_visible()
        page.reload()
        heading('表单设计')
        expect(card.get_by_text('预计归还日期',exact=True)).to_be_visible()
        expect(canvas.get_by_role('tab',name='借用数量',exact=True)).to_be_visible()
        canvas.get_by_role('tab',name='借用数量',exact=True).click()
        expect(tab_zone.get_by_text(re.compile('^设备数量'))).to_be_visible()
        button('预览').click()
        preview = page.get_by_role('dialog')
        preview.get_by_role('tab',name='借用数量',exact=True).click()
        expect(preview.get_by_label('设备数量',exact=True)).to_be_visible()
        expect(preview.get_by_label('预计归还日期',exact=True)).to_be_visible()
        snap('layout-preview')
        page.keyboard.press('Escape')
        publish()
        page.get_by_role('link',name='打开线上表单',exact=True).click()
        heading('设备借用申请')
        button('新增记录').click()
        drawer = page.get_by_role('dialog',name=re.compile('新增记录'))
        expect(drawer.get_by_role('tab',name='标签页 1',exact=True)).to_have_attribute('aria-selected','true')
        button('保存记录',drawer).click()
        expect(drawer.get_by_role('tab',name='借用数量',exact=True)).to_have_attribute('aria-selected','true')
        expect(drawer.get_by_text('请填写设备数量',exact=True)).to_be_visible()
        drawer.get_by_label('设备数量',exact=True).fill('2')
        drawer.get_by_role('tab',name='标签页 1',exact=True).click()
        drawer.get_by_label('借用人',exact=True).fill('林夏')
        button('保存记录',drawer).click()
        expect(page.get_by_role('row').filter(has_text='林夏')).to_be_visible()
        print('PASS: nested layouts, cross-container move, draft reload, preview, publish, required hidden tab, record save')
    verify_layout()
    assert not errors, errors
    print('PASS: create, design, draft, preview, publish, three-level menu, records, version history, menu move, role authorization:', 'API' if live else 'Pages Mock')
    browser.close()
