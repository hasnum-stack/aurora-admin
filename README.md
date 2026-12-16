# AURORA Admin

React 19 / Ant Design 6 / Rsbuild 2 前端 + Go 1.27 / Gin / pgx / PostgreSQL 17 后端。版本统一由根目录 `mise.toml` 管理（Node 24、pnpm 12、Go 1.27）。

- **[公开预览](https://hasnum-stack.github.io/aurora-admin/)**：GitHub Pages 只部署 `web/dist`，使用浏览器 Mock，不连接数据库。
- **完整开发预览**：本机 Dev Container 或个人 Codespace，Nginx 在同一地址提供前端和 `/api/`，项目数据写入 PostgreSQL。仅存放演示数据。

## 目录

```text
web/                      React + Rsbuild 前端、配置与测试
  src/galaxy/             业务页面和各自的 service.ts（含 org/ 组织权限）
  src/components/Chart/   原生 ECharts 通用组件与 Hook
server/
  cmd/aurora/             入口、连接配置和服务关闭
  internal/api/           Gin 路由、密码登录、权限守卫与会话
  internal/store/         pgx 数据访问、版本化 SQL、数据范围与初始数据
  README.md               后端入门：表关系与一次请求的完整链路
.devcontainer/            Go、Nginx 和本地 PostgreSQL 开发环境
.github/workflows/         公开 Pages 构建与独立 Go 检查
mise.toml
```

## 启动

**只跑前端**：安装并激活 [mise](https://mise.jdx.dev/getting-started.html)，在仓库根目录执行：

```sh
mise install
cd web
pnpm install --frozen-lockfile
pnpm dev
```

访问 `http://localhost:4173`。选择「管理员」或「只读访客」体验，账号和数据均为演示。更多见 [前端说明](web/README.md)。

**跑完整项目**：用 VS Code **Reopen in Container**，或从自己的 GitHub 仓库创建 Codespace。Dev Container 会安装依赖、构建前后端、启动 API 并初始化独立数据库。打开 **Ports → 8080** 的 **Private** 地址（建议在新浏览器标签页打开）。本机 Docker Compose 下同一地址为 `http://localhost:8080`。手工启动、重建与备份见 [开发容器说明](.devcontainer/README.md)。

## 组织和权限

私有连库预览使用账号密码登录。首次初始化可用 `admin / Aurora-Admin-2026!`；只读体验用 `viewer / Aurora-Viewer-2026!`。这是公开文档里的**示例密码**，请保持端口私有，正式使用前更换。公开 Pages 保持免密码演示，组织页只展示样例。

「组织权限」下可以新增、调整部门树，创建角色并按动作配置数据范围，新增用户并分配多个角色。迁移从已有库补齐稳定 ID，不会清除原来的项目记录。数据范围支持全部、本部门及下属、仅本部门、仅本人、指定部门。多角色只合并同一动作的授权；编辑项目同时检查旧记录和新归属。

[从登录读到 SQL：后端学习笔记](server/README.md)

## 操作审计

「操作审计」与原来的近期动态独立，按操作人、模块、动作、结果和时间筛选历史记录，支持分页和变更前后对比。只有获得 `audit.read` 权限的账号才可读全企业审计记录；默认仅内置管理员拥有。

正式连库预览由后端记录关键业务写入，成功操作与业务变更在同一事务提交；只记录明确允许的业务字段，不保存请求体、密码或会话凭据。失败记录为尽力记录，同类失败按操作人、模块和动作每分钟去重。升级后产生的新操作才会留下审计记录，不回填旧动态。公开 Pages 使用模拟记录，不包含私有环境数据。

## 低代码表单应用

通过「应用中心」创建应用，在表单设计器中添加字段、调整顺序和配置属性，预览并发布。第一版支持文本、数字、单选下拉和日期；所有动态应用共用渲染器，不生成或重新编译业务源码。发布后的表单可直接用于新增、编辑、详情和数据列表。

- **应用**：拥有稳定的 ID、名称、图标、描述、表单草稿以及独立发布版本。旧记录仍关联其填写时的版本，避免修改表单配置时破坏历史数据。
- **菜单**：分组节点可包含子分组或应用节点；应用为叶子节点，可在一级至三级之间移动。菜单位置与业务数据、应用授权独立。
- **权限**：管理员设计、发布和配置应用及菜单。授权角色获得指定应用的读取权限，或读取、新增、编辑权限。第一版的应用级授权覆盖该应用全部记录，不提供记录级数据范围；接口在服务端核验授权。
- **边界**：当前为 PC 端轻量表单框架，不含审批流、复杂字段联动或自定义脚本。原生业务页面仍按现有方式访问。

表单定义以 `{ fields, layout }` 树形配置保存为 PostgreSQL JSONB，实际填写值独立保存。第一版布局树仅包含根节点及字段引用，字段 ID 与布局位置无关，采用按钮上下移动而不是拖拽。后续可扩展 Row、Col、Card、Tabs 等节点类型，而无需迁移已经填写的记录；`form_records` 通过应用 ID 和版本关联表单定义。列表请求采用按应用过滤和服务端分页，常规读取使用应用 ID 与稳定记录顺序的联合索引。未来需要分区或独立物理表时，应在后端 Store 层迁移数据并保持应用 ID、记录引用及接口一致；仍需按实际数据量验证执行计划和迁移完整性。

开发容器更新说明：这一版提高了动态应用接口专用的 JSON 请求大小限制。已有 Codespace 下次升级时，除重建前后端外，需要重新加载 Nginx 配置（重启开发容器或使用容器编排的 Nginx reload）。

## 数据和权限

- `GET /api/health`：就绪检查；`POST /api/login` 和 `POST /api/logout`：账号密码登录或退出。
- `GET /api/projects` 支持 `q`、`status`、`departmentId`（保留 `team` 文字筛选）；`GET/PUT/DELETE /api/projects/:id` 查改删；`POST /api/projects` 新建。页面在完整匹配集上计算部门图表，本地分页。
- `GET /api/team`、`GET /api/trend?days=7`（也支持 30 天）和 `GET /api/activity` 读取库中成员、按时间段聚合的项目与最近变更。趋势以 UTC 为准，基于当前项目记录，不是审计报表。
- PostgreSQL 只走共享 Unix socket，不监听网络，也不转发 5432。真实 API 只监听共享网络命名空间的回环地址；从 8080 私有预览访问。现有 Pages 不会部署 Go。
- 私有后端校验 bcrypt 密码并检查服务端权限，但仍是演示系统。Go 默认拒绝启动，开发脚本显式启用演示模式。不要公开 8080、上传真实数据、把备份或本地配置提交到 Git。API 重启后请重新登录。

## 校验

```sh
(cd web && pnpm lint && pnpm typecheck && pnpm test && pnpm build)
(cd server && go vet ./... && go test ./...)
```

Go 集成测试需要通过 `AURORA_TEST_DSN` 指定一次性 PostgreSQL 测试库，CI 自动提供。CI 的 Pages 任务不运行数据库，`PUBLIC_API_BASE` 置空；连库的构建用 `PUBLIC_API_BASE=/api pnpm build`。
