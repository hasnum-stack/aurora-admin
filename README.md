# AURORA Admin
一个 React 18 + Rsbuild 2 + TypeScript + Ant Design 5 的企业后台模板。数据均为前端模拟，不连接真实业务系统。
## 从源码运行
先安装并配置 [mise](https://mise.jdx.dev/getting-started.html)。本仓库的 `mise.toml` 统一了 Node.js 与 pnpm 版本，本地开发和 GitHub Actions 共用，无须单独安装。
```sh
mise install
mise exec -- pnpm install --frozen-lockfile
mise exec -- pnpm dev
```
若已启用 `mise activate`，也可以直接运行 `pnpm`。默认访问 http://localhost:4173。
```sh
pnpm typecheck
pnpm build
pnpm preview
```
- 运营概览：统计卡片、项目趋势（切换 7/30 天）、状态分布、近期项目表。
- 项目管理：搜索、状态和部门筛选、分页、项目新增 / 编辑 / 删除、详情抽屉、CSV 导出。项目写入本地 localStorage，可在设置页重置。
- 团队成员、动态记录（模拟列表）、系统设置（会话级保存反馈）。
- Ant Design ConfigProvider 统一颜色、圆角、字体与组件配置；CSS 仅控制应用自身布局。支持桌面与窄屏预览。
- 技术栈不包含后端、登录或真实权限系统。统计卡片数量来自本地示例项目，增长百分比为模拟指标。

## 免安装预览
可直接访问 [在线预览](https://hasnum-stack.github.io/aurora-admin/)。如需离线体验，先执行下方生成预览命令，再打开 `aurora-preview.html`。所有数据均为演示数据，本地修改不会发送到网络。

## 生成和验证预览
```sh
pnpm build
python3 scripts/export-preview.py
# 可选：安装 Python playwright 与 Chromium 后执行浏览器冒烟测试
python3 -m pip install playwright
python3 -m playwright install chromium
python3 scripts/smoke.py
```
已验证：类型检查、Rsbuild 生产构建、浏览器渲染、项目搜索、新建项目、本地数据刷新保留；浏览器未出现页面运行错误。

## GitHub Pages
仓库 Settings → Pages → Build and deployment → Source 选择 GitHub Actions。推送到 main 或在 Actions 手动运行 Build and deploy Pages 即可部署。
启用后预览地址：https://hasnum-stack.github.io/aurora-admin/

首轮 Pages 发布：先启用 GitHub Actions 发布源，再提交变更触发构建，或在 Actions 页手动运行工作流。
