# AURORA Admin

基于 React 19、TypeScript、Ant Design 6 和 Rsbuild 的单页后台模板，使用 React Router 7、ahooks、Zustand、ECharts 6 和 Biome。面向现代浏览器。

[在线预览](https://hasnum-stack.github.io/aurora-admin/) · [项目列表](https://hasnum-stack.github.io/aurora-admin/#/list) · [多级路由示例](https://hasnum-stack.github.io/aurora-admin/#/demo/reports/delivery)

## 启动

安装并[激活 mise](https://mise.jdx.dev/getting-started.html)，在仓库根目录执行后进入前端目录：

```sh
mise install
cd web
pnpm install --frozen-lockfile
pnpm dev
```

默认地址为 http://localhost:4173。首次打开时，选择「管理员」或「只读访客」并点击「进入演示」。不需要真实账号或密码。登录后自动返回最初访问的页面。私有 API 模式改用账号密码，菜单、动作和数据范围由后端真实校验；Pages 的组织管理仅展示只读示例。

- 仓库根目录的 `mise.toml` 统一控制 Node.js 24、pnpm 12 和 Go 1.27；前端依赖由 `web/pnpm-lock.yaml` 锁定。
- `pnpm lint` / `pnpm format`：检查代码或应用 Biome 格式化与安全修复。
- `pnpm test` / `pnpm typecheck`：请求库单元测试和 TypeScript 类型检查。
- `pnpm build` / `pnpm preview`：构建并预览生产包。
- `pnpm offline`：生成可直接打开的 `dist-offline/index.html`。离线构建单独内联脚本和样式，不影响常规构建的路由懒加载。旧的 `python3 scripts/export-preview.py` 命令也可生成 `web/aurora-preview.html`。

## 功能与目录

```text
build-config/             Rsbuild 与离线构建配置
src/
  main.tsx                React 入口
  App.tsx                 应用根组件与 RouterProvider
  galaxy/                 路由页面层，每个页面以 index.tsx 为入口
    AGENTS.md             页面目录规范
    workbench/            工作台
    personal-center/      个人中心（头像菜单入口）
    dashboard/            运营概览
    list/                 项目管理
    app-center/           应用中心
      designer/           表单设计页面
      records/            表单记录列表页面
    org/                  部门、角色、用户页面
    nested-demo/reports/  交付进度、团队分布页面
    audit/                操作审计
    login/                登录
    team/                 团队成员
    activity/             动态记录
    settings/             系统设置
  components/             跨页面公共组件
    FormDesigner/         表单设计器、画布、拖拽
    FormRenderer/         表单渲染及字段注册
    Chart/                ECharts 通用组件
  form-apps/              表单应用接口、目录状态、类型、常量、工具
  projects/               项目共享组件、数据获取、接口及类型
  organization/           组织共享接口、类型及工具
  audit/                  审计类型、常量与差异计算
  appearance/             外观配置与同步
  assets/                 静态资源
  router/                 路由配置、鉴权组件、导航工具
  layouts/                管理端布局及布局工具
  services/               统一客户端、会话接口
  store/                  工作空间 Zustand 状态
  utils/                  统一 Fetch 请求库等通用工具
  mocks/                  Request → Response 模拟接口
  styles/                 基础样式、antd 主题
tests/                    单元测试
scripts/                  浏览器冒烟测试、离线导出
```

新建页面时遵循 [galaxy/AGENTS.md](src/galaxy/AGENTS.md)，按需建立 `components/`、`hooks/`、`services/`、`store/`、`constants/`、`types/`、`utils/`；公共业务代码放在 galaxy 外，不让其他模块依赖页面内部代码。在 `src/router/navigation.tsx` 注册左侧导航的懒加载页面，菜单与面包屑使用同一份路由信息；个人中心等无侧栏入口的页面直接在受保护路由中注册。优先通过组件 props、语义化样式和主题 Token 控制 antd 表现。

## 图表

```tsx
import { Chart } from '@/components/Chart';

<Chart
  ariaLabel="项目数量"
  height={160}
  option={{
    xAxis: { type: 'category', data: ['研发', '设计'] },
    yAxis: { type: 'value' },
    series: { type: 'bar', data: [5, 3] },
  }}
/>;
```

可从同一入口导入 `useECharts`、`EChartsOption` 与事件类型。提供完整、不可原地修改的 option；组件会比较配置内容，业务不必用 `useMemo`。配置中的 formatter 等函数按引用比较；如果每次重新创建它，视为配置变化。事件回调使用最新版本，业务不必用 `useCallback`。容器必须有尺寸，宽高变化自动调整，隐藏为零尺寸时等待恢复。使用 Hook 时直接把回调传给元素（`ref={containerRef}`）；可以等数据就绪后才渲染容器，移除或替换容器时会释放旧实例。按需注册集中在 `src/components/Chart/utils/echarts.ts`，当前加载柱状图和 SVG renderer。

项目列表先按关键词和状态获取完整匹配集，再聚合部门图表及本地筛部门；表格分页不会改变统计。点击柱条可选中或取消部门，也可用下拉筛选。若接入服务端分页，应由后端另外返回同口径的全量部门统计。

## 接口与数据边界

业务页面通过所在模块的 `services/` 调用统一客户端。请求库支持查询参数、请求头、JSON、HTTP 错误、主动取消和超时（默认 15 秒）。

```ts
import { request } from '@/services/client';
import type { Project } from './types';

export function searchProjects(q: string, signal?: AbortSignal) {
  return request<Project[]>('projects', { query: { q }, signal });
}
```

Mock 模式不发送业务网络请求。项目数据保存在当前浏览器的 localStorage，管理员可从「系统设置」重置；登录身份和偏好保存在 sessionStorage。指标与报表根据示例项目计算，历史任务趋势和动态为演示数据。

要运行仓库内的 Go API，按[根目录文档](../README.md)启动数据库及 Go 服务。热更新可运行 `PUBLIC_API_BASE=/api pnpm dev`；Rsbuild 把 `/api` 代理至本地 Go 服务。由 Nginx 提供的连库预览使用 `PUBLIC_API_BASE=/api pnpm build`。`PUBLIC_` 变量不能放密钥，公开 Pages 保持 Mock。

## 验证与部署

可选的浏览器回归检查：

```sh
pnpm build
python3 -m pip install playwright
python3 -m playwright install chromium
python3 scripts/smoke.py
```

需要测试组织管理时，打开私有服务后使用 `AURORA_ORG_URL=http://127.0.0.1:8080/ python3 scripts/smoke-org.py`，仅对一次性示例库执行。

脚本默认模拟 GitHub Pages 子路径；可用 `AURORA_URL=http://127.0.0.1:8080/ python3 scripts/smoke.py` 对私有 Nginx + Go + PostgreSQL 运行同一套回归（会创建再删除测试项目），不要对真实数据环境运行。截图写入 `artifacts/`。

图表实例生命周期可单独回归：

```sh
pnpm exec rsbuild build --mode development --config build-config/chart-test.config.ts
python3 scripts/smoke-chart.py
```

这里使用 development 模式，验证 StrictMode 下正常初始化和释放，以及容器延迟挂载、替换与移除。

GitHub Pages 的发布源选择 GitHub Actions。推送到 `main` 会执行依赖安装、Biome 检查、单测、类型检查、生产构建和发布。路由使用 Hash 模式，静态资源采用相对路径，不需要服务器重写规则。

## 动态表单应用

在「应用中心」新建应用，可以从空白起步或从请假模板开始。设计器支持文本、数字、日期、下拉选择，点击组件添加字段，用按钮调整顺序；预览不会写入数据。保存草稿不影响实际填写，发布后才会切换当前版本。字段定义和布局树独立，画布通过字段 ID 引用定义；调整顺序不会改写字段 ID 或已保存的值。数据列表按当前字段结构生成并由服务端分页；历史记录的详情与编辑仍使用填写时的版本。

在应用卡片可给角色授予查看或填写权限。填写权限包含查看和编辑；第一版覆盖该应用的全部记录，没有授权时也不能通过直接链接或接口读取。在「菜单管理」把已发布的应用挂到一级、二级或三级入口。移动和移除菜单不改变应用地址、权限与数据。

公开 Pages 为本地演示，应用、授权和表单记录仅保存在当前浏览器。真实授权、数据和审计以连库 API 为准，请勿把真实业务信息填入演示。
