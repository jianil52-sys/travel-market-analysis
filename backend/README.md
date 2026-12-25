# 日本官方统计导入

FastAPI 从 Neon 的 `jp_periods` 视图读取数据。服务账号 `travel_dashboard_reader` 只需读取权限。Vercel 后端通过敏感变量 `DATABASE_URL` 使用池化连接。导入使用单独的数据库管理连接，禁止将该凭据写入仓库或前端。

## 复现本次导入

在仓库根目录使用 Python 3.10 以上版本。先准备好只读角色，向导入进程提供有建表权限的 `DATABASE_URL`。下载及校验只需要前两条命令。

```powershell
python -m pip install -r backend/importers/requirements.txt
python backend/importers/japan.py --download
python -m unittest discover -s backend/importers -v
python backend/importers/japan.py --import-db
```

`importers/sources.json` 固定原始地址、发布方、长度和 SHA-256。下载目录 `data/japan-raw/` 不进 Git。若上游文件有修订，校验会停止导入，需核实版本、表头、时间范围和推计值标识后再更新清单。

1. 迁移 002 建立独立的 `jp_archive.files`。按文件摘要保存原始二进制、来源和采集时间，归档先独立提交。
2. 从已归档的字节解析 JNTO 各年工作表、年度 PDF 和 e-Stat 年报。以月份标题定位，保留斜体推计值与空白。日本人出境只取全国总数行，避免重复累加港口。
3. 在共同覆盖年份逐年比对 JNTO 年值。失败时停止发布。迁移 003 与 `publish.sql` 在一个事务内更新年度、月度和国籍维表，原件由外键关联。重复导入同一版本不会产生重复行。
4. `jp_periods` 的季度须有三个月，国籍全年须有十二个月。年度全国总量直接读取年表。地区小计和其他合计仅供溯源，不参与具名市场排行。访日外客按国籍口径统计，不能用入国外国人总数替换。
5. 验证 `/api/health` 中的 `jp-official` 和 `/api/v1/analytics/dashboard?country_code=JP&year=2025&quarter=2`。2025 年第二季度访日外客为 10,980,700 人次，日本人出境为 3,092,187 人次。

旧的 `demo_datasets`、模拟文件和 `seed.py` 仅保留历史演示用途，线上服务不再读取。
