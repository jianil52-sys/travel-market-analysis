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
import { buildDemoDashboard } from "@/app/lib/demo";
import type { DashboardResponse, DemoDataset } from "@/app/types";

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

const formatCompact = (value: number) =>
  new Intl.NumberFormat("zh-CN", { notation: "compact", maximumFractionDigits: 1 }).format(value);

function TrendChart({ data }: { data: DashboardResponse }) {
  const option = useMemo<EChartsOption>(
    () => ({
      animationDuration: 420,
      color: ["#2857a4", "#d9893d"],
      grid: { top: 44, right: 23, bottom: 32, left: 48, containLabel: false },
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
        valueFormatter: (value) => `${formatCompact(Number(value))} 人次`,
      },
      xAxis: {
        type: "category",
        boundaryGap: false,
        data: data.trend.map((point) => point.period_key.replace("20", "")),
        axisLine: { lineStyle: { color: "#e8edf2" } },
        axisTick: { show: false },
        axisLabel: { color: "#607287", fontSize: 12, margin: 13 },
      },
      yAxis: {
        type: "value",
        min: 0,
        max: 12_000_000,
        interval: 3_000_000,
        axisLabel: { color: "#607287", fontSize: 12, formatter: (value: number) => `${value / 10_000}万` },
        splitLine: { lineStyle: { color: "#edf1f5", type: "dashed" } },
      },
      series: [
        {
          name: "入境游客",
          type: "line",
          smooth: 0.26,
          showSymbol: true,
          symbolSize: 6,
          data: data.trend.map((point) => point.inbound_visitors),
          lineStyle: { width: 2.5 },
          areaStyle: { opacity: 0.08 },
        },
        {
          name: "出境游客",
          type: "line",
          smooth: 0.26,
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
  if (value === null) return <span className="delta neutral">同比 — 缺少上年同期数据</span>;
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

export default function Dashboard({ demoDataset }: { demoDataset: DemoDataset }) {
  const [country, setCountry] = useState("JP");
  const [year, setYear] = useState("2025");
  const [quarter, setQuarter] = useState("2");
  const [market, setMarket] = useState("all");
  const [city, setCity] = useState("all");
  const [apiError, setApiError] = useState(false);
  const [dashboard, setDashboard] = useState<DashboardResponse>(() =>
    buildDemoDashboard(demoDataset),
  );

  useEffect(() => {
    setApiError(false);
    const fallback = buildDemoDashboard(demoDataset, country, Number(year), Number(quarter), market, city);
    setDashboard(fallback);

    const query = new URLSearchParams({
      country_code: country,
      year,
      quarter,
      market_code: market,
      city_id: city,
    });
    let current = true;

    fetch(`/api/v1/analytics/dashboard?${query.toString()}`, { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("Python API unavailable");
        return (await response.json()) as DashboardResponse;
      })
      .then((payload) => {
        if (!current) return;
        setDashboard(payload);
        setApiError(false);
      })
      .catch(() => {
        if (current) {
          setApiError(true);
        }
      });

    return () => {
      current = false;
    };
  }, [city, country, demoDataset, market, quarter, year]);

  const countryName = COUNTRIES.find((item) => item.code === country)?.name ?? country;
  const cityName = demoDataset.cities.find((item) => item.id === city)?.name;
  const marketName = dashboard.markets.find((item) => item.code === market)?.name;
  const maxMarket = Math.max(...dashboard.markets.map((item) => item.visitors), 1);
  const maxCity = Math.max(...dashboard.cities.map((item) => item.visitors), 1);
  const noAttractions = dashboard.attractions.length === 0;
  const missingAttractions = `样本未收录${cityName ?? countryName}的景点`;
  const metrics = [
    { label: `${marketName ?? ""}入境游客`, value: dashboard.inbound_visitors, delta: dashboard.inbound_yoy_pct, icon: ArrowDownRight, tone: "blue" },
    { label: "出境游客", value: dashboard.outbound_visitors, delta: dashboard.outbound_yoy_pct, icon: ArrowUpRight, tone: "amber" },
    { label: `${cityName ?? "城市"}访问`, value: dashboard.city_visits, delta: dashboard.city_yoy_pct, icon: MapPin, tone: "teal" },
    { label: `${cityName ?? ""}景点入场`, value: noAttractions ? null : dashboard.attraction_admissions, delta: dashboard.attraction_yoy_pct, icon: Landmark, tone: "violet" },
  ];

  function selectCountry(code: string) {
    setCountry(code);
    setCity("all");
    setMarket("all");
  }

  return (
    <div className="app-shell" id="overview">
      <header className="topbar">
        <nav className="main-nav" aria-label="主导航">
          <a className="brand" href="#overview" aria-label="旅行市场总览">
            <Globe2 size={24} /><strong>TRAVEL SIGNALS</strong>
          </a>
          <a href="#overview">市场总览</a>
          {dashboard.available && <>
            <a href="#destinations">热门城市</a>
            <a href="#attractions">景点排行</a>
          </>}
        </nav>
      </header>

      <main className="dashboard-content">
        <div className="page-heading">
          <h1>旅行市场总览</h1>
          <div className="source"><Database size={15} aria-hidden="true" />数据来源
            <span>{dashboard.source_label}</span>
          </div>
        </div>

        <section className="filter-panel" aria-label="数据筛选">
          <div className="filters">
            <FilterSelect label="目的地" value={country} onChange={selectCountry}>
              {COUNTRIES.map((item) => <option key={item.code} value={item.code}>{item.name}</option>)}
            </FilterSelect>
            <FilterSelect label="年份" value={year} onChange={setYear}>
              <option value="2025">2025 年</option><option value="2024">2024 年</option>
            </FilterSelect>
            <FilterSelect label="季度" value={quarter} onChange={setQuarter}>
              {[1, 2, 3, 4].map((item) => <option key={item} value={item}>{`第 ${item} 季度`}</option>)}
            </FilterSelect>
            <FilterSelect label="城市" value={city} onChange={setCity}>
              <option value="all">全部城市</option>
              {dashboard.available && demoDataset.cities.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </FilterSelect>
            <FilterSelect label="游客国籍" value={market} onChange={setMarket}>
              <option value="all">全部国籍</option>
              {dashboard.markets.map((item) => <option key={item.code} value={item.code}>{item.name}</option>)}
            </FilterSelect>
          </div>
        </section>

        {apiError && <div className="demo-notice" role="status">接口暂不可用，当前使用本地模拟样本。</div>}
        {!dashboard.available ? (
          <section className="empty-state" role="status">
            <Globe2 size={30} aria-hidden="true" />
            <h2>{countryName} · {year} Q{quarter} 暂无数据</h2>
            <p>{country !== demoDataset.country.code
              ? `当前样本仅覆盖${demoDataset.country.name}，尚未接入${countryName}数据。`
              : "样本未收录该季度，请选择其他季度。"}</p>
            {country !== demoDataset.country.code &&
              <button type="button" onClick={() => selectCountry(demoDataset.country.code)}>查看{demoDataset.country.name}样本</button>}
          </section>
        ) : (
          <>
            <section className="metric-grid" aria-label="关键指标">
              {metrics.map(({ label, value, delta, icon: Icon, tone }) => (
                <article className="metric-card" key={tone}>
                  <div className="metric-label"><span className={`metric-icon ${tone}`}><Icon size={17} /></span>{label}</div>
                  <div className="metric-value">{value === null ? "—" : <>{formatCompact(value)}<small>人次</small></>}</div>
                  {value === null ? <span className="delta neutral">{missingAttractions}</span> : <Delta value={delta} />}
                </article>
              ))}
            </section>

            <section className="analysis-grid">
              <article className="panel trend-panel">
                <div className="panel-heading">
                  <h2>出入境趋势</h2>
                  <span>全国 · 万人次</span>
                </div>
                <TrendChart data={dashboard} />
              </article>

              <article className="panel market-panel">
                <div className="panel-heading">
                  <h2>主要客源市场</h2>
                  {market !== "all" && <button className="text-button" type="button" onClick={() => setMarket("all")}>清除国籍筛选</button>}
                </div>
                <div className="market-list">
                  {dashboard.markets.slice(0, 6).map((item, index) => (
                    <button className={`market-row ${market === item.code ? "selected" : ""}`} key={item.code} onClick={() => setMarket(market === item.code ? "all" : item.code)} type="button" aria-pressed={market === item.code}>
                      <span className="market-rank">0{index + 1}</span>
                      <span className="market-name">{item.name}</span>
                      <span className="market-bar-track"><i style={{ width: `${(item.visitors / maxMarket) * 100}%` }} /></span>
                      <span className="market-value">{formatCompact(item.visitors)}</span>
                      <span className="market-share">{item.share_pct.toFixed(1)}%</span>
                    </button>
                  ))}
                </div>
                <div className="market-bottom"><span>全部国籍入境人次</span><strong>{formatCompact(dashboard.inbound_total_visitors)}</strong></div>
              </article>
            </section>

            <section className="lower-grid">
              <article className="panel cities-panel" id="destinations">
                <div className="panel-heading">
                  <h2>热门城市</h2>
                  {city !== "all" && <button className="text-button" type="button" onClick={() => setCity("all")}>查看全部城市</button>}
                </div>
                <div className="city-table-head"><span>城市</span><span>访问人次 ↓</span><span>样本同比</span></div>
                <div className="city-list">
                  {dashboard.cities.map((item, index) => (
                    <button className={`city-row ${city === item.id ? "selected" : ""}`} key={item.id} type="button" onClick={() => setCity(city === item.id ? "all" : item.id)} aria-pressed={city === item.id}>
                      <span className="city-identity">{city === "all" && <span className="city-rank">{String(index + 1).padStart(2, "0")}</span>}<strong>{item.name}</strong></span>
                      <span className="city-visitors"><strong>{formatCompact(item.visitors)}</strong><i><b style={{ width: `${(item.visitors / maxCity) * 100}%` }} /></i></span>
                      <span className="city-growth">+{item.yoy_pct.toFixed(1)}%</span>
                    </button>
                  ))}
                </div>
              </article>

              <article className="panel attractions-panel" id="attractions">
                <div className="panel-heading"><h2>景点排行</h2></div>
                {noAttractions ? <div className="empty-list" role="status">{missingAttractions}</div> : <>
                  <div className="attraction-table-head"><span>景点</span><span>入场人次 ↓</span><span>样本同比</span></div>
                  <div className="attraction-list">
                    {dashboard.attractions.slice(0, 5).map((item, index) => (
                      <div className="attraction-row" key={item.id}>
                        <span className={`attraction-rank ${index === 0 ? "first" : ""}`}>{String(index + 1).padStart(2, "0")}</span>
                        <span className="attraction-info"><strong>{item.name}</strong><small>{item.city_name}<i />{item.category}</small></span>
                        <span className="attraction-visitors"><strong>{formatCompact(item.visitors)}</strong></span>
                        <span className="attraction-growth">+{item.yoy_pct.toFixed(1)}%</span>
                      </div>
                    ))}
                  </div>
                </>}
              </article>
            </section>

            <details className="methodology">
              <summary>统计口径与排名依据</summary>
              <ul>
                <li>客源按游客国籍划分，占比以当季全部入境人次为分母。国籍筛选仅影响入境指标，趋势图展示全国总量。</li>
                <li>城市和景点分别按访问人次、入场人次降序排列。城市访问量与入境人次分开统计。</li>
                <li>分国籍、城市和景点的人次以 {demoDataset.base_period} 样本为基准，按对应季度总量比例缩放。</li>
                <li>指标同比与上年同季度比较。榜单中的样本同比为固定示例值，不随季度变化。</li>
              </ul>
            </details>
          </>
        )}
      </main>
    </div>
  );
}
