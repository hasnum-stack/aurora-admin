# AURORA 云端开发环境

这是个人开发环境，不是常驻服务器。Nginx 提供前端静态预览，PostgreSQL 是独立的空库。前端仍使用 Mock 数据，尚未接入 Go API。

## 创建和恢复

1. 在 GitHub 仓库的 **Code → Codespaces → … → New with options** 选择包含本配置的分支和 **2 核**机器，确认由个人免费额度承担后再创建。
2. 首次创建会启动 Nginx 和 PostgreSQL，通过 mise 安装 Node 24、pnpm 12 和 Go 1.27，再安装依赖并构建。打开 **Ports → 8080** 的预览地址，保持 **Private**。配置失败时可在终端运行 `bash .devcontainer/setup.sh` 重试。
3. 用完在 [Codespaces 列表](https://github.com/codespaces) 点 **… → Stop codespace**。下次点击原环境名称即可恢复，服务随环境启动，不必再创建一个。

## 日常操作

在仓库根目录直接执行：

```bash
pnpm build          # 重新生成 dist，刷新 8080 预览
curl -I http://localhost:8080/
go version
psql -c 'SELECT current_database(), current_user;'
```

要热更新可运行 `pnpm dev`，在 Ports 手动转发 `4173`，保持私有。Go 只在开发容器中配置，不影响前端项目的 mise 设置。

PostgreSQL 17 不监听 TCP，不转发 5432。终端已设置 `PGHOST=/var/run/postgresql`、`PGUSER=aurora` 和 `PGDATABASE=aurora`。直接运行 `psql` 即可进入数据库，输入 `\q` 退出。开发容器通过共享的 Unix 套接字免密访问，只放测试数据。

## 免费额度和数据

- [GitHub Free 个人账户](https://docs.github.com/en/billing/concepts/product-billing/github-codespaces)每月含 120 核时，2 核约可运行 60 小时，另含 15 GB·月存储。停机后仍占存储。先检查剩余额度和付费限制；如提示付费，不要继续。
- [默认闲置 30 分钟停机，停机后连续 30 天不活跃会自动删除](https://docs.github.com/en/codespaces/about-codespaces/understanding-the-codespace-lifecycle)，以账户设置为准。关闭网页不等于立即停机。
- 数据保存在 `pg-data` 命名卷中，正常停止、恢复同一环境可保留。重建或删除前，先运行 `pg_dump -Fc aurora -f aurora.dump.local`，将备份下载到本机，不要提交到仓库。删除 Codespace 后不能依赖该卷恢复。
