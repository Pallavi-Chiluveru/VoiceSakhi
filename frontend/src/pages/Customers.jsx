import { useState, useEffect, useCallback } from 'react';
import {
  Search,
  UserPlus,
  Eye,
  IndianRupee,
  Phone,
  X,
  Loader2,
  AlertCircle,
  CheckCircle2,
  ArrowDownLeft,
  ArrowUpRight,
} from 'lucide-react';
import {
  getCustomers,
  createCustomer,
  getCustomerById,
  getCustomerTransactions,
  recordCustomerPayment,
} from '../services/api';
import { formatINR } from '../data/sampleData';
import './Customers.css';

export default function Customers({ onDataUpdated }) {
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // Add Customer form state
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newCredit, setNewCredit] = useState('');
  const [submittingCustomer, setSubmittingCustomer] = useState(false);
  const [formFeedback, setFormFeedback] = useState('');

  // Customer Details & Payment modal/panel state
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [customerTxns, setCustomerTxns] = useState([]);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [detailsError, setDetailsError] = useState('');

  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentNote, setPaymentNote] = useState('');
  const [submittingPayment, setSubmittingPayment] = useState(false);
  const [paymentSuccess, setPaymentSuccess] = useState('');
  const [paymentError, setPaymentError] = useState('');

  const loadCustomers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await getCustomers();
      setCustomers(res.data || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCustomers();
  }, [loadCustomers]);

  const handleAddCustomer = async (e) => {
    e.preventDefault();
    if (!newName.trim()) return;

    setSubmittingCustomer(true);
    setFormFeedback('');
    setError('');
    try {
      await createCustomer({
        name: newName.trim(),
        phone: newPhone.trim(),
        totalCredit: newCredit ? Number(newCredit) : 0,
      });
      setNewName('');
      setNewPhone('');
      setNewCredit('');
      setShowAddForm(false);
      setFormFeedback('Customer added successfully.');
      await loadCustomers();
      if (onDataUpdated) onDataUpdated();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmittingCustomer(false);
    }
  };

  const handleViewDetails = async (customer) => {
    setSelectedCustomer(customer);
    setDetailsLoading(true);
    setDetailsError('');
    setPaymentAmount('');
    setPaymentNote('');
    setPaymentSuccess('');
    setPaymentError('');

    try {
      const [custRes, txnsRes] = await Promise.all([
        getCustomerById(customer._id),
        getCustomerTransactions(customer._id),
      ]);
      setSelectedCustomer(custRes.data);
      setCustomerTxns(txnsRes.data || []);
    } catch (err) {
      setDetailsError(err.message);
    } finally {
      setDetailsLoading(false);
    }
  };

  const handleRecordPayment = async (e) => {
    e.preventDefault();
    if (!selectedCustomer) return;

    const amountNum = Number(paymentAmount);
    const outstanding =
      selectedCustomer.outstandingBalance ??
      Math.max(0, (selectedCustomer.totalCredit || 0) - (selectedCustomer.amountPaid || 0));

    if (!Number.isFinite(amountNum) || amountNum <= 0) {
      setPaymentError('Please enter a valid positive payment amount.');
      return;
    }

    if (amountNum > outstanding) {
      setPaymentError(
        `Payment cannot exceed the outstanding balance of ${formatINR(outstanding)}.`
      );
      return;
    }

    setSubmittingPayment(true);
    setPaymentError('');
    setPaymentSuccess('');

    try {
      const res = await recordCustomerPayment(selectedCustomer._id, {
        amount: amountNum,
        description: paymentNote.trim() || undefined,
      });
      const updatedCustomer = res.data?.customer;
      if (updatedCustomer) {
        setSelectedCustomer(updatedCustomer);
      }
      const txnsRes = await getCustomerTransactions(selectedCustomer._id);
      setCustomerTxns(txnsRes.data || []);
      setPaymentAmount('');
      setPaymentNote('');
      setPaymentSuccess(`Recorded payment of ${formatINR(amountNum)}.`);
      await loadCustomers();
      if (onDataUpdated) onDataUpdated();
    } catch (err) {
      setPaymentError(err.message);
    } finally {
      setSubmittingPayment(false);
    }
  };

  const filteredCustomers = customers.filter((c) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      c.name.toLowerCase().includes(q) ||
      (c.phone && c.phone.toLowerCase().includes(q))
    );
  });

  return (
    <div className="customers-page">
      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Customers & Udhaar Ledger</h2>
            <p className="card-subtitle">
              Track customer credit, repayments, and outstanding balances in real time
            </p>
          </div>

          <button
            type="button"
            className="btn-primary"
            onClick={() => {
              setShowAddForm((prev) => !prev);
              setFormFeedback('');
            }}
          >
            <UserPlus size={17} />
            {showAddForm ? 'Close Form' : 'Add Customer'}
          </button>
        </div>

        {formFeedback && (
          <div className="cust-alert cust-alert--success" role="status">
            <CheckCircle2 size={17} />
            <span>{formFeedback}</span>
          </div>
        )}

        {error && (
          <div className="cust-alert cust-alert--error" role="alert">
            <AlertCircle size={17} />
            <span>{error}</span>
          </div>
        )}

        {showAddForm && (
          <form className="cust-add-form" onSubmit={handleAddCustomer}>
            <div className="form-field">
              <label htmlFor="cust-name">Customer Name *</label>
              <input
                id="cust-name"
                type="text"
                placeholder="e.g. Ravi Kumar"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                required
              />
            </div>

            <div className="form-field">
              <label htmlFor="cust-phone">Phone Number</label>
              <input
                id="cust-phone"
                type="tel"
                placeholder="e.g. +91 98765 43210"
                value={newPhone}
                onChange={(e) => setNewPhone(e.target.value)}
              />
            </div>

            <div className="form-field">
              <label htmlFor="cust-credit">Opening Credit (₹)</label>
              <input
                id="cust-credit"
                type="number"
                min="0"
                placeholder="0"
                value={newCredit}
                onChange={(e) => setNewCredit(e.target.value)}
              />
            </div>

            <div className="cust-form-actions">
              <button
                type="submit"
                className="btn-primary"
                disabled={submittingCustomer}
              >
                {submittingCustomer ? (
                  <>
                    <Loader2 size={16} className="spin" />
                    Saving...
                  </>
                ) : (
                  'Save Customer'
                )}
              </button>
            </div>
          </form>
        )}

        <div className="transactions-search-bar">
          <Search size={16} className="search-icon" aria-hidden="true" />
          <input
            type="text"
            className="search-input"
            placeholder="Search customers by name or phone..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="Search customers"
          />
        </div>

        {loading ? (
          <div className="cust-loading">
            <Loader2 size={24} className="spin" />
            <span>Loading customers from database...</span>
          </div>
        ) : (
          <div className="table-responsive">
            <table className="transactions-table cust-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Phone</th>
                  <th>Total Credit</th>
                  <th>Amount Paid</th>
                  <th>Outstanding Balance</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredCustomers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="empty-state">
                      {customers.length === 0
                        ? 'No customers yet. Click "Add Customer" or record a CREDIT via VoiceSakhi.'
                        : 'No customers match your search.'}
                    </td>
                  </tr>
                ) : (
                  filteredCustomers.map((cust) => {
                    const totalCredit = cust.totalCredit || 0;
                    const amountPaid = cust.amountPaid || 0;
                    const outstanding =
                      cust.outstandingBalance ?? Math.max(0, totalCredit - amountPaid);

                    return (
                      <tr key={cust._id}>
                        <td>
                          <div className="cust-name-cell">
                            <span className="cust-avatar-sm">
                              {cust.name.slice(0, 2).toUpperCase()}
                            </span>
                            <strong>{cust.name}</strong>
                          </div>
                        </td>
                        <td className="cust-phone-cell">
                          {cust.phone ? (
                            <span className="cust-phone-inline">
                              <Phone size={13} />
                              {cust.phone}
                            </span>
                          ) : (
                            <span className="muted-dash">—</span>
                          )}
                        </td>
                        <td>{formatINR(totalCredit)}</td>
                        <td className="text-success">{formatINR(amountPaid)}</td>
                        <td>
                          <span
                            className={`cust-balance-badge ${
                              outstanding > 0 ? 'due' : 'clear'
                            }`}
                          >
                            {formatINR(outstanding)}
                          </span>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="btn-outline-sm"
                            onClick={() => handleViewDetails(cust)}
                          >
                            <Eye size={14} />
                            View Details
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Customer Details & Record Payment Drawer/Modal */}
      {selectedCustomer && (
        <div
          className="cust-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`Details for ${selectedCustomer.name}`}
        >
          <div className="cust-modal">
            <div className="cust-modal-header">
              <div>
                <h3>{selectedCustomer.name}</h3>
                <p>{selectedCustomer.phone || 'No phone number added'}</p>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setSelectedCustomer(null)}
                aria-label="Close customer details"
              >
                <X size={18} />
              </button>
            </div>

            {detailsError && (
              <div className="cust-alert cust-alert--error">
                <AlertCircle size={16} />
                <span>{detailsError}</span>
              </div>
            )}

            <div className="cust-summary-strip">
              <div className="cust-summary-box">
                <span>Total Credit</span>
                <strong>{formatINR(selectedCustomer.totalCredit || 0)}</strong>
              </div>
              <div className="cust-summary-box">
                <span>Amount Paid</span>
                <strong className="text-success">
                  {formatINR(selectedCustomer.amountPaid || 0)}
                </strong>
              </div>
              <div className="cust-summary-box">
                <span>Outstanding</span>
                <strong className="text-warning">
                  {formatINR(
                    selectedCustomer.outstandingBalance ??
                      Math.max(
                        0,
                        (selectedCustomer.totalCredit || 0) -
                          (selectedCustomer.amountPaid || 0)
                      )
                  )}
                </strong>
              </div>
            </div>

            {/* Record Payment Form */}
            <form className="cust-payment-form" onSubmit={handleRecordPayment}>
              <h4>
                <IndianRupee size={16} />
                Record Payment
              </h4>

              {paymentError && (
                <div className="cust-alert cust-alert--error">
                  <AlertCircle size={15} />
                  <span>{paymentError}</span>
                </div>
              )}

              {paymentSuccess && (
                <div className="cust-alert cust-alert--success">
                  <CheckCircle2 size={15} />
                  <span>{paymentSuccess}</span>
                </div>
              )}

              <div className="cust-payment-row">
                <input
                  type="number"
                  min="1"
                  placeholder="Amount (₹)"
                  value={paymentAmount}
                  onChange={(e) => setPaymentAmount(e.target.value)}
                  required
                />
                <input
                  type="text"
                  placeholder="Note (optional, e.g. Paid via UPI)"
                  value={paymentNote}
                  onChange={(e) => setPaymentNote(e.target.value)}
                />
                <button
                  type="submit"
                  className="btn-primary"
                  disabled={
                    submittingPayment ||
                    (selectedCustomer.outstandingBalance ??
                      Math.max(
                        0,
                        (selectedCustomer.totalCredit || 0) -
                          (selectedCustomer.amountPaid || 0)
                      )) === 0
                  }
                >
                  {submittingPayment ? (
                    <>
                      <Loader2 size={15} className="spin" />
                      Saving...
                    </>
                  ) : (
                    'Record Payment'
                  )}
                </button>
              </div>
            </form>

            {/* Individual Transaction History */}
            <div className="cust-history-section">
              <h4>Transaction History</h4>
              {detailsLoading ? (
                <div className="cust-loading">
                  <Loader2 size={20} className="spin" />
                  <span>Loading transactions...</span>
                </div>
              ) : customerTxns.length === 0 ? (
                <p className="cust-empty-txns">
                  No transactions recorded for this customer yet.
                </p>
              ) : (
                <ul className="cust-txn-list">
                  {customerTxns.map((txn) => {
                    const isPayment = txn.type === 'PAYMENT';
                    return (
                      <li key={txn._id} className="cust-txn-item">
                        <div className="cust-txn-left">
                          <span
                            className={`cust-txn-icon ${
                              isPayment ? 'payment' : 'credit'
                            }`}
                          >
                            {isPayment ? (
                              <ArrowDownLeft size={15} />
                            ) : (
                              <ArrowUpRight size={15} />
                            )}
                          </span>
                          <div>
                            <strong>{txn.description}</strong>
                            <span>
                              {txn.type} ·{' '}
                              {new Date(txn.transactionDate).toLocaleString('en-IN', {
                                dateStyle: 'medium',
                                timeStyle: 'short',
                              })}
                            </span>
                          </div>
                        </div>
                        <strong
                          className={`cust-txn-amount ${
                            isPayment ? 'text-success' : 'text-warning'
                          }`}
                        >
                          {isPayment ? '-' : '+'}
                          {formatINR(txn.amount)}
                        </strong>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
