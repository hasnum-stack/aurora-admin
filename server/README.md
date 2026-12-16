# 后端学习笔记：从登录到数据范围

这份模板是**私有开发演示**，不是生产认证系统。公开 GitHub Pages 使用 Mock，真实账号和项目都应隔离在私有环境中。

## 先看一遍数据怎么连

```text
departments (部门) ── parent_id ──→ departments 的上级
users (用户) ── department_id ──→ departments
users ── user_roles ── roles ── role_permissions ── permissions
                               └─ role_permission_departments ── departments
projects ── owner_id ──→ users
projects ── department_id ──→ departments
```

- 一个用户可以有多个角色。角色授权里，不仅有权限码，还有这个**特定动作**的数据范围。
- 举例：张三在前端部。甲角色允许读取本部门及下属，乙角色允许读取指定的数据部，则读取范围是两者并集。乙角色若只允许**导出**数据部，不能因此读取数据部；读取和导出是两张不同的授权表单。
- 数据库里保留迁移前的项目原值。V2 为项目补上负责人和部门的稳定 ID；旧文字列只作历史保留。部门或成员改名以后，页面读关联的新名字。既有成员没有默认密码，管理员可以按需给他们设置密码。
- “本人记录”比较的是项目负责人 ID，不是姓名；“本部门”比较的是**项目所属部门**，可以不同于负责人的部门。

## 一次请求经过什么

1. [会话](internal/api/session.go)：客户端发账号密码，后端用 bcrypt 对比哈希，只在通过后发签名 Cookie。Cookie 保存用户 ID、版本和过期时间，不保存角色、密码或权限。
2. [路由与中间件](internal/api/api.go)：每次检查 Cookie，然后从数据库读取账号是否启用、现在拥有哪些权限。密码变更或账号启停会使旧会话失效。后端重启后演示会话也要重登。同一浏览器多个标签共享 Cookie，前端先校验会话再渲染页面；浏览器请求里的 `X-Aurora-Actor` 只是声明“当前界面是谁”，服务端发现与已签名身份不一致会拒绝，旧标签页回到登录，不跟随另一个标签的授权。
3. [菜单](../web/src/router/navigation.tsx)：`menu.projects` 决定是否显示或进入项目页面，不等于可以读数据。
4. [动作](internal/api/api.go)：`projects.read`、`projects.create`、`projects.update`、`projects.delete`、`projects.export` 分开守卫。手写 HTTP 请求绕过界面，也同样接受校验。
5. [SQL 数据范围](internal/store/sql/002_org.sql)：`aurora_project_allowed(actor, operation, owner, department)` 在查询里判断每一条记录是否命中**该动作**的任一范围。查列表、查详情、报表趋势、导出、删改分别执行服务器校验。项目选项接口单独提供全组织部门与成员显示名、状态，是选择负责人用的目录数据，不包含成员邮箱、密码或项目；项目读写仍受动作和范围限制。编辑同时校验原记录和新归属；部门层级的递归只是查下属部门。
6. [数据库访问](internal/store/projects.go)：pgx 的 `$1`、`$2` 等是参数位，不把用户输入拼到 SQL 里。改项目和记录动态放在同一个事务，任一步失败都不留下半成品。

动作、菜单、范围各有职责：**菜单决定去哪，动作决定能做什么，SQL 决定能操作哪些行。** 某个按钮是否显示，不是安全边界。

## 动手试

先启动仓库的私有开发环境，在容器终端运行：

```sh
curl -fsS -c aurora-cookies.local http://localhost:8080/api/login \
  -H 'Content-Type: application/json' \
  -d '{"username":"viewer","password":"Aurora-Viewer-2026!"}'
curl -fsS -b aurora-cookies.local http://localhost:8080/api/session
curl -fsS -b aurora-cookies.local 'http://localhost:8080/api/projects'
```

新建角色时先勾菜单权限，再勾相应的读取动作。之后新建一个用户、指定部门、设初始密码并分配角色，用新账号登录。把读取范围从“本人”改为“本部门及下属”，对比两个请求看到的数据。不想测试写权限时不必授予新增、编辑、删除或导出。

私有演示的初始账号：`admin / Aurora-Admin-2026!` 和 `viewer / Aurora-Viewer-2026!`。这些不是生产凭据。创建真实开发用户后建议改掉默认密码，不开放预览端口，不放公司或个人业务数据。内置系统角色不可删改；新建可自定义角色可授予读取/业务权限，角色与账号的授权管理只允许系统管理员，且最后一个可登录管理员不能被停用或移除。组织修改会在事务锁内再次核验管理员身份，并串行检查部门循环和最后管理员。

## 再看一个例子：保存个人主题

`GET /api/appearance` 读取当前账号的主题。`PUT /api/appearance` 用完整的新设置替换旧设置，成功后把数据库实际保存的对象返回给界面。请求体示例：

```json
{
  "themeBackgroundId": "ocean",
  "backgroundOpacity": 0.12,
  "theme": { "colorPrimary": "#0D9488" }
}
```

- [路由与校验](internal/api/appearance.go)：先用签名 Cookie 确认是哪个账号，再检查 JSON 的每个字段。透明度可设为 `0`（不显示背景），最大 `0.30`；背景与主色必须匹配五种预设之一。`theme` 留作未来的扁平 Token 对象，目前只接受 `colorPrimary`。
- [写入](internal/store/appearance.go)：后端用会话里的账号查找用户，前端不能指定目标用户。写入 SQL 同时检查账号启用和会话版本，所以即使校验会话后、写入前账号被停用或改了密码，旧请求也不能继续写。
- [迁移](internal/store/sql/003_appearance.sql)：只给 `users` 表加一个 JSONB 列。JSONB 是 PostgreSQL 存放 JSON 的字段类型。老账号和新账号都有相同默认主题，不重建已有用户或项目。改主题只更新自己的那一行。
- 公开 Pages 的主题设定属于本地演示，不调用私有 API。

## 操作审计：一次修改怎么留下记录

普通动态用来展示项目进展。审计单独记录项目、部门、角色、用户的变更，回答“谁在什么时间对什么做了什么”。打开页面、读取数据、换主题都不记审计。

1. [认证与业务路由](internal/api/api.go) 先确认用户与权限。成功的业务写入和它的 [审计记录](internal/store/audit.go) 用同一数据库事务：要么两条都保存，要么都撤销。已有项目动态独立保留。
2. [组织快照](internal/store/audit_org.go) 只抄录明确允许的字段。比如角色更新记录变更前后的完整授权；用户名（登录账号）、密码、密码哈希、Cookie、Token、邮箱和原始请求都不保存。操作人显示名与被操作对象名是当时的快照，之后改名不会改历史记录。
3. 已识别身份的受控失败操作只写固定原因，不包含请求内容、关联记录或数据库错误。失败记录单独尽力写入，同一个人、同一模块、同一动作 60 秒内至多记一次；它不是每次尝试的精确计数器。
4. [迁移](internal/store/sql/004_audit.sql) 增量新增记录表，不改旧数据，也不把旧动态当成审计数据。应用没有编辑、删除审计的接口；这不等于数据库管理员也不能改记录，生产合规审计需要单独设计存储与权限。

`GET /api/audit-logs` 使用独立的 `audit.read` 权限。**拥有它就能看到全企业操作记录，并不受项目数据范围限制**；默认仅内置管理员获得，应谨慎授予。列表接受关键词、模块、动作、结果、时间范围和分页；`from` 包含、`to` 不包含，时间参数为含时区的 RFC 3339 值。今日统计单独按 `todayStart` 到现在计算（不传则按 UTC 今日），不受列表筛选影响。权限变更统计只含成功的角色授权实际变化和用户角色分配实际变化。公开 Pages 仍是本地 Mock，不读私有数据库。

## 验证与维护

```sh
go vet ./...
go test ./...
```

设置 `AURORA_TEST_DSN` 指向一次性测试库可打开真实数据库用例（CI 自动配置）。测试独立 schema，先模拟 V1 项目 `test2`，升级后验证保留，再验证菜单不等于动作、五种范围、并集、停用、最后管理员保护和直接 HTTP 写入限制。

迁移启动会在同一事务下加版本，正常升级不重建数据库。修改长期使用的私有环境前可先用开发容器文档中的 `pg_dump` 备份。正式上线仍需接入真实身份管理、细分授权管理、限流和审计等能力。
