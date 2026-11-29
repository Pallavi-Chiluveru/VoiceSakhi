import { useState, useEffect, useCallback } from 'react';
import {
  Search,
  IndianRupee,
  Clock,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Copy,
  CopyCheck,
  RefreshCw,
  ArrowDownLeft,
  Filter,
} from 'lucide-react';
import api, { recordCustomerPayment } from '../services/api';
import './Payments.css';

const STATUS_FILTERS = ['All', 'Pending', 'Partial', 'Paid'];

function formatINR(n) {
  return `₹${Number(n || 0).toLocaleString('en-IN')}`;
}

function formatDate(dateStr) {
  if (!dateStr) return '—';
  return new Date(dateStr).toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

function generateReminderText(customer) {
  const outstanding = customer.outstandingBalance ?? 0;
  const name = customer.name || 'Customer';
  return `Hello ${name}, this is a friendly reminder that ${formatINR(outstanding)} is pending from your previous purchase at our store. Please make the payment when convenient. Thank you! 🙏`;
}

function PaymentSummaryStrip({ summary, loading }) {
  return (
    <div className="pay-summary-strip">
      <div className={`pay-summary-box pay-summary-box--amber ${loading ? 'loading' : ''}`}>
        <span className="pay-summary-icon"><Clock size={20} /></span>
        <div>
          <p className="pay-summary-label">Total Outstanding</p>
          <strong className="pay-summary-value">
            {loading ? '…' : formatINR(summary?.totalOutstanding)}
          </strong>
        </div>
      </div>
      <div className={`pay-summary-box pay-summary-box--green ${loading ? 'loading' : ''}`}>
        <span className="pay-summary-icon"><CheckCircle2 size={20} /></span>
        <div>
          <p className="pay-summary-label">Collected Today</p>
          <strong className="pay-summary-value">
            {loading ? '…' : formatINR(summary?.todayCollected)}
          </strong>
        </div>
      </div>
      <div className={`pay-summary-box pay-summary-box--blue ${loading ? 'loading' : ''}`}>
        <span className="pay-summary-icon"><IndianRupee size={20} /></span>
        <div>
          <p className="pay-summary-label">Total Credit Given</p>
          <strong className="pay-summary-value">
            {loading ? '…' : formatINR(summary?.totalCredit)}
          </strong>
        </div>
      </div>
      <div className={`pay-summary-box pay-summary-box--indigo ${loading ? 'loading' : ''}`}>
        <span className="pay-summary-icon"><ArrowDownLeft size={20} /></span>
        <div>
          <p className="pay-summary-label">Total Recovered</p>
          <strong className="pay-summary-value">
            {loading ? '…' : formatINR(summary?.totalAmountPaid)}
          </strong>
        </div>
      </div>
    </div>
  );
}

function ReminderButton({ customer }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    const text = generateReminderText(customer);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Fallback for browsers without clipboard API
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  };

  return (
    <button
      type="button"
      className={`pay-reminder-btn ${copied ? 'copied' : ''}`}
      onClick={handleCopy}
      title={generateReminderText(customer)}
    >
      {copied ? <CopyCheck size={14} /> : <Copy size={14} />}
      {copied ? 'Copied!' : 'Reminder'}
    </button>
  );
}

function RecordPaymentForm({ customer, onSuccess, onCancel }) {
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const outstanding =
    customer.outstandingBalance ??
    Math.max(0, (customer.totalCredit || 0) - (customer.amountPaid || 0));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    const numericAmount = Number(amount);

    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError('Enter a valid amount greater than ₹0.');
      return;
    }
    if (numericAmount > outstanding) {
      setError(`Amount cannot exceed outstanding balance of ${formatINR(outstanding)}.`);
      return;
    }

    setSubmitting(true);
    try {
      await recordCustomerPayment(customer._id, {
        amount: numericAmount,
        description: description.trim() || undefined,
      });
      onSuccess();
    } catch (err) {
      setError(err.message || 'Failed to record payment.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form className="pay-inline-form" onSubmit={handleSubmit}>
      {error && (
        <div className="pay-form-error">
          <AlertCircle size={14} /> {error}
        </div>
      )}
      <div className="pay-inline-row">
        <input
          type="number"
          min="1"
          max={outstanding}
          step="1"
          placeholder={`Amount (max ${formatINR(outstanding)})`}
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          required
          autoFocus
        />
        <input
          type="text"
          placeholder="Note (e.g. Paid via UPI)"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
        <button type="submit" className="btn-primary" disabled={submitting}>
          {submitting ? <Loader2 size={15} className="pay-spin" /> : 'Save'}
        </button>
        <button type="button" className="pay-cancel-btn" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

export default function Payments({ onDataUpdated }) {
  const [summary, setSummary] = useState(null);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [filterStatus, setFilterStatus] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [payingCustomerId, setPayingCustomerId] = useState(null);
  const [showHistory, setShowHistory] = useState(false);
  const [copiedReminder, setCopiedReminder] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [summaryRes, historyRes] = await Promise.all([
        api.get('/payments/summary'),
        api.get('/payments/history'),
      ]);
      setSummary(summaryRes.data?.data || null);
      setHistory(historyRes.data?.data || []);
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          err.message ||
          'Could not load payment data. Make sure the backend server is running.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handlePaymentSuccess = async () => {
    setPayingCustomerId(null);
    await loadData();
    if (onDataUpdated) onDataUpdated();
  };

  const customers = summary?.customers || [];

  const filteredCustomers = customers.filter((c) => {
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      c.name.toLowerCase().includes(q) ||
      (c.phone && c.phone.includes(q));

    if (!matchesSearch) return false;
    if (filterStatus === 'All') return true;
    if (filterStatus === 'Pending') return c.status === 'pending';
    if (filterStatus === 'Partial') return c.status === 'partial';
    if (filterStatus === 'Paid') return c.status === 'paid';
    return true;
  });

  const statusCounts = {
    All: customers.length,
    Pending: customers.filter((c) => c.status === 'pending').length,
    Partial: customers.filter((c) => c.status === 'partial').length,
    Paid: customers.filter((c) => c.status === 'paid').length,
  };

  return (
    <div className="pay-page">
      <div className="pay-page-header">
        <div>
          <h2 className="card-title">Payment Tracking & Reminders</h2>
          <p className="card-subtitle">
            Customer-wise udhaar balances, repayment history, and reminder generation
          </p>
        </div>
        <button
          type="button"
          className="icon-btn"
          onClick={loadData}
          title="Refresh payment data"
        >
          <RefreshCw size={16} className={loading ? 'pay-spin' : ''} />
        </button>
      </div>

      <PaymentSummaryStrip summary={summary} loading={loading} />

      {error && (
        <div className="pay-error-banner">
          <AlertCircle size={18} />
          <span>{error}</span>
          <button type="button" className="btn-outline-sm" onClick={loadData}>
            Retry
          </button>
        </div>
      )}

      <section className="card">
        <div className="pay-controls">
          <div className="filter-pills" role="group" aria-label="Filter by payment status">
            {STATUS_FILTERS.map((f) => (
              <button
                key={f}
                type="button"
                className={`filter-pill ${filterStatus === f ? 'active' : ''}`}
                onClick={() => setFilterStatus(f)}
              >
                {f}
                <span className="pay-filter-count">{statusCounts[f]}</span>
              </button>
            ))}
          </div>

          <div className="transactions-search-bar pay-search">
            <Search size={16} className="search-icon" />
            <input
              type="text"
              className="search-input"
              placeholder="Search customer by name or phone..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        </div>

        {loading ? (
          <div className="pay-loading">
            <Loader2 size={22} className="pay-spin" />
            <span>Loading customer balances from MongoDB...</span>
          </div>
        ) : filteredCustomers.length === 0 ? (
          <div className="pay-empty">
            <Filter size={26} />
            <p>
              {customers.length === 0
                ? 'No customers found. Add customers in the Customers section.'
                : 'No customers match the selected filter.'}
            </p>
          </div>
        ) : (
          <div className="pay-customer-list">
            {filteredCustomers.map((cust) => {
              const outstanding = cust.outstandingBalance ?? 0;
              const isPayingThis = payingCustomerId === cust._id;

              return (
                <div key={cust._id} className={`pay-customer-row pay-status-${cust.status}`}>
                  <div className="pay-customer-main">
                    <div className="pay-cust-left">
                      <div className="cust-avatar-sm">
                        {cust.name.slice(0, 2).toUpperCase()}
                      </div>
                      <div className="pay-cust-info">
                        <strong>{cust.name}</strong>
                        <span>{cust.phone || 'No phone'}</span>
                      </div>
                    </div>

                    <div className="pay-amounts">
                      <div className="pay-amount-box">
                        <span>Credit Given</span>
                        <strong>{formatINR(cust.totalCredit)}</strong>
                      </div>
                      <div className="pay-amount-box">
                        <span>Amount Paid</span>
                        <strong className="text-success">{formatINR(cust.amountPaid)}</strong>
                      </div>
                      <div className="pay-amount-box">
                        <span>Outstanding</span>
                        <strong className={outstanding > 0 ? 'text-warning' : 'text-success'}>
                          {formatINR(outstanding)}
                        </strong>
                      </div>
                    </div>

                    <div className="pay-cust-actions">
                      <span className={`pay-status-badge pay-status-badge--${cust.status}`}>
                        {cust.status === 'pending' && <Clock size={12} />}
                        {cust.status === 'partial' && <IndianRupee size={12} />}
                        {cust.status === 'paid' && <CheckCircle2 size={12} />}
                        {cust.status.charAt(0).toUpperCase() + cust.status.slice(1)}
                      </span>

                      {outstanding > 0 && (
                        <>
                          <button
                            type="button"
                            className="btn-primary-sm"
                            onClick={() =>
                              setPayingCustomerId(isPayingThis ? null : cust._id)
                            }
                          >
                            <IndianRupee size={13} />
                            {isPayingThis ? 'Close' : 'Record Payment'}
                          </button>
                          <ReminderButton
                            customer={cust}
                            onCopied={() => setCopiedReminder(cust._id)}
                            isCopied={copiedReminder === cust._id}
                          />
                        </>
                      )}
                    </div>
                  </div>

                  {isPayingThis && (
                    <RecordPaymentForm
                      customer={cust}
                      onSuccess={handlePaymentSuccess}
                      onCancel={() => setPayingCustomerId(null)}
                    />
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Payment History */}
      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Payment History</h2>
            <p className="card-subtitle">
              {history.length} repayment{history.length !== 1 ? 's' : ''} recorded
            </p>
          </div>
          <button
            type="button"
            className="link-btn"
            onClick={() => setShowHistory((p) => !p)}
          >
            {showHistory ? 'Hide' : 'Show'} history
          </button>
        </div>

        {showHistory && (
          history.length === 0 ? (
            <p className="pay-no-history">No payments recorded yet.</p>
          ) : (
            <div className="table-responsive">
              <table className="transactions-table">
                <thead>
                  <tr>
                    <th>Customer</th>
                    <th>Description</th>
                    <th>Date & Time</th>
                    <th>Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {history.map((p) => (
                    <tr key={p._id}>
                      <td>
                        <div className="txn-customer">
                          {p.customer?.name || 'Unknown'}
                        </div>
                        <div className="txn-items">
                          {p.customer?.phone || ''}
                        </div>
                      </td>
                      <td>{p.description}</td>
                      <td className="txn-time">{formatDate(p.transactionDate)}</td>
                      <td>
                        <span className="txn-amount text-success">
                          {formatINR(p.amount)}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        )}
      </section>
    </div>
  );
}
