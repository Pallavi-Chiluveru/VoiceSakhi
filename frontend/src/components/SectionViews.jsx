import { useRef, useState } from 'react';
import {
  PlusCircle,
  IndianRupee,
  Clock,
  UserCheck,
  Loader2,
  AlertCircle,
  ArrowRight,
} from 'lucide-react';
import { formatINR } from '../data/sampleData';
import { createTransaction } from '../services/api';
import RecentTransactions from './RecentTransactions';
import VoiceAssistant from './VoiceAssistant';

export function SalesView({ transactions, onTransactionSaved }) {
  const [customer, setCustomer] = useState('');
  const [items, setItems] = useState('');
  const [amount, setAmount] = useState('');
  const [type, setType] = useState('SALE');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const submissionKey = useRef('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    const numericAmount = Number(amount);
    if (!numericAmount || numericAmount <= 0) return;

    setSubmitting(true);
    setError('');
    if (!submissionKey.current) submissionKey.current = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`;
    try {
      await createTransaction({
        type,
        amount: numericAmount,
        description: items.trim() || 'General Store Items',
        customerName: customer.trim() || undefined,
        confirmed: true,
      }, submissionKey.current);

      submissionKey.current = '';
      setCustomer('');
      setItems('');
      setAmount('');
      setType('SALE');
      if (onTransactionSaved) {
        await onTransactionSaved();
      }
    } catch (err) {
      setError(err.message || 'Failed to record sale.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="section-stack">
      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Quick Sale Entry</h2>
            <p className="card-subtitle">
              Add a manual bill or use Voice Assistant for hands-free entry
            </p>
          </div>
        </div>

        {error && (
          <div className="dashboard-error-banner" role="alert">
            <div className="dashboard-error-left">
              <AlertCircle size={17} />
              <span>{error}</span>
            </div>
          </div>
        )}

        <form className="quick-sale-form" onSubmit={handleSubmit}>
          <div className="form-field">
            <label htmlFor="sale-customer">Customer Name (Optional)</label>
            <input
              id="sale-customer"
              type="text"
              placeholder="e.g. Ramesh Gupta"
              value={customer}
              onChange={(e) => setCustomer(e.target.value)}
            />
          </div>

          <div className="form-field">
            <label htmlFor="sale-items">Description / Items *</label>
            <input
              id="sale-items"
              type="text"
              placeholder="e.g. Rice 5kg, Oil 1L"
              value={items}
              onChange={(e) => setItems(e.target.value)}
              required
            />
          </div>

          <div className="form-field">
            <label htmlFor="sale-amount">Amount (₹) *</label>
            <input
              id="sale-amount"
              type="number"
              min="1"
              placeholder="450"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
            />
          </div>

          <div className="form-field">
            <label htmlFor="sale-method">Transaction Type</label>
            <select
              id="sale-method"
              value={type}
              onChange={(e) => setType(e.target.value)}
            >
              <option value="SALE">Sale (Paid)</option>
              <option value="CREDIT">Credit (Udhar)</option>
            </select>
          </div>

          <div className="form-actions">
            <button type="submit" className="btn-primary" disabled={submitting}>
              {submitting ? (
                <>
                  <Loader2 size={16} className="spin" />
                  Saving...
                </>
              ) : (
                <>
                  <PlusCircle size={17} />
                  Record Entry
                </>
              )}
            </button>
          </div>
        </form>
      </section>

      <RecentTransactions
        transactions={transactions}
        title="Sales & Credit Register"
      />
    </div>
  );
}

export function PaymentsView({ transactions, onOpenCustomers }) {
  const pendingTxns = transactions.filter((t) => t.status === 'Pending');
  const totalPending = pendingTxns.reduce((sum, t) => sum + t.amount, 0);

  return (
    <div className="section-stack">
      <div className="payments-banner">
        <div className="payments-banner-info">
          <div className="payments-banner-icon">
            <Clock size={22} />
          </div>
          <div>
            <h3>Pending Udhaar Overview</h3>
            <p>
              {pendingTxns.length} credit{' '}
              {pendingTxns.length === 1 ? 'entry' : 'entries'} totaling{' '}
              <strong>{formatINR(totalPending)}</strong>
            </p>
          </div>
        </div>

        <button
          type="button"
          className="btn-primary"
          onClick={onOpenCustomers}
        >
          Manage & Record Repayments
          <ArrowRight size={16} />
        </button>
      </div>

      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Credit (Udhaar) Transactions</h2>
            <p className="card-subtitle">
              Open Customers to record repayments and settle balances
            </p>
          </div>
        </div>

        {pendingTxns.length === 0 ? (
          <div className="empty-state-box">
            <UserCheck size={28} />
            <p>No credit transactions recorded yet.</p>
          </div>
        ) : (
          <div className="pending-list">
            {pendingTxns.map((txn) => (
              <div key={txn._id || txn.id} className="pending-item">
                <div>
                  <div className="pending-customer">{txn.customer}</div>
                  <div className="pending-meta">
                    {txn.id} · {txn.items} · {txn.date}, {txn.time}
                  </div>
                </div>
                <div className="pending-actions">
                  <strong className="pending-amount">{formatINR(txn.amount)}</strong>
                  <span className="payments-banner-pill">
                    <IndianRupee size={13} />
                    Udhar
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export function VoiceAssistantView({
  selectedLanguage,
  onTransactionSaved,
  metrics,
  transactions,
}) {
  return (
    <div className="voice-view-grid">
      <VoiceAssistant
        selectedLanguage={selectedLanguage}
        onTransactionSaved={onTransactionSaved}
        metrics={metrics}
        transactions={transactions}
      />
      <RecentTransactions
        transactions={transactions}
        title="Voice & Recent Activity"
        limit={5}
      />
    </div>
  );
}
