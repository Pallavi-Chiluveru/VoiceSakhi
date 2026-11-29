import { useState } from 'react';
import { Menu, Globe, User, Store, Bell, Mic, X, Settings } from 'lucide-react';
import { LANGUAGES } from '../data/sampleData';
import { translations } from '../data/translations';
import BrandLogo from './BrandLogo';
import { Link } from 'react-router-dom';
import ThemeToggle from './ThemeToggle';

export default function Navbar({
  selectedLanguage,
  onLanguageChange,
  onToggleSidebar,
  onOpenVoice,
  lowStockCount = 0,
  user,
  onLogout,
  language = 'en',
}) {
  const t = translations[language] || translations.en;
  const [profileOpen, setProfileOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  return (
    <header className="navbar">
      <div className="navbar-left">
        <button
          type="button"
          className="icon-btn mobile-menu-btn"
          onClick={onToggleSidebar}
            aria-label={t.menu}
        >
          <Menu size={20} />
        </button>

        <Link className="navbar-brand-link" to="/dashboard" aria-label="VoiceSakhi dashboard">
          <BrandLogo />
        </Link>
      </div>

      <div className="navbar-right">
        <div className="shop-pill" title={t.inventorySummary}>
          <Store size={15} />
          <span>{user?.shopName || ''}</span>
        </div>

        <div className="language-select-wrap">
          <Globe size={16} className="language-icon" aria-hidden="true" />
          <select
            aria-label={t.selectUiLanguage}
            className="language-select"
            value={selectedLanguage}
            onChange={(e) => onLanguageChange(e.target.value)}
          >
            {LANGUAGES.map((lang) => (
              <option key={lang.code} value={lang.code}>
                {lang.native} ({lang.label})
              </option>
            ))}
          </select>
        </div>

        <ThemeToggle />

        <button
          type="button"
          className="icon-btn nav-voice-quick"
          onClick={onOpenVoice}
          title={t.voice}
          aria-label={t.voice}
        >
          <Mic size={18} />
        </button>

        <button
          type="button"
          className="icon-btn notification-btn"
          title={t.inventoryAlerts(lowStockCount)}
          aria-label={`${t.inventoryAlerts(lowStockCount)}. ${t.viewInventory}`}
          onClick={() => window.dispatchEvent(new CustomEvent('voicesakhi-open-tab', { detail: 'inventory' }))}
        >
          <Bell size={18} />
          {lowStockCount > 0 && <span className="notification-dot" />}
        </button>

        <button
          type="button"
          className="profile-btn"
          title={t.profile}
          aria-label={t.profile}
          aria-expanded={profileOpen}
          onClick={() => setProfileOpen((open) => !open)}
        >
          <span className="profile-avatar">
            <User size={17} />
          </span>
          <span className="profile-meta">
            <span className="profile-name">{user?.ownerName || ''}</span>
            <span className="profile-role">{t.owner}</span>
          </span>
        </button>
      </div>
      {profileOpen && <div className="profile-popover" role="dialog" aria-label={t.profile}>
        <div className="profile-popover-heading"><div><strong>{user?.ownerName}</strong><span>{t.owner} · {user?.shopName}</span></div><button type="button" onClick={() => setProfileOpen(false)} aria-label={t.close}><X size={17} /></button></div>
        <button type="button" className="profile-settings-action" onClick={() => setSettingsOpen((open) => !open)}><Settings size={16} /> {t.preferences} <span>{settingsOpen ? '−' : '+'}</span></button>
        {settingsOpen && <div className="profile-settings-content"><span>{t.appLanguage}</span><strong>{LANGUAGES.find((lang) => lang.code === selectedLanguage)?.label || 'English (India)'}</strong><small>{t.appLanguageHelp}</small></div>}
        <button type="button" className="profile-open-inventory" onClick={() => { window.dispatchEvent(new CustomEvent('voicesakhi-open-tab', { detail: 'inventory' })); setProfileOpen(false); }}>{t.viewInventory} <span>{lowStockCount}</span></button>
        <button type="button" className="profile-open-inventory" onClick={onLogout}>{t.logout}</button>
      </div>}
    </header>
  );
}
