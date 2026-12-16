# AURORA Admin

React 19 / Ant Design 6 / Rsbuild 2 前端 + Go 1.27 / Gin / pgx / PostgreSQL 17 后端。版本统一由根目录 `mise.toml` 管理（Node 24、pnpm 12、Go 1.27）。

- **[公开预览](https://hasnum-stack.github.io/aurora-admin/)**：GitHub Pages 只部署 `web/dist`，使用浏览器 Mock，不连接数据库。
- **完整开发预览**：本机 Dev Container 或个人 Codespace，Nginx 在同一地址提供前端和 `/api/`，项目数据写入 PostgreSQL。仅存放演示数据。

## 目录

```text
web/                      React + Rsbuild 前端、配置与测试
  src/galaxy/             业务页面和各自的 service.ts
  src/components/Chart/   原生 ECharts 通用组件与 Hook
server/
  cmd/aurora/             入口、连接配置和服务关闭
  internal/api/           Gin 路由、校验与演示会话
  internal/store/         pgx 数据访问、版本化 SQL 与初始数据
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

## 数据和权限

- `GET /api/health`：就绪检查；`POST /api/login` 和 `POST /api/logout`：切换演示身份。
- `GET /api/projects` 支持 `q`、`status`、`team`；`GET/PUT/DELETE /api/projects/:id` 查改删；`POST /api/projects` 新建。页面在完整匹配集上计算部门图表，本地分页。
- `GET /api/team`、`GET /api/trend?days=7`（也支持 30 天）和 `GET /api/activity` 读取库中成员、按时间段聚合的项目与最近变更。趋势以 UTC 为准，基于当前项目记录，不是审计报表。
- PostgreSQL 只走共享 Unix socket，不监听网络，也不转发 5432。真实 API 只监听共享网络命名空间的回环地址；从 8080 私有预览访问。现有 Pages 不会部署 Go。
- 管理员/只读访客是**演示角色**，任何能访问该开发环境的人都能切换角色。API 有会话检查，不是生产认证；Go 默认拒绝启动，开发脚本显式启用演示模式。不要公开 8080、上传真实数据、把备份或本地配置提交到 Git。API 重启后请重新登录。

## 校验

```sh
(cd web && pnpm lint && pnpm typecheck && pnpm test && pnpm build)
(cd server && go vet ./... && go test ./...)
```

Go 集成测试需要通过 `AURORA_TEST_DSN` 指定一次性 PostgreSQL 测试库，CI 自动提供。CI 的 Pages 任务不运行数据库，`PUBLIC_API_BASE` 置空；连库的构建用 `PUBLIC_API_BASE=/api pnpm build`。
