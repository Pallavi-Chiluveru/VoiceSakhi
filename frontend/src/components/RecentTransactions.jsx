import { useState } from 'react';
import { Search, CheckCircle2, Clock, ArrowUpRight } from 'lucide-react';
import { formatINR } from '../data/sampleData';

export default function RecentTransactions({
  transactions,
  title = 'Recent Transactions',
  limit,
  onViewAll,
  onMarkPaid,
}) {
  const [filter, setFilter] = useState('All');
  const [search, setSearch] = useState('');

  const filtered = transactions.filter((txn) => {
    const matchesStatus = filter === 'All' || txn.status === filter;
    const query = search.trim().toLowerCase();
    const matchesQuery =
      !query ||
      txn.customer.toLowerCase().includes(query) ||
      txn.items.toLowerCase().includes(query) ||
      txn.id.toLowerCase().includes(query);
    return matchesStatus && matchesQuery;
  });

  const visibleTransactions = limit ? filtered.slice(0, limit) : filtered;

  return (
    <section className="card transactions-card">
      <div className="card-header">
        <div>
          <h2 className="card-title">{title}</h2>
          <p className="card-subtitle">
            {filtered.length} {filtered.length === 1 ? 'entry' : 'entries'} shown
          </p>
        </div>

        <div className="transactions-controls">
          <div className="filter-pills" role="group" aria-label="Filter transactions">
            {['All', 'Paid', 'Pending'].map((status) => (
              <button
                key={status}
                type="button"
                className={`filter-pill ${filter === status ? 'active' : ''}`}
                onClick={() => setFilter(status)}
              >
                {status}
              </button>
            ))}
          </div>

          {onViewAll && (
            <button type="button" className="link-btn" onClick={onViewAll}>
              View all <ArrowUpRight size={15} />
            </button>
          )}
        </div>
      </div>

      <div className="transactions-search-bar">
        <Search size={16} className="search-icon" aria-hidden="true" />
        <input
          type="text"
          className="search-input"
          placeholder="Search customer, item, or ID..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Search transactions"
        />
      </div>

      <div className="table-responsive">
        <table className="transactions-table">
          <thead>
            <tr>
              <th>Customer & Items</th>
              <th>Method</th>
              <th>Time</th>
              <th>Amount</th>
              <th>Status</th>
              {onMarkPaid && <th>Action</th>}
            </tr>
          </thead>
          <tbody>
            {visibleTransactions.length === 0 ? (
              <tr>
                <td colSpan={onMarkPaid ? 6 : 5} className="empty-state">
                  No matching transactions found.
                </td>
              </tr>
            ) : (
              visibleTransactions.map((txn) => (
                <tr key={txn._id || txn.id}>
                  <td>
                    <div className="txn-customer">{txn.customer}</div>
                    <div className="txn-items">
                      {txn.id} · {txn.items}
                    </div>
                  </td>
                  <td>
                    <span className={`method-badge method-${txn.method.toLowerCase()}`}>
                      {txn.method}
                    </span>
                  </td>
                  <td className="txn-time">
                    {txn.date}, {txn.time}
                  </td>
                  <td className="txn-amount">{formatINR(txn.amount)}</td>
                  <td>
                    <span
                      className={`status-badge status-${txn.status.toLowerCase()}`}
                    >
                      {txn.status === 'Paid' ? (
                        <CheckCircle2 size={13} />
                      ) : (
                        <Clock size={13} />
                      )}
                      {txn.status}
                    </span>
                  </td>
                  {onMarkPaid && (
                    <td>
                      {txn.status === 'Pending' ? (
                        <button
                          type="button"
                          className="btn-outline-sm"
                          onClick={() => onMarkPaid(txn.id)}
                        >
                          Mark Paid
                        </button>
                      ) : (
                        <span className="muted-dash">—</span>
                      )}
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
