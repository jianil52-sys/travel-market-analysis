export interface TrendPoint {
  year: number;
  quarter: number;
  period_key: string;
  inbound_visitors: number | null;
  outbound_visitors: number | null;
}

export interface DashboardResponse extends TrendPoint {
  available: true;
  is_demo: false;
  inbound_total_visitors: number | null;
  inbound_yoy_pct: number | null;
  outbound_yoy_pct: number | null;
  inbound_reason: string | null;
  outbound_reason: string | null;
  city_reason: string;
  attraction_reason: string;
  markets: Array<{ code: string; name: string; visitors: number; share_pct: number }>;
  market_options: Array<{ code: string; name: string }>;
  trend: TrendPoint[];
  sources: { inbound: string; outbound: string; annual: string };
}
