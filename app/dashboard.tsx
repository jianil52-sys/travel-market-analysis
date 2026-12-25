"use client";

import dynamic from "next/dynamic";
import {
  ArrowDownRight,
  ArrowUpRight,
  ChevronDown,
  Database,
  Globe2,
  Landmark,
  MapPin,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { EChartsOption } from "echarts";
import type { DashboardResponse } from "@/app/types";

const ReactECharts = dynamic(() => import("echarts-for-react"), {
  ssr: false,
  loading: () => <div className="chart-loading">正在准备趋势图…</div>,
});

const COUNTRIES = [
  { code: "US", name: "美国" },
  { code: "JP", name: "日本" },
  { code: "CN", name: "中国" },
  { code: "GB", name: "英国" },
  { code: "FR", name: "法国" },
  { code: "DE", name: "德国" },
  { code: "ES", name: "西班牙" },
  { code: "CA", name: "加拿大" },
  { code: "AU", name: "澳大利亚" },
  { code: "KE", name: "肯尼亚共和国" },
];

const exact = (value: number) => value.toLocaleString("zh-CN");
const formatCompact = (value: number) =>
  new Intl.NumberFormat("zh-CN", { notation: "compact", maximumFractionDigits: 1 }).format(value);

function TrendChart({ data }: { data: DashboardResponse }) {
  const option = useMemo<EChartsOption>(
    () => ({
      animationDuration: 420,
      color: ["#2857a4", "#d9893d"],
      grid: { top: 44, right: 23, bottom: 32, left: 59, containLabel: false },
      legend: {
        top: 0,
        right: 4,
        itemWidth: 16,
        itemHeight: 8,
        textStyle: { color: "#64748b", fontSize: 12 },
      },
      tooltip: {
        trigger: "axis",
        backgroundColor: "#12263a",
        borderWidth: 0,
        textStyle: { color: "#f8fafc", fontSize: 12 },
        confine: true,
        valueFormatter: (value) => value == null || value === "-" ? "—" : `${exact(Number(value))} 人次`,
      },
      xAxis: {
        type: "category",
        boundaryGap: false,
        data: data.trend.map((point) => point.quarter ? point.period_key.slice(2) : point.period_key),
        axisLine: { lineStyle: { color: "#e8edf2" } },
        axisTick: { show: false },
        axisLabel: { color: "#607287", fontSize: 12, margin: 13 },
      },
      yAxis: {
        type: "value",
        min: 0,
        axisLabel: { color: "#607287", fontSize: 12, formatter: (value: number) => formatCompact(value) },
        splitLine: { lineStyle: { color: "#edf1f5", type: "dashed" } },
      },
      series: [
        {
          name: "访日外客",
          type: "line",
          smooth: false,
          showSymbol: true,
          symbolSize: 6,
          data: data.trend.map((point) => point.inbound_visitors),
          lineStyle: { width: 2.5 },
          areaStyle: { opacity: 0.08 },
        },
        {
          name: "日本人出境",
          type: "line",
          smooth: false,
          showSymbol: true,
          symbolSize: 5,
          data: data.trend.map((point) => point.outbound_visitors),
          lineStyle: { width: 2 },
        },
      ],
    }),
    [data.trend],
  );

  return <ReactECharts option={option} notMerge lazyUpdate style={{ height: 270, width: "100%" }} />;
}

function Delta({ value }: { value: number | null }) {
  if (value === null) return <span className="delta neutral">同比 — 上年同期缺失或为零</span>;
  const positive = value >= 0;
  const Icon = positive ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={`delta ${positive ? "positive" : "negative"}`}>
      <Icon size={13} strokeWidth={2.4} /> {positive ? "+" : ""}{value.toFixed(1)}%
      <span className="delta-caption">同比</span>
    </span>
  );
}

function FilterSelect({
  label,
  value,
  onChange,
  children,
}: {
  label: string;
  value: string | number;
  onChange: (value: string) => void;
  children: React.ReactNode;
}) {
  return (
    <label className="filter-control">
      <span className="filter-label">{label}</span>
      <span className="select-wrap">
        <select value={value} onChange={(event) => onChange(event.target.value)}>
          {children}
        </select>
        <ChevronDown aria-hidden="true" size={14} />
      </span>
    </label>
  );
}

const YEARS = Array.from({ length: 63 }, (_, i) => 2026 - i);

export default function Dashboard() {
  const [country, setCountry] = useState("JP");
  const [year, setYear] = useState("2025");
  const [quarter, setQuarter] = useState("2");
  const [market, setMarket] = useState("all");
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<{ key: string; data: DashboardResponse | null }>();
  const [options, setOptions] = useState<DashboardResponse["market_options"]>([]);
  const query = new URLSearchParams({ country_code: country, year, quarter, market_code: market }).toString();
  const dashboard = result?.key === query ? result.data : undefined;

  useEffect(() => {
    if (country !== "JP") return;
    const controller = new AbortController();
    fetch(`/api/v1/analytics/dashboard?${query}`, { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("Unavailable");
        const data: DashboardResponse = await response.json();
        if (data.is_demo !== false || !data.available || !data.sources) throw new Error("No official data");
        if (!controller.signal.aborted) {
          setOptions(data.market_options);
          setResult({ key: query, data });
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setResult({ key: query, data: null });
      });
    return () => controller.abort();
  }, [country, query, retry]);

  const countryName = COUNTRIES.find((item) => item.code === country)?.name;
  const marketName = options.find((item) => item.code === market)?.name;
  const maxMarket = Math.max(1, ...(dashboard?.markets.map((item) => item.visitors) ?? []));
  const metrics = dashboard ? [
    { label: marketName ? `访日外客 · ${marketName}` : "访日外客", value: dashboard.inbound_visitors, delta: dashboard.inbound_yoy_pct, reason: dashboard.inbound_reason, icon: ArrowDownRight, tone: "blue" },
    { label: "日本人出境", value: dashboard.outbound_visitors, delta: dashboard.outbound_yoy_pct, reason: dashboard.outbound_reason, icon: ArrowUpRight, tone: "amber" },
    { label: "城市访问", value: null, delta: null, reason: dashboard.city_reason, icon: MapPin, tone: "teal" },
    { label: "景点入场", value: null, delta: null, reason: dashboard.attraction_reason, icon: Landmark, tone: "violet" },
  ] : [];

  return (
    <div className="app-shell" id="overview">
      <header className="topbar">
        <nav className="main-nav" aria-label="主导航">
          <a className="brand" href="#overview" aria-label="旅行市场总览">
            <Globe2 size={24} /><strong>TRAVEL SIGNALS</strong>
          </a>
          <a href="#overview">市场总览</a>
          {country === "JP" && dashboard && <><a href="#trend">出入境趋势</a><a href="#markets">客源市场</a></>}
        </nav>
      </header>
      <main className="dashboard-content">
        <div className="page-heading">
          <h1>旅行市场总览</h1>
          {country === "JP" && dashboard && <div className="source">
            <Database size={15} aria-hidden="true" />数据来源
            <a href={quarter === "0" ? dashboard.sources.annual : dashboard.sources.inbound}>日本政府観光局（JNTO）</a>
            {quarter !== "0" && <a href={dashboard.sources.outbound}>出入国在留管理庁（e-Stat）</a>}
          </div>}
        </div>
        <section className="filter-panel" aria-label="数据筛选">
          <div className="filters">
            <FilterSelect label="目的地" value={country} onChange={(code) => { setCountry(code); setMarket("all"); }}>
              {COUNTRIES.map((item) => <option key={item.code} value={item.code}>{item.name}</option>)}
            </FilterSelect>
            <FilterSelect label="年份" value={year} onChange={(value) => {
              setYear(value);
              if (Number(value) < 2003) { setQuarter("0"); setMarket("all"); }
            }}>
              {YEARS.map((y) => <option value={y} key={y}>{y} 年</option>)}
            </FilterSelect>
            <FilterSelect label="统计周期" value={quarter} onChange={setQuarter}>
              <option value="0">全年</option>
              {Number(year) >= 2003 && [1, 2, 3, 4].map((q) => <option key={q} value={q}>{`第 ${q} 季度`}</option>)}
            </FilterSelect>
            <FilterSelect label="访日外客国籍 / 地区" value={market} onChange={setMarket}>
              <option value="all">全部国籍及地区</option>
              {country === "JP" && Number(year) >= 2003 && options.map((item) => <option key={item.code} value={item.code}>{item.name}</option>)}
            </FilterSelect>
          </div>
        </section>

        {country !== "JP" ? (
          <section className="empty-state" role="status">
            <h2>尚未接入{countryName}官方统计</h2>
            <button type="button" onClick={() => setCountry("JP")}>查看日本</button>
          </section>
        ) : dashboard === undefined ? (
          <div className="chart-loading" role="status">正在读取官方统计…</div>
        ) : dashboard === null ? (
          <section className="empty-state" role="alert">
            <h2>暂时无法读取官方统计</h2>
            <button type="button" onClick={() => { setResult(undefined); setRetry(retry + 1); }}>重新加载</button>
          </section>
        ) : (
          <>
            <section className="metric-grid" aria-label="关键指标">
              {metrics.map(({ label, value, delta, reason, icon: Icon, tone }) => (
                <article className="metric-card" key={tone}>
                  <div className="metric-label"><span className={`metric-icon ${tone}`}><Icon size={17} /></span>{label}</div>
                  <div className="metric-value">{value === null ? "—" : <>{exact(value)}<small>人次</small></>}</div>
                  {value === null ? <span className="delta neutral">{reason}</span> : <Delta value={delta} />}
                </article>
              ))}
            </section>
            <section className="analysis-grid">
              <article className="panel trend-panel" id="trend">
                <div className="panel-heading"><h2>出入境趋势</h2><span>全国 · 人次</span></div>
                <TrendChart data={dashboard} />
              </article>
              <article className="panel market-panel" id="markets">
                <div className="panel-heading">
                  <h2>主要客源市场</h2>
                  {market !== "all" && <button className="text-button" type="button" onClick={() => setMarket("all")}>清除筛选</button>}
                </div>
                {dashboard.markets.length > 0 && dashboard.inbound_total_visitors !== null ? <>
                  <div className="market-list">
                    {dashboard.markets.slice(0, 6).map((item, index) => (
                      <button className={`market-row ${market === item.code ? "selected" : ""}`} key={item.code} onClick={() => setMarket(market === item.code ? "all" : item.code)} type="button" aria-pressed={market === item.code}>
                        <span className="market-rank">0{index + 1}</span>
                        <span className="market-name">{item.name}</span>
                        <span className="market-bar-track"><i style={{ width: `${(item.visitors / maxMarket) * 100}%` }} /></span>
                        <span className="market-value">{exact(item.visitors)}</span>
                        <span className="market-share">{item.share_pct.toFixed(1)}%</span>
                      </button>
                    ))}
                  </div>
                  <div className="market-bottom"><span>访日外客总人次</span><strong>{exact(dashboard.inbound_total_visitors)}</strong></div>
                </> : <div className="empty-list">{Number(year) < 2003 ? "国籍及地区月表始于 2003 年" : "该期月度明细不完整，未排名"}</div>}
              </article>
            </section>
            <details className="methodology">
              <summary>统计口径与排名依据</summary>
              <ul>
                <li>访日外客按国籍及地区统计，剔除在日居住的外国人，计入临时上陆者等。国籍筛选仅影响访日外客指标。</li>
                <li>客源按 <a href={dashboard.sources.inbound}>JNTO 国籍月表</a>具名市场人次降序取前六，占比以全国访日外客为分母。地区小计不参与排名。</li>
                <li>日本人出境按<a href={dashboard.sources.outbound}>出入国在留管理庁月表</a>全国总数统计，不分目的地。季度须有完整三个月，全年总量取 <a href={dashboard.sources.annual}>JNTO 年表</a>。</li>
                <li>同比比较同一口径的上年同期。2026 年 10、11 月为推计值，12 月缺报，未计算第四季度。</li>
              </ul>
            </details>
          </>
        )}
      </main>
    </div>
  );
}
