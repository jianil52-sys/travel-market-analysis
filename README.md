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

创建两个项目并使用同一仓库。前端使用仓库根目录和 Next.js 框架。后端使用 `backend` 根目录和 FastAPI 框架。

- 后端环境变量 `DATABASE_URL` 使用 Neon 的池化连接字符串，保存为敏感变量。
- 前端环境变量 `API_BASE_URL` 设置为 Python 服务的 HTTPS 域名。前端代理会保留查询参数。
- 后端运行 `backend/migrations/001_demo_datasets.sql` 创建样例表，再运行 `backend/seed.py` 写入样例。脚本从环境变量读取连接字符串。
- 健康检查使用 `/api/health`。仪表盘接口使用 `/api/v1/analytics/dashboard`。

通过 GitHub 导入时，需要在 Vercel 中连接有该私有仓库权限的 GitHub 账号。

## 数据说明

当前仅提供日本 2024 至 2025 年季度模拟样例。所有数值均为模拟数据。城市和景点数值按样例趋势缩放。其余国家显示待接入状态。

`backend/schema.sql` 是后续接入来源数据的关系型 schema 草案。正式数据接入前需核验来源、许可和统计口径。
