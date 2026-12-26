import type {
  CompanyEffectiveness,
  CompanyEmployeeInfo,
  CompanyIncomeDay,
  CompanyIncomeStock,
  CompanyInfo,
  CompanyStockInfo,
  CompanyWarningModule,
} from '../../shared/types';
import { formatCompact, formatNumber, pluralize } from './format';

export interface ProfitDay {
  timestamp: number;
  income: number;
  wages: number;
  stockCost: number;
  ads: number;
  profit: number;
  margin: number;
  stock: CompanyIncomeStock[];
}

export interface ProfitReport {
  days: ProfitDay[];
  latest: ProfitDay;
  totals: {
    income: number;
    wages: number;
    stockCost: number;
    ads: number;
    profit: number;
  };
}

export const COMPANY_WARNING_LABELS: Record<CompanyWarningModule, string> = {
  profile: 'Company profile',
  employees: 'Employees and wages',
  incomechart: 'Daily income and profit',
  stock: 'Stock',
  applications: 'Applications',
  news: 'Company news',
};

export function formatDollars(value: number, compact = false): string {
  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(Math.round(value));
  return `${sign}$${compact ? formatCompact(abs) : formatNumber(abs)}`;
}

export function formatSignedPercent(value: number): string {
  if (value > 0) return `+${value}`;
  return String(value);
}

export function totalDailyWages(employees: CompanyEmployeeInfo[]): { total: number; missing: number } {
  let total = 0;
  let missing = 0;
  for (const employee of employees) {
    if (employee.wage === null) missing += 1;
    else total += employee.wage;
  }
  return { total, missing };
}

/**
 * Torn returns daily income and stock costs, but not a ready-made profit total.
 * We subtract the current daily wage bill, stock cost and the daily ad budget
 * setting from each day of income. Wages and ads are current values because
 * the API does not return a per-day history for them.
 */
export function buildProfitReport(company: CompanyInfo): ProfitReport | null {
  const management = company.profile.management;
  const chart = company.incomeChart;
  if (!management || !chart || chart.days.length === 0 || !chart.stockCostKnown) return null;

  const wages = totalDailyWages(company.employees);
  if (wages.missing > 0) return null;

  const ads = management.adBudget;
  const days: ProfitDay[] = chart.days.map((day) => {
    const profit = day.income - wages.total - day.stockCost - ads;
    return {
      timestamp: day.timestamp,
      income: day.income,
      wages: wages.total,
      stockCost: day.stockCost,
      ads,
      profit,
      margin: day.income > 0 ? (profit / day.income) * 100 : 0,
      stock: day.stock,
    };
  });

  const totals = days.reduce(
    (sum, day) => ({
      income: sum.income + day.income,
      wages: sum.wages + day.wages,
      stockCost: sum.stockCost + day.stockCost,
      ads: sum.ads + day.ads,
      profit: sum.profit + day.profit,
    }),
    { income: 0, wages: 0, stockCost: 0, ads: 0, profit: 0 },
  );

  return { days, latest: days[days.length - 1], totals };
}

export function latestIncomeDay(company: CompanyInfo): CompanyIncomeDay | null {
  const days = company.incomeChart?.days ?? [];
  return days.length > 0 ? days[days.length - 1] : null;
}

/* ---------- Finance ranges and summaries ---------- */

export type FinanceRange = '7d' | '30d' | 'all';

export const FINANCE_RANGES: Array<{ id: FinanceRange; label: string; title: string }> = [
  { id: '7d', label: '7D', title: 'Last 7 days' },
  { id: '30d', label: '30D', title: 'Last 30 days' },
  { id: 'all', label: 'All', title: 'All closed days' },
];

export function rangeDays(days: ProfitDay[], range: FinanceRange): ProfitDay[] {
  if (range === 'all') return days;
  return days.slice(range === '7d' ? -7 : -30);
}

export function rangeTitle(range: FinanceRange, count: number): string {
  if (range === 'all') return count === 1 ? '1 closed day' : `All ${count} closed days`;
  return range === '7d' ? 'Last 7 days' : 'Last 30 days';
}

export interface FinanceSummary {
  count: number;
  income: number;
  wages: number;
  stockCost: number;
  ads: number;
  profit: number;
  perDay: number;
  averageMargin: number;
  best: ProfitDay;
  worst: ProfitDay;
}

export function summarizeDays(days: ProfitDay[]): FinanceSummary | null {
  if (days.length === 0) return null;
  const totals = days.reduce(
    (sum, day) => ({
      income: sum.income + day.income,
      wages: sum.wages + day.wages,
      stockCost: sum.stockCost + day.stockCost,
      ads: sum.ads + day.ads,
      profit: sum.profit + day.profit,
    }),
    { income: 0, wages: 0, stockCost: 0, ads: 0, profit: 0 },
  );
  let best = days[0];
  let worst = days[0];
  for (const day of days) {
    if (day.profit > best.profit) best = day;
    if (day.profit < worst.profit) worst = day;
  }
  return {
    count: days.length,
    ...totals,
    perDay: totals.profit / days.length,
    averageMargin: totals.income > 0 ? (totals.profit / totals.income) * 100 : 0,
    best,
    worst,
  };
}

/* ---------- Stock history (units and sales by product, day by day) ---------- */

export interface StockColumn {
  id: number;
  name: string;
}

export interface StockHistoryRow {
  timestamp: number;
  units: number[];
  sales: number[];
  totalUnits: number;
  totalSales: number;
}

export interface StockHistory {
  columns: StockColumn[];
  rows: StockHistoryRow[];
  totalUnits: number;
  totalSales: number;
  averageUnits: number;
  averageSales: number;
  columnTotalUnits: number[];
  columnTotalSales: number[];
  columnAverageUnits: number[];
  columnAverageSales: number[];
}

export function buildStockHistory(days: ProfitDay[], stock: CompanyStockInfo[] | null): StockHistory {
  const columns: StockColumn[] = [];
  const seen = new Set<number>();
  for (const item of stock ?? []) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      columns.push({ id: item.id, name: item.name });
    }
  }
  for (const day of days) {
    for (const item of day.stock) {
      if (!seen.has(item.id)) {
        seen.add(item.id);
        columns.push({ id: item.id, name: item.name });
      }
    }
  }
  const columnIndex = new Map(columns.map((column, index) => [column.id, index]));

  const rows: StockHistoryRow[] = days.map((day) => {
    const units = columns.map(() => 0);
    const sales = columns.map(() => 0);
    for (const item of day.stock) {
      const index = columnIndex.get(item.id);
      if (index === undefined) continue;
      units[index] += item.amount;
      sales[index] += item.income;
    }
    return {
      timestamp: day.timestamp,
      units,
      sales,
      totalUnits: units.reduce((sum, value) => sum + value, 0),
      totalSales: sales.reduce((sum, value) => sum + value, 0),
    };
  });

  const columnTotalUnits = columns.map((_, index) => rows.reduce((sum, row) => sum + row.units[index], 0));
  const columnTotalSales = columns.map((_, index) => rows.reduce((sum, row) => sum + row.sales[index], 0));
  const totalUnits = columnTotalUnits.reduce((sum, value) => sum + value, 0);
  const totalSales = columnTotalSales.reduce((sum, value) => sum + value, 0);
  const divisor = Math.max(1, rows.length);

  return {
    columns,
    rows,
    totalUnits,
    totalSales,
    averageUnits: totalUnits / divisor,
    averageSales: totalSales / divisor,
    columnTotalUnits,
    columnTotalSales,
    columnAverageUnits: columnTotalUnits.map((value) => value / divisor),
    columnAverageSales: columnTotalSales.map((value) => value / divisor),
  };
}

/* ---------- Daily recap CSV ---------- */

export function buildRecapCsv(days: ProfitDay[]): string {
  const lines = ['Date,Income,Cost of goods,Wages,Ad budget,Profit,Margin %'];
  for (const day of [...days].reverse()) {
    lines.push(
      [
        `"${fullDate(day.timestamp)}"`,
        Math.round(day.income),
        Math.round(day.stockCost),
        Math.round(day.wages),
        Math.round(day.ads),
        Math.round(day.profit),
        day.margin.toFixed(2),
      ].join(','),
    );
  }
  return lines.join('\r\n');
}

/* ---------- Checks for today ---------- */

export interface CompanyCheck {
  tone: 'info' | 'warn' | 'good';
  text: string;
}

export function companyChecks(company: CompanyInfo, report: ProfitReport | null): CompanyCheck[] {
  const checks: CompanyCheck[] = [];
  const { profile, employees, stock, applications } = company;

  if (report && report.latest.profit < 0) {
    checks.push({ tone: 'warn', text: 'Latest closed day ended at a loss' });
  }

  if (applications && applications.length > 0) {
    checks.push({ tone: 'info', text: `${pluralize(applications.length, 'open application')} to review` });
  }

  if (stock) {
    const out = stock.filter((item) => item.inStock <= 0);
    const low = stock.filter((item) => item.inStock > 0 && item.soldAmount > 0 && item.inStock < item.soldAmount);
    if (out.length > 0) {
      checks.push({ tone: 'warn', text: `${out.slice(0, 2).map((item) => item.name).join(', ')} out of stock` });
    } else if (low.length > 0) {
      checks.push({
        tone: 'warn',
        text: `${low.slice(0, 2).map((item) => item.name).join(', ')} below one day of stock`,
      });
    }
    const onOrder = stock.reduce((sum, item) => sum + item.onOrder, 0);
    const pending = stock.filter((item) => item.onOrder > 0).length;
    if (pending > 0) {
      checks.push({
        tone: 'info',
        text: `${formatNumber(onOrder)} units on order for ${pluralize(pending, 'product')}`,
      });
    }
  }

  const addicted = employees.filter((employee) => (employeeAddiction(employee) ?? 0) < 0).length;
  if (addicted > 0) {
    checks.push({ tone: 'warn', text: `${addicted} employees lose effectiveness to addiction` });
  }

  const inactive = employees.filter((employee) => (employee.effectiveness?.inactivity ?? 0) < 0).length;
  if (inactive > 0) {
    checks.push({ tone: 'info', text: `${inactive} employees lose effectiveness from inactivity` });
  }

  const openDesks = Math.max(0, profile.employees.capacity - profile.employees.hired);
  if (openDesks > 0 && (!applications || applications.length === 0)) {
    checks.push({ tone: 'info', text: `${pluralize(openDesks, 'open desk')} to fill` });
  }

  return checks;
}

export function stockStatus(stock: CompanyStockInfo[] | null): { label: string; tone: 'good' | 'warn' | 'info' } | null {
  if (!stock) return null;
  if (stock.length === 0) return { label: 'No products', tone: 'info' };
  if (stock.some((item) => item.inStock <= 0)) return { label: 'Out of stock', tone: 'warn' };
  if (stock.some((item) => item.soldAmount > 0 && item.inStock < item.soldAmount)) return { label: 'Low stock', tone: 'warn' };
  return { label: 'Stock OK', tone: 'good' };
}

/* ---------- Shared labels ---------- */

export const EFFECTIVENESS_PARTS: Array<{
  key: keyof Omit<CompanyEffectiveness, 'total'>;
  label: string;
  short: string;
}> = [
  { key: 'workingStats', label: 'Working stats', short: 'Work' },
  { key: 'settledIn', label: 'Settled in', short: 'Settled' },
  { key: 'book', label: 'Book', short: 'Book' },
  { key: 'merits', label: 'Merits', short: 'Merits' },
  { key: 'directorEducation', label: 'Director education', short: 'Dir. ed' },
  { key: 'management', label: 'Management', short: 'Mgmt' },
  { key: 'wrongGender', label: 'Wrong gender', short: 'Gender' },
  { key: 'addiction', label: 'Addiction', short: 'Addiction' },
  { key: 'inactivity', label: 'Inactivity', short: 'Inactive' },
];

export function employeeAddiction(employee: CompanyEmployeeInfo): number | null {
  return employee.effectiveness ? employee.effectiveness.addiction : null;
}

export function shortDate(timestampSeconds: number): string {
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(
    new Date(timestampSeconds * 1000),
  );
}

export function recapDate(timestampSeconds: number): string {
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  }).format(new Date(timestampSeconds * 1000));
}

export function timeUntil(timestampSeconds: number, nowMs = Date.now()): string {
  const seconds = timestampSeconds - Math.floor(nowMs / 1000);
  if (seconds <= 0) return 'expired';
  if (seconds < 3600) return `in ${Math.max(1, Math.round(seconds / 60))}m`;
  if (seconds < 86_400) return `in ${Math.floor(seconds / 3600)}h`;
  return `in ${Math.floor(seconds / 86_400)}d ${Math.floor((seconds % 86_400) / 3600)}h`;
}

export function fullDate(timestampSeconds: number): string {
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(timestampSeconds * 1000));
}
