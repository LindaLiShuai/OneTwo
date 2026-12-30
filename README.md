# OneTwo手记

按月 → 周 → 日三级结构记录孕期指标、每日菜单、产检事项与感受；下层存原始记录，上层自动汇总，并支持手写周总结 / 月总结向上引用。

## 功能

- **首页**：当前孕周（如「孕20周+1天」）、孕月、孕期阶段、预产期倒数、本周速览、产检提醒、本月概览
- **每日记录** `/day/[date]`
  - 身体指标：体重、收缩压/舒张压、空腹/餐后血糖、HCG/孕酮（早孕抽血）、胎动次数与时长、睡眠时长与质量、心情、恶心/疲劳/水肿分级；血压达到 140/90 时给出提示
  - 每日菜单：早餐/午餐/晚餐/加餐；内置约 100 种常见食材，自带孕期安全标记（安全/慎用/避免）与营养标签（叶酸、铁、钙、DHA、优质蛋白）；支持搜索、按分类点选、自定义食材、一键复制昨日菜单；点到慎用/避免食材时即时提示原因
  - 产检记录：项目、关键结果、医生叮嘱
  - 自由笔记
- **周视图** `/week/[week]`：自动聚合本周 7 天数据（体重及较上周变化、血压均值/最高/警戒次数、血糖、胎动、睡眠与心情、症状天数、菜单回顾、营养来源覆盖天数、慎用/避免食材提醒）、本周产检项目与状态标记、每日明细、周总结
- **月视图** `/month/[month]`：4 周 = 1 孕月（共 10 个孕月）；阶段汇总、体重与增重评估（按孕前 BMI 的推荐增重区间）、本月里程碑、下月预告、各周回顾（引用周总结）、月总结
- **趋势图** `/trends`：HCG、孕酮（按日期）、体重（含推荐增重区间参考线）、血压（140/90 警戒线）、血糖（空腹/餐后）、胎动
- **产检时间表** `/checkups`：15 项通用产检按孕早/中/晚期分组，可标记 未开始 / 已预约 / 已完成 / 已跳过；汇总实际产检记录
- **设置** `/settings`：孕期档案（昵称、末次月经日期、身高、孕前体重）、修改密码、JSON 数据导出、退出登录
- **多设备**：邮箱 + 密码账号体系；部署到服务器后，手机与电脑浏览器登录同一账号即可共享数据

## 技术栈

Next.js 16（App Router / Turbopack / `proxy.ts`）· React 19 · TypeScript · Tailwind CSS v4 · Drizzle ORM · PostgreSQL（生产）/ PGlite（开发内嵌，零依赖）· jose + bcryptjs · Recharts · Vitest

## 本地开发

前置：Node.js 24+、pnpm（`package.json` 已通过 `packageManager` 锁定 pnpm@12.30.1）

```bash
pnpm install
cp .env.example .env.local    # Windows 用 copy .env.example .env.local；修改 AUTH_SECRET
pnpm db:migrate               # 初始化本地 PGlite（.data/pglite）：建表 + 写入食材/产检种子数据
pnpm dev
```

打开 http://localhost:3000 ，首次访问会进入 `/setup` 创建账号与孕期档案。本地数据保存在 `.data/pglite`，无需安装数据库。

### 常用脚本

| 命令 | 说明 |
| --- | --- |
| `pnpm dev` | 启动开发服务器 |
| `pnpm build` / `pnpm start` | 生产构建 / 启动（standalone 输出） |
| `pnpm typecheck` | TypeScript 类型检查 |
| `pnpm test` | Vitest 单元测试（孕周与孕月推算） |
| `pnpm lint` | ESLint |
| `pnpm db:generate` | 修改 `src/db/schema.ts` 后生成新的 SQL 迁移文件 |
| `pnpm db:migrate` | 应用迁移并幂等写入种子数据（优先 `DATABASE_URL`，否则本地 PGlite） |

## 部署到服务器（Docker Compose）

架构：`caddy`（自动申请 HTTPS 证书）→ `app`（Next.js standalone）→ `db`（PostgreSQL 17）；`migrate` 一次性容器在启动前建表并写入种子数据。

前置：一台有公网 IP 的 Linux 服务器，已安装 Docker 与 Docker Compose 插件；域名 A 记录指向该服务器；防火墙放行 80/443 端口。

```bash
cp .env.example .env    # 编辑：DOMAIN、POSTGRES_PASSWORD、AUTH_SECRET（openssl rand -hex 32）、SETUP_TOKEN（openssl rand -hex 24）、APP_TIMEZONE
docker compose up -d --build
```

首次访问 `https://你的域名` 进入 `/setup`，填写 `.env` 中设置的 `SETUP_TOKEN` 后创建主账号即可。初始化完成后可从 `.env` 移除 `SETUP_TOKEN` 并重启应用；已初始化的环境无需该项。之后手机、电脑都通过同一地址登录。

- **更新代码**：拉取新代码后重新执行 `docker compose up -d --build`（migrate 会自动应用新增迁移）
- **数据备份**：数据在 `pgdata` 卷中，可 `docker compose exec db pg_dump -U pregnancy pregnancy > backup.sql`；也可在应用「设置 → 数据导出」下载 JSON
- **临时 HTTP 测试**（不走 Caddy）：可设置 `COOKIE_SECURE=false`，把 `app` 的 3000 端口映射出来直接访问；正式使用请务必走 HTTPS
- 种子数据（食材库、产检时间表）随 migrate 自动写入且幂等，不会重复插入

## 环境变量

| 变量 | 说明 | 默认 |
| --- | --- | --- |
| `AUTH_SECRET` | 会话签名密钥（必填） | — |
| `SETUP_TOKEN` | 首次 `/setup` 初始化令牌；生产环境未设置时拒绝初始化，本地开发可不设置 | — |
| `APP_TIMEZONE` | 决定「今天」的时区 | `Asia/Shanghai` |
| `DATABASE_URL` | PostgreSQL 连接串；不设置时开发模式使用内嵌 PGlite | 本地 PGlite |
| `COOKIE_SECURE` | 覆盖会话 Cookie 的 Secure 属性 | 生产 `true` / 开发 `false` |
| `DOMAIN` | Compose 部署：Caddy 使用的域名 | — |
| `POSTGRES_PASSWORD` | Compose 部署：数据库密码 | — |

本地开发放 `.env.local`（git 忽略），Docker Compose 放 `.env`。

## 孕周与孕月口径

- 以末次月经第一天（LMP）为起点，足月 280 天（40 周），预产期 = LMP + 280 天
- **孕周**：每 7 天为一周，第 W 周区间为 LMP + 7W 起 7 天；显示形如「孕20周+1天」
- **孕月**：4 周 = 1 孕月，共 10 个月。孕1月 = 孕0–3周，…，孕10月 = 孕36–39周（≥40 周归入孕10月）；孕早期 1–3 月、孕中期 4–7 月、孕晚期 8–10 月
- **体重参考**：中国卫生行业标准 WS/T 801-2022 按孕前 BMI 分类（<18.5 偏瘦、18.5–23.9 正常、24–27.9 超重、≥28 肥胖）线性插值参考增重区间

## 数据模型

10 张表：`users`、`pregnancies`、`day_records`、`foods`、`meals`、`meal_items`、`checkup_schedule`、`checkup_statuses`、`checkups`、`period_summaries`。

原始数据存在日级（指标、菜单、产检记录），周/月层不落冗余数据——由 `src/lib/agg.ts` 实时聚合，仅周总结/月总结以用户手写文本存于 `period_summaries`。

## 免责声明

本工具仅用于个人记录与回顾，所有产检提醒、增重区间、血压警戒值等参考信息均不构成医疗建议；请以产检医生的安排与判断为准。
