# AURORA 私有开发环境

用于开发和演示，不是生产服务。Nginx 提供 `web/dist` 并将同源 `/api/` 代理到 Go；PostgreSQL 19 只监听容器共享的 Unix socket。

## 启动与恢复

在仓库选择 **Code → Codespaces → New with options**，选择本分支和个人 **2 核**机器，确认在免费额度内再创建。也可在带 Docker 的 VS Code 中打开 Dev Container。首次自动构建、启动和初始化，打开 **Ports → 8080**，确认是 **Private**，在浏览器新标签页打开。首次初始化后用示例账号 `admin / Aurora-Admin-2026!` 登录；只读账号为 `viewer / Aurora-Viewer-2026!`。只在你自己的私有环境使用，建议更换默认密码。用完可在 Codespaces 列表中手动 **Stop**，下次打开同一个环境。

本机 Docker（不用 VS Code）：

```sh
docker compose -f .devcontainer/compose.yaml up -d --build
docker compose -f .devcontainer/compose.yaml exec -u vscode app bash .devcontainer/setup.sh
```

在容器内一键重跑整个设置：

```sh
bash .devcontainer/setup.sh
```

## 日常开发

```sh
# 容器终端，仓库根目录
(cd web && PUBLIC_API_BASE=/api pnpm build)
(cd server && go build -o ../.aurora.local/aurora-api ./cmd/aurora)
bash .devcontainer/start-api.sh --restart
curl -fsS http://localhost:8080/api/health
tail -n 50 .aurora.local/api.log

# 前端热更新，可手工私有转发 4173
cd web
PUBLIC_API_BASE=/api pnpm dev
```

普通重开会自动恢复 Go；Go 进程重启后浏览器需要重新登录。只查看数据库时，在容器内直接运行 `psql`。API 端口 8090 和数据库端口 5432 都不要公开转发；本机 8080 只发布到 `127.0.0.1`。

## 数据与备份

每个版本的初始化 SQL 只执行一次，以后重启不会补回已删除记录；组织权限迁移会保留现有项目。19 的数据位于 `pg19-data` 命名卷，旧版的 `pg-data` 不会被挂载或删除；不要执行 `docker compose down -v`，删除或重建 Codespace 前先备份并下载至本机：

```sh
pg_dump -Fc aurora -f aurora.dump.local
```

在**新的空数据库**（不是已初始化数据库）中用 `pg_restore --exit-on-error -d <空数据库名> aurora.dump.local` 恢复。备份、日志和数据库不能放进 Git。仅放演示数据；此环境不提供生产账号登录。

### 从 PostgreSQL 17 迁移开发数据

17 和 19 使用不同的卷。升级前，先暂停旧应用写入，在仍使用 17 的环境执行上面的 `pg_dump`，并把备份下载到本机。不要把旧卷挂到 19，也不要删除它。

在新版本环境先只启动数据库，再把备份恢复到尚未运行应用初始化的 `aurora` 数据库。以下命令应在新版本仓库根目录运行：

```sh
docker compose -f .devcontainer/compose.yaml up -d --wait db
docker compose -f .devcontainer/compose.yaml exec -T db pg_restore --exit-on-error --single-transaction -U aurora -d aurora < aurora.dump.local
```

恢复成功后再启动应用，让它按正常流程执行尚未应用的迁移。如果新数据库已经初始化，不要覆盖；使用新的空数据库恢复并验证。确认记录、登录和权限都正常之前，保留旧卷和备份。

Codespaces 停机后仍可能计入存储额度。创建前确认 [个人计划用量与预算](https://docs.github.com/en/billing/concepts/product-billing/github-codespaces)，不要为这个示例启用付费。
