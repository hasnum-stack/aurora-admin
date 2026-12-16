from pathlib import Path
import os
from playwright.sync_api import sync_playwright
root = Path.cwd()
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv('CHROMIUM_EXECUTABLE') or None, headless=True)
    page = browser.new_page(viewport={'width':1440,'height':1000},device_scale_factor=1)
    errors = []
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.goto((root/os.getenv('AURORA_ENTRY','dist/index.html')).as_uri())
    page.get_by_role('heading',name='运营概览').wait_for(timeout=15000)
    page.screenshot(path=str(root/'dashboard.png'),full_page=True)
    page.get_by_text('项目管理',exact=True).first.click()
    page.get_by_role('heading', name='项目管理').wait_for()
    page.get_by_placeholder('搜索项目名称、编号...').fill('智能客服')
    assert page.get_by_text('智能客服工作台',exact=True).count()==1
    assert page.get_by_text('企业运营平台升级',exact=True).count()==0
    page.get_by_placeholder('搜索项目名称、编号...').clear()
    page.screenshot(path=str(root/'projects.png'),full_page=True)
    page.get_by_role('button',name='新建项目').first.click()
    page.get_by_placeholder('输入项目名称').fill('自动化测试项目')
    page.get_by_role('button',name='创建项目').click()
    page.get_by_text('自动化测试项目',exact=True).wait_for()
    page.reload()
    page.get_by_text('项目管理',exact=True).first.click()
    page.get_by_text('自动化测试项目',exact=True).wait_for()
    assert not errors, errors
    print('PASS: dashboard, project table, search, create, reload persistence; page errors=0')
    browser.close()
