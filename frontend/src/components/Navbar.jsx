import { useState } from 'react';
import { Menu, Globe, User, Store, Bell, Mic, X, Settings } from 'lucide-react';
import { LANGUAGES } from '../data/sampleData';

export default function Navbar({
  selectedLanguage,
  onLanguageChange,
  onToggleSidebar,
  onOpenVoice,
  lowStockCount = 0,
}) {
  const [profileOpen, setProfileOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  return (
    <header className="navbar">
      <div className="navbar-left">
        <button
          type="button"
          className="icon-btn mobile-menu-btn"
          onClick={onToggleSidebar}
          aria-label="Toggle navigation menu"
        >
          <Menu size={20} />
        </button>

        <div className="brand-logo">
          <div className="brand-icon" aria-hidden="true">
            <Mic size={18} strokeWidth={2.4} />
          </div>
          <div className="brand-text">
            <span className="brand-name">VoiceSakhi</span>
            <span className="brand-tagline">Smart Shop Assistant</span>
          </div>
        </div>
      </div>

      <div className="navbar-right">
        <div className="shop-pill" title="Active Store">
          <Store size={15} />
          <span>Sharma Kirana Store</span>
        </div>

        <div className="language-select-wrap">
          <Globe size={16} className="language-icon" aria-hidden="true" />
          <select
            aria-label="Select language"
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

        <button
          type="button"
          className="icon-btn nav-voice-quick"
          onClick={onOpenVoice}
          title="Quick Voice Command"
          aria-label="Open Voice Assistant"
        >
          <Mic size={18} />
        </button>

        <button
          type="button"
          className="icon-btn notification-btn"
          title={lowStockCount ? `${lowStockCount} low-stock products` : 'No inventory alerts'}
          aria-label={lowStockCount ? `${lowStockCount} low-stock products. Open inventory` : 'No inventory alerts. Open inventory'}
          onClick={() => window.dispatchEvent(new CustomEvent('voicesakhi-open-tab', { detail: 'inventory' }))}
        >
          <Bell size={18} />
          {lowStockCount > 0 && <span className="notification-dot" />}
        </button>

        <button
          type="button"
          className="profile-btn"
          title="Open profile and settings"
          aria-label="Open profile and settings"
          aria-expanded={profileOpen}
          onClick={() => setProfileOpen((open) => !open)}
        >
          <span className="profile-avatar">
            <User size={17} />
          </span>
          <span className="profile-meta">
            <span className="profile-name">Anil Sharma</span>
            <span className="profile-role">Owner</span>
          </span>
        </button>
      </div>
      {profileOpen && <div className="profile-popover" role="dialog" aria-label="Profile and settings">
        <div className="profile-popover-heading"><div><strong>Anil Sharma</strong><span>Shop owner · Sharma Kirana Store</span></div><button type="button" onClick={() => setProfileOpen(false)} aria-label="Close profile menu"><X size={17} /></button></div>
        <button type="button" className="profile-settings-action" onClick={() => setSettingsOpen((open) => !open)}><Settings size={16} /> Preferences <span>{settingsOpen ? '−' : '+'}</span></button>
        {settingsOpen && <div className="profile-settings-content"><span>Assistant language</span><strong>{LANGUAGES.find((lang) => lang.code === selectedLanguage)?.label || 'English (India)'}</strong><small>Change the language from the selector in the top bar. Voice responses follow this setting.</small></div>}
        <button type="button" className="profile-open-inventory" onClick={() => { window.dispatchEvent(new CustomEvent('voicesakhi-open-tab', { detail: 'inventory' })); setProfileOpen(false); }}>View inventory alerts <span>{lowStockCount}</span></button>
      </div>}
    </header>
  );
}
