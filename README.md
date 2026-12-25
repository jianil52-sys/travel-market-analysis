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

没有 `DATABASE_URL` 时，后端读取 `backend/data/demo-japan.json`，健康检查会显示 `demo` 模式。设置该变量后，后端从数据库读取样例，健康检查会显示 `neon` 模式。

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

部署后，分别访问前端和后端的 `/api/health`，确认两者都返回 `status=ok` 和 `mode=neon`。通过前端访问 `/api/v1/analytics/dashboard?country_code=JP&year=2025&quarter=2`，确认返回的 `period_key` 为 `2025-Q2`。仅看到首页图表无法确认数据库已连接，因为页面内置模拟样例。

## 数据说明

当前仅提供日本 2024 至 2025 年季度模拟样例。所有数值均为模拟数据。城市和景点数值按样例趋势缩放。其余国家显示待接入状态。

`backend/schema.sql` 是后续接入来源数据的关系型 schema 草案。正式数据接入前需核验来源、许可和统计口径。
