import { useState, useEffect, useCallback } from 'react';
import {
  IndianRupee,
  Clock,
  Users,
  Receipt,
  Calendar,
  AlertCircle,
  RefreshCw,
  Loader2,
} from 'lucide-react';
import Navbar from './components/Navbar';
import Sidebar from './components/Sidebar';
import SummaryCard from './components/SummaryCard';
import VoiceAssistant from './components/VoiceAssistant';
import RecentTransactions from './components/RecentTransactions';
import Customers from './pages/Customers';
import Payments from './pages/Payments';
import SalesAnalytics from './pages/Sales';
import TransactionHistory from './pages/TransactionHistory';
import Inventory from './pages/Inventory';
import {
  SalesView,
  VoiceAssistantView,
} from './components/SectionViews';
import { NAV_ITEMS } from './data/navigation';
import { formatINR } from './data/sampleData';
import {
  getDashboardSummary,
  getTransactions,
  getProductSummary,
} from './services/api';
import './App.css';

function mapBackendTransaction(txn) {
  const dateObj = new Date(txn.transactionDate || txn.createdAt || Date.now());
  const isToday = dateObj.toDateString() === new Date().toDateString();

  return {
    id: txn._id ? txn._id.slice(-6).toUpperCase() : 'TXN',
    _id: txn._id,
    customer: txn.customer?.name || 'Walk-in Customer',
    items: txn.description || 'Shop Transaction',
    amount: txn.amount || 0,
    method: txn.type === 'CREDIT' ? 'Udhar' : txn.type === 'PAYMENT' ? 'Payment' : 'Sale',
    status: txn.type === 'CREDIT' ? 'Pending' : 'Paid',
    type: txn.type,
    time: dateObj.toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }),
    date: isToday
      ? 'Today'
      : dateObj.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }),
  };
}

export default function App() {
  const [activeTab, setActiveTab] = useState('overview');
  const [selectedLanguage, setSelectedLanguage] = useState(() => localStorage.getItem('voicesakhi-language') || 'en');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [metrics, setMetrics] = useState({
    todaysSales: 0,
    pendingPayments: 0,
    totalCustomers: 0,
    transactionsCount: 0,
  });
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState('');
  const [inventorySummary, setInventorySummary] = useState({ totalProducts: 0, lowStockProducts: 0 });

  useEffect(() => {
    const handleVoiceLanguageChange = (event) => setSelectedLanguage(event.detail);
    window.addEventListener('voicesakhi-language-change', handleVoiceLanguageChange);
    return () => window.removeEventListener('voicesakhi-language-change', handleVoiceLanguageChange);
  }, []);

  useEffect(() => {
    localStorage.setItem('voicesakhi-language', selectedLanguage);
  }, [selectedLanguage]);

  useEffect(() => {
    const handleOpenTab = (event) => setActiveTab(event.detail);
    window.addEventListener('voicesakhi-open-tab', handleOpenTab);
    return () => window.removeEventListener('voicesakhi-open-tab', handleOpenTab);
  }, []);

  const refreshDashboard = useCallback(async () => {
    setLoading(true);
    setApiError('');
    try {
      const [summaryRes, txnsRes, inventoryRes] = await Promise.all([
        getDashboardSummary(),
        getTransactions(),
        getProductSummary(),
      ]);

      const summary = summaryRes?.data || {};
      setMetrics({
        todaysSales: summary.todaySales || 0,
        pendingPayments: summary.outstandingCredit || 0,
        totalCustomers: summary.totalCustomers || 0,
        transactionsCount: summary.todayTransactionCount || 0,
      });

      const list = Array.isArray(txnsRes?.data)
        ? txnsRes.data.map(mapBackendTransaction)
        : [];
      setTransactions(list);
      setInventorySummary(inventoryRes?.data || { totalProducts: 0, lowStockProducts: 0 });
    } catch (err) {
      setApiError(
        err.message || 'Unable to connect to the backend. Check the configured API URL and backend health.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshInventory = useCallback(async () => {
    try {
      const response = await getProductSummary();
      setInventorySummary(response?.data || { totalProducts: 0, lowStockProducts: 0 });
    } catch (error) {
      setApiError(error.message || 'Unable to refresh inventory summary.');
    }
  }, []);

  useEffect(() => {
    refreshDashboard();
  }, [refreshDashboard]);

  const currentNav = NAV_ITEMS.find((item) => item.id === activeTab) || NAV_ITEMS[0];

  return (
    <div className="app-shell">
      <Navbar
        selectedLanguage={selectedLanguage}
        onLanguageChange={setSelectedLanguage}
        onToggleSidebar={() => setSidebarOpen((prev) => !prev)}
        onOpenVoice={() => { setActiveTab('voice-assistant'); setSidebarOpen(false); }}
        lowStockCount={inventorySummary.lowStockProducts}
      />

      <div className="app-body">
        <Sidebar
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          isOpen={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
        />

        <main className="main-content">
          <div className="page-header">
            <div>
              <h1 className="page-title">{currentNav.label}</h1>
              <p className="page-subtitle">
                Welcome back, Anil! Here is how Sharma Kirana Store is performing today.
              </p>
            </div>

            <div className="header-actions">
              <div className="date-pill">
                <Calendar size={15} />
                <span>Today · Live Register</span>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={refreshDashboard}
                title="Refresh dashboard data"
                aria-label="Refresh dashboard data"
              >
                <RefreshCw size={16} className={loading ? 'spin' : ''} />
              </button>
            </div>
          </div>

          {apiError && (
            <div className="dashboard-error-banner" role="alert">
              <div className="dashboard-error-left">
                <AlertCircle size={18} />
                <span>{apiError}</span>
              </div>
              <button
                type="button"
                className="btn-outline-sm"
                onClick={refreshDashboard}
              >
                Retry
              </button>
            </div>
          )}

          {loading && transactions.length === 0 && (
            <div className="dashboard-loading-bar" role="status">
              <Loader2 size={17} className="spin" />
              <span>Loading live shop data from MongoDB...</span>
            </div>
          )}

          {activeTab === 'overview' && (
            <>
              <section className="summary-grid" aria-label="Business Summary">
                <SummaryCard
                  title="Today's Sales"
                  value={formatINR(metrics.todaysSales)}
                  subtitle="Confirmed sales today"
                  icon={IndianRupee}
                  variant="blue"
                />
                <SummaryCard
                  title="Pending Payments"
                  value={formatINR(metrics.pendingPayments)}
                  subtitle="Outstanding udhar"
                  icon={Clock}
                  variant="amber"
                />
                <SummaryCard
                  title="Total Customers"
                  value={metrics.totalCustomers}
                  subtitle="Active ledger accounts"
                  icon={Users}
                  variant="indigo"
                />
                <SummaryCard
                  title="Transactions"
                  value={metrics.transactionsCount}
                  subtitle="Recorded today"
                  icon={Receipt}
                  variant="sky"
                />
                <SummaryCard
                  title="Inventory"
                  value={inventorySummary.totalProducts}
                  subtitle={`${inventorySummary.lowStockProducts} low-stock products`}
                  icon={inventorySummary.lowStockProducts > 0 ? AlertCircle : Receipt}
                  variant={inventorySummary.lowStockProducts > 0 ? 'amber' : 'sky'}
                />
              </section>

              <div className="dashboard-main-grid">
                <VoiceAssistant
                  selectedLanguage={selectedLanguage}
                  onTransactionSaved={refreshDashboard}
                  metrics={metrics}
                  transactions={transactions}
                />
                <RecentTransactions
                  transactions={transactions}
                  limit={5}
                  onViewAll={() => setActiveTab('history')}
                />
              </div>
            </>
          )}

          {activeTab === 'voice-assistant' && (
            <VoiceAssistantView
              selectedLanguage={selectedLanguage}
              onTransactionSaved={refreshDashboard}
              metrics={metrics}
              transactions={transactions}
            />
          )}

          {activeTab === 'sales' && (
            <SalesView
              transactions={transactions}
              onTransactionSaved={refreshDashboard}
            />
          )}

          {activeTab === 'sales-analytics' && <SalesAnalytics />}

          {activeTab === 'customers' && (
            <Customers onDataUpdated={refreshDashboard} />
          )}

          {activeTab === 'payments' && (
            <Payments onDataUpdated={refreshDashboard} />
          )}

          {activeTab === 'history' && (
            <TransactionHistory />
          )}

          {activeTab === 'inventory' && <Inventory onInventoryUpdated={refreshInventory} />}
        </main>
      </div>
    </div>
  );
}
