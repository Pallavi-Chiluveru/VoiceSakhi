import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, BarChart3, CalendarDays, Loader2, RefreshCw } from 'lucide-react';
import { CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, BarChart, Bar } from 'recharts';
import { getSalesAnalytics } from '../services/api';
import './Sales.css';

const todayString = () => {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  const value = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${value.year}-${value.month}-${value.day}`;
};
const initialEnd = todayString();
const initialStart = `${initialEnd.slice(0, 7)}-01`;
const inr = (value) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(value || 0);

export default function Sales() {
  const [startDate, setStartDate] = useState(initialStart);
  const [endDate, setEndDate] = useState(initialEnd);
  const [period, setPeriod] = useState('daily');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await getSalesAnalytics(startDate, endDate);
      setData(response.data);
    } catch (err) {
      setError(err.message || 'Unable to load sales analytics. Check your connection and try again.');
    } finally { setLoading(false); }
  }, [startDate, endDate]);

  useEffect(() => { load(); }, [load]);

  const totals = data?.totals || {};
  const chartData = period === 'daily' ? data?.daily || [] : period === 'weekly' ? data?.weekly || [] : data?.monthly || [];
  const chartKey = period === 'daily' ? 'date' : period === 'weekly' ? 'week' : 'month';
  const chartLabel = (value) => period === 'daily' ? new Date(`${value}T12:00:00+05:30`).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short' }) : value;

  return (
    <div className="sales-analytics">
      <div className="sales-analytics-heading">
        <div><h2>Sales Analytics</h2><p>Sales are based on SALE transactions. Credit and payment entries are excluded from sales.</p></div>
        <button type="button" className="sales-refresh" onClick={load} disabled={loading} aria-label="Refresh sales analytics"><RefreshCw size={16} className={loading ? 'spin' : ''} /> Refresh</button>
      </div>

      <section className="sales-period-cards" aria-label="Sales totals">
        {[['Today', totals.today], ['This week', totals.week], ['This month', totals.month]].map(([label, value]) => <article className="sales-period-card" key={label}><span>{label}</span><strong>{inr(value)}</strong></article>)}
      </section>

      <section className="sales-stat-grid" aria-label="Selected range sales statistics">
        <article className="sales-stat-card"><span>Total sales</span><strong>{inr(totals.sales)}</strong></article>
        <article className="sales-stat-card"><span>Number of sales</span><strong>{totals.saleCount ?? '—'}</strong></article>
        <article className="sales-stat-card"><span>Average sale</span><strong>{inr(totals.averageSale)}</strong></article>
        <article className="sales-stat-card sales-credit-card"><span>Credit recorded separately</span><strong>{inr(totals.credit)}</strong><small>{totals.creditCount || 0} credit entries · payments excluded</small></article>
      </section>

      <section className="sales-panel">
        <div className="sales-panel-header"><div><h3><BarChart3 size={18} /> Sales overview</h3><p>Actual SALE transaction totals</p></div>
          <div className="sales-range-inputs"><label><span>From</span><input aria-label="Start date" type="date" value={startDate} max={endDate} onChange={(event) => setStartDate(event.target.value)} /></label><label><span>To</span><input aria-label="End date" type="date" value={endDate} min={startDate} max={todayString()} onChange={(event) => setEndDate(event.target.value)} /></label><CalendarDays size={18} /></div>
        </div>
        <div className="sales-chart-tabs" role="tablist" aria-label="Overview interval">{['daily', 'weekly', 'monthly'].map((item) => <button key={item} type="button" role="tab" aria-selected={period === item} className={period === item ? 'selected' : ''} onClick={() => setPeriod(item)}>{item[0].toUpperCase() + item.slice(1)}</button>)}</div>
        {error ? <div className="sales-message sales-error" role="alert"><AlertCircle size={19} /><span>{error}</span><button type="button" onClick={load}>Retry</button></div> : loading ? <div className="sales-message" role="status"><Loader2 size={20} className="spin" /> Loading sales from MongoDB…</div> : chartData.length === 0 ? <div className="sales-empty">No SALE transactions found for this date range.</div> : <div className="sales-chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={chartData} margin={{ top: 12, right: 14, left: 4, bottom: 8 }}><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e8eef7" /><XAxis dataKey={chartKey} tickFormatter={chartLabel} tick={{ fontSize: 12, fill: '#667085' }} axisLine={false} tickLine={false} /><YAxis tickFormatter={(value) => value >= 1000 ? `₹${Math.round(value / 1000)}k` : `₹${value}`} tick={{ fontSize: 12, fill: '#667085' }} axisLine={false} tickLine={false} width={58} /><Tooltip labelFormatter={chartLabel} formatter={(value) => [inr(value), 'Sales']} contentStyle={{ borderRadius: 10, border: '1px solid #e4eaf3' }} /><Bar dataKey="sales" name="Sales" fill="#2563eb" radius={[6, 6, 0, 0]} maxBarSize={44} /></BarChart></ResponsiveContainer></div>}
        <div className="sales-timezone-note">Report dates use Asia/Kolkata (IST).</div>
      </section>
    </div>
  );
}
