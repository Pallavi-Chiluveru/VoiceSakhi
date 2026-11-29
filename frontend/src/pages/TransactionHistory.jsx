import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, ChevronLeft, ChevronRight, Eye, Loader2, RefreshCw, Search, X } from 'lucide-react';
import { getTransactions } from '../services/api';
import './TransactionHistory.css';

const inr = (value) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(Number(value) || 0);
const localDate = (value) => {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(value));
  const result = Object.fromEntries(parts.map(({ type, value: part }) => [type, part]));
  return `${result.year}-${result.month}-${result.day}`;
};
const formatDateTime = (value) => new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
const PAGE_SIZE = 10;

export default function TransactionHistory() {
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [type, setType] = useState('ALL');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState(null);

  const loadTransactions = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await getTransactions();
      setTransactions(Array.isArray(response?.data) ? response.data : []);
    } catch (err) {
      setError(err.message || 'Unable to load transaction history. Check your connection and try again.');
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { loadTransactions(); }, [loadTransactions]);

  const filtered = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return transactions.filter((transaction) => {
      const customerName = transaction.customer?.name || 'Walk-in Customer';
      const description = transaction.description || '';
      const date = localDate(transaction.transactionDate || transaction.createdAt);
      return (!query || customerName.toLocaleLowerCase().includes(query) || description.toLocaleLowerCase().includes(query))
        && (type === 'ALL' || transaction.type === type)
        && (!startDate || date >= startDate)
        && (!endDate || date <= endDate);
    }).sort((a, b) => {
      if (sort === 'amount-high') return Number(b.amount) - Number(a.amount);
      if (sort === 'amount-low') return Number(a.amount) - Number(b.amount);
      const delta = new Date(a.transactionDate || a.createdAt) - new Date(b.transactionDate || b.createdAt);
      return sort === 'oldest' ? delta : -delta;
    });
  }, [transactions, search, type, startDate, endDate, sort]);

  useEffect(() => { setPage(1); }, [search, type, startDate, endDate, sort]);
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const pageRows = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const clearFilters = () => { setSearch(''); setType('ALL'); setStartDate(''); setEndDate(''); setSort('newest'); };

  return (
    <section className="history-page">
      <div className="history-heading"><div><h2>Transaction History</h2><p>Search and review sales, credit entries, and payments recorded in your register.</p></div><button type="button" className="history-refresh" onClick={loadTransactions} disabled={loading}><RefreshCw size={16} className={loading ? 'spin' : ''} /> Refresh</button></div>

      <div className="history-filters">
        <label className="history-search"><Search size={17} aria-hidden="true" /><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search customer or description" aria-label="Search customer name or description" /></label>
        <label><span>Type</span><select value={type} onChange={(event) => setType(event.target.value)}><option value="ALL">All types</option><option value="SALE">SALE</option><option value="CREDIT">CREDIT</option><option value="PAYMENT">PAYMENT</option></select></label>
        <label><span>From date</span><input type="date" value={startDate} max={endDate || undefined} onChange={(event) => setStartDate(event.target.value)} /></label>
        <label><span>To date</span><input type="date" value={endDate} min={startDate || undefined} onChange={(event) => setEndDate(event.target.value)} /></label>
        <label><span>Sort by</span><select value={sort} onChange={(event) => setSort(event.target.value)}><option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="amount-high">Amount: high to low</option><option value="amount-low">Amount: low to high</option></select></label>
        <button type="button" className="history-clear" onClick={clearFilters}>Clear filters</button>
      </div>

      <div className="history-results-line"><span>{filtered.length} {filtered.length === 1 ? 'transaction' : 'transactions'}</span><span>Dates shown in Asia/Kolkata</span></div>
      {error && <div className="history-message history-error" role="alert"><AlertCircle size={19} /><span>{error}</span><button type="button" onClick={loadTransactions}>Retry</button></div>}
      {loading && <div className="history-message" role="status"><Loader2 size={20} className="spin" /> Loading transactions from MongoDB…</div>}
      {!loading && !error && <>
        <div className="history-table-wrap"><table className="history-table"><thead><tr><th>Type</th><th>Customer</th><th>Description</th><th>Date &amp; time</th><th className="history-amount-col">Amount</th><th><span className="sr-only">Details</span></th></tr></thead><tbody>
          {pageRows.length === 0 ? <tr><td colSpan="6" className="history-empty">No transactions match these filters.</td></tr> : pageRows.map((transaction) => <tr key={transaction._id}><td><span className={`history-type history-type-${String(transaction.type).toLowerCase()}`}>{transaction.type}</span></td><td className="history-customer">{transaction.customer?.name || 'Walk-in Customer'}</td><td className="history-description">{transaction.description || '—'}</td><td className="history-date">{formatDateTime(transaction.transactionDate || transaction.createdAt)}</td><td className="history-amount-col history-amount">{inr(transaction.amount)}</td><td><button className="history-details-button" type="button" onClick={() => setSelected(transaction)} aria-label={`View ${transaction.type} details`}><Eye size={17} /><span>Details</span></button></td></tr>)}
        </tbody></table></div>
        <div className="history-pagination"><span>Page {page} of {pageCount}</span><div><button type="button" aria-label="Previous page" onClick={() => setPage((value) => Math.max(1, value - 1))} disabled={page <= 1}><ChevronLeft size={17} /> Previous</button><button type="button" aria-label="Next page" onClick={() => setPage((value) => Math.min(pageCount, value + 1))} disabled={page >= pageCount}>Next <ChevronRight size={17} /></button></div></div>
      </>}

      {selected && <div className="history-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelected(null); }}><section className="history-modal" role="dialog" aria-modal="true" aria-labelledby="history-modal-title"><div className="history-modal-heading"><div><h3 id="history-modal-title">Transaction details</h3><span className={`history-type history-type-${String(selected.type).toLowerCase()}`}>{selected.type}</span></div><button type="button" className="history-modal-close" aria-label="Close transaction details" onClick={() => setSelected(null)}><X size={19} /></button></div><dl className="history-detail-list"><div><dt>Amount</dt><dd>{inr(selected.amount)}</dd></div><div><dt>Customer</dt><dd>{selected.customer?.name || 'Walk-in Customer'}</dd></div><div><dt>Description</dt><dd>{selected.description || '—'}</dd></div><div><dt>Date &amp; time (IST)</dt><dd>{formatDateTime(selected.transactionDate || selected.createdAt)}</dd></div><div><dt>Transaction ID</dt><dd className="history-id">{selected._id}</dd></div>{selected.customer?.phone && <div><dt>Customer phone</dt><dd>{selected.customer.phone}</dd></div>}</dl><button type="button" className="history-modal-done" onClick={() => setSelected(null)}>Done</button></section></div>}
    </section>
  );
}
