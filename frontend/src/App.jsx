import { useState, useEffect, useCallback } from 'react';
import { BrowserRouter, Navigate, Outlet, Route, Routes, useNavigate } from 'react-router-dom';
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
import GeminiLivePage from './pages/GeminiLive';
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
import { getProfile, logout } from './services/api';
import Login from './pages/Login';
import Registration from './pages/Registration';
import { translations } from './data/translations';
import './earth-theme.css';
import kiranaShop from './assets/kirana-shop.svg';
import Home from './pages/Home';
import ExplorePage from './pages/ExplorePage';
import LanguageSelection from './pages/LanguageSelection';
import { updateUserPreferences } from './services/api';
import BrandLogo from './components/BrandLogo';
import { ThemeProvider } from './theme/ThemeContext';
import ThemeToggle from './components/ThemeToggle';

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

function Dashboard({ user, onLogout, onUserUpdated, initialTab = 'overview' }) {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState(initialTab);
  const [selectedLanguage, setSelectedLanguage] = useState(user.preferredUiLanguage || 'en');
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
    const handleVoiceLanguageChange = (event) => changeUiLanguage(event.detail);
    window.addEventListener('voicesakhi-language-change', handleVoiceLanguageChange);
    return () => window.removeEventListener('voicesakhi-language-change', handleVoiceLanguageChange);
  }, []);

  useEffect(() => { if (user.preferredUiLanguage) setSelectedLanguage(user.preferredUiLanguage); }, [user.preferredUiLanguage]);

  const changeUiLanguage = async (language) => {
    if (language === selectedLanguage) return;
    const previousLanguage = selectedLanguage;
    setSelectedLanguage(language);
    try {
      const result = await updateUserPreferences({ preferredUiLanguage: language });
      onUserUpdated(result.data);
    } catch (error) {
      setSelectedLanguage(previousLanguage);
      setApiError(error.message || 'Unable to save language preference.');
    }
  };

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
  const t = translations[selectedLanguage] || translations.en;
  const selectDashboardTab = (tab) => {
    if (tab === 'gemini-live') {
      navigate('/gemini-live');
      setActiveTab(tab);
      return;
    }
    if (window.location.pathname === '/gemini-live') navigate(`/dashboard/${tab}`, { replace: true });
    setActiveTab(tab);
  };

  return (
    <div className="app-shell">
      <Navbar
        user={user}
        language={selectedLanguage}
        onLogout={onLogout}
        selectedLanguage={selectedLanguage}
        onLanguageChange={changeUiLanguage}
        onToggleSidebar={() => setSidebarOpen((prev) => !prev)}
        onOpenVoice={() => { if (window.location.pathname === '/gemini-live') navigate('/dashboard/voice-assistant', { replace: true }); setActiveTab('voice-assistant'); setSidebarOpen(false); }}
        lowStockCount={inventorySummary.lowStockProducts}
      />

      <div className="app-body">
        <Sidebar
          activeTab={activeTab}
          language={selectedLanguage}
          onSelectTab={selectDashboardTab}
          isOpen={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
        />

        <main className="main-content">
          <div className="page-header">
            <div>
          <h1 className="page-title">{activeTab === 'gemini-live' ? (selectedLanguage === 'te' ? 'AI వ్యాపార విశ్లేషకుడు' : selectedLanguage === 'hi' ? 'AI व्यवसाय विश्लेषक' : 'AI Business Analyst') : t[{ overview: 'overview', 'voice-assistant': 'voice', sales: 'sales', 'sales-analytics': 'analytics', customers: 'customers', payments: 'payments', history: 'history', inventory: 'inventory' }[activeTab]]}</h1>
              <p className="page-subtitle">
                {t.welcome}, {user.ownerName}! {user.shopName}
              </p>
            </div>

            <div className="header-actions">
              <div className="date-pill">
                <Calendar size={15} />
                <span>{t.today}</span>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={refreshDashboard}
                title={t.refresh}
                aria-label={t.refresh}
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
              <span>{t.loading}</span>
            </div>
          )}

          {activeTab === 'overview' && (
            <>
              <section className="summary-grid" aria-label="Business Summary">
                <SummaryCard
                  title={t.todaySales}
                  value={formatINR(metrics.todaysSales)}
                  subtitle={t.confirmedSales}
                  icon={IndianRupee}
                  variant="blue"
                />
                <SummaryCard
                  title={t.pending}
                  value={formatINR(metrics.pendingPayments)}
                  subtitle={t.outstanding}
                  icon={Clock}
                  variant="amber"
                />
                <SummaryCard
                  title={t.totalCustomers}
                  value={metrics.totalCustomers}
                  subtitle={t.registeredCustomers}
                  icon={Users}
                  variant="indigo"
                />
                <SummaryCard
                  title={t.transactions}
                  value={metrics.transactionsCount}
                  subtitle={t.recordedToday}
                  icon={Receipt}
                  variant="sky"
                />
                <SummaryCard
                  title={t.inventorySummary}
                  value={inventorySummary.totalProducts}
                  subtitle={t.lowStock(inventorySummary.lowStockProducts)}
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

          {activeTab === 'gemini-live' && <GeminiLivePage selectedLanguage={selectedLanguage} />}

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
          {activeTab === 'overview' && <img className="kirana-illustration" src={kiranaShop} alt="" aria-hidden="true" />}
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return <ThemeProvider><BrowserRouter><AppRoutes /></BrowserRouter></ThemeProvider>;
}

function AppRoutes() {
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(true);
  const navigate = useNavigate();
  const loadProfile = useCallback(async () => { try { const result = await getProfile(); setUser(result.data); } catch { setUser(null); } finally { setChecking(false); } }, []);
  useEffect(() => { loadProfile(); }, [loadProfile]);
  useEffect(() => {
    const unauthorized = () => { setUser(null); navigate('/login', { replace: true }); };
    window.addEventListener('voicesakhi-unauthorized', unauthorized);
    return () => window.removeEventListener('voicesakhi-unauthorized', unauthorized);
  }, [navigate]);
  const handleAuth = (profile) => { setUser(profile); navigate(profile.preferredUiLanguage ? '/dashboard' : '/choose-language', { replace: true }); };
  const handleLanguageSelected = (profile) => { setUser(profile); navigate('/dashboard', { replace: true }); };
  const handleLogout = async () => { try { await logout(); } finally { setUser(null); navigate('/login', { replace: true }); } };
  return <Routes>
    <Route path="/" element={<Home />} />
    <Route path="/explore/:diagramId" element={<ExplorePage />} />
    <Route path="/login" element={<Login onAuthenticated={handleAuth} />} />
    <Route path="/register" element={<Registration onAuthenticated={handleAuth} />} />
    <Route path="/choose-language" element={checking ? <div className="auth-loading"><ThemeToggle className="auth-theme-toggle" /><BrandLogo className="auth-brand-logo" /><span>Loading</span></div> : !user ? <Navigate to="/login" replace /> : user.preferredUiLanguage ? <Navigate to="/dashboard" replace /> : <LanguageSelection onSelected={handleLanguageSelected} />} />
    <Route element={checking ? <div className="auth-loading"><ThemeToggle className="auth-theme-toggle" /><BrandLogo className="auth-brand-logo" /><span>Loading</span></div> : user ? user.preferredUiLanguage ? <Outlet /> : <Navigate to="/choose-language" replace /> : <Navigate to="/login" replace />}>
      <Route path="/dashboard/*" element={<Dashboard key="dashboard" user={user} onLogout={handleLogout} onUserUpdated={setUser} />} />
      <Route path="/gemini-live" element={<Dashboard key="gemini-live" user={user} onLogout={handleLogout} onUserUpdated={setUser} initialTab="gemini-live" />} />
    </Route>
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes>;
}


