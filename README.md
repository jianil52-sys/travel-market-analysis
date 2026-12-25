# 旅行市场分析 / Travel Signals

Next.js 前端与 FastAPI 后端分别部署到 Vercel。前端通过同源 `/api` 路由代理调用 Python 服务，后端从 Neon Postgres 读取数据。

## 本地开发

前端使用 `npm install` 和 `npm run dev`，访问 `http://localhost:3000`。

在另一个终端运行后端。

```powershell
cd backend
py -3 -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn main:app --port 8000
```

后端需要在进程环境中设置只读的 `DATABASE_URL`。未配置或连接失败时返回 HTTP 503，页面不使用模拟回退。

## Vercel 部署

两个 Vercel 项目连接同一个 GitHub 仓库。推送到 `main` 后，在两个项目的 Deployments 中核对生产部署的提交编号和状态。

| 项目 | 框架 | 构建根目录 |
| --- | --- | --- |
| travel-market-analysis | Next.js | 仓库根目录 |
| travel-market-analysis-api | FastAPI | `backend` |

- 后端环境变量 `DATABASE_URL` 使用 Neon 的池化连接字符串，保存为敏感变量。
- 前端环境变量 `API_BASE_URL` 设置为 Python 服务的 HTTPS 域名。前端代理会保留查询参数。
- 初始化数据库与运行 API 使用不同的权限，详见[后端部署说明](backend/README.md)。
- 健康检查使用 `/api/health`。仪表盘接口使用 `/api/v1/analytics/dashboard`。

部署后，分别访问前端和后端的 `/api/health`，确认两者都返回 `status=ok` 和 `mode=neon`。通过前端访问 `/api/v1/analytics/dashboard?country_code=JP&year=2025&quarter=2`，确认返回的 `period_key` 为 `2025-Q2`。健康检查的 `dataset` 应为 `jp-official`，仪表盘的 `is_demo` 应为 `false`。

## 数据说明

日本政府観光局（JNTO）提供[访日外客国籍月表](https://www.jnto.go.jp/statistics/data/_files/20261216_1615-5.xlsx)和[出入境年度表](https://www.jnto.go.jp/statistics/data/_files/20260819_1615-8.pdf)。出境季度值由出入国在留管理庁[主要港別・月別・出国日本人](https://www.e-stat.go.jp/dbview?sid=0003290049)全国合计行的三个月相加。以上统计由本项目整理和计算同比。

年度查询使用 `quarter=0`，覆盖 1964—2025 年。国籍明细从 2003 年开始，季度出境覆盖 2006—2025 年。2026 年 10、11 月为推计值，12 月未收录。季度或年度不完整时保留空值。城市访问和具名景点暂缺同口径全国数据。
