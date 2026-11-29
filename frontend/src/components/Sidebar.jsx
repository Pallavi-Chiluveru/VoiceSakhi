import { X, Sparkles } from 'lucide-react';
import { NAV_ITEMS } from '../data/navigation';
import { translations } from '../data/translations';
import BrandLogo from './BrandLogo';
import { Link } from 'react-router-dom';

export default function Sidebar({ activeTab, onSelectTab, isOpen, onClose, language = 'en' }) {
  const t = translations[language] || translations.en;
  const handleSelect = (id) => {
    onSelectTab(id);
    onClose();
  };

  return (
    <>
      {isOpen && (
        <div
          className="sidebar-backdrop"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside id="primary-sidebar" className={`sidebar ${isOpen ? 'sidebar-open' : ''}`} aria-label="Sidebar Navigation" aria-hidden={!isOpen && window.matchMedia('(max-width: 960px)').matches}>
        <Link className="sidebar-brand" to="/dashboard" aria-label="VoiceSakhi dashboard">
          <BrandLogo compact />
        </Link>
        <div className="sidebar-mobile-header">
          <span className="sidebar-mobile-title">{t.menu}</span>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label={t.close}
          >
            <X size={18} />
          </button>
        </div>

        <nav className="sidebar-nav">
          <p className="sidebar-section-label">{t.mainMenu}</p>
          <ul className="sidebar-list">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    className={`sidebar-link ${isActive ? 'active' : ''}`}
                    onClick={() => handleSelect(item.id)}
                    aria-current={isActive ? 'page' : undefined}
                  >
                    <Icon size={19} strokeWidth={isActive ? 2.2 : 1.9} />
                    <span>{t[item.translationKey] || item.label}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-tip-card">
            <div className="sidebar-tip-header">
              <Sparkles size={16} />
              <span>{t.voiceTip}</span>
            </div>
            <p className="sidebar-tip-text">
              {t.voiceTipText}
            </p>
          </div>
        </div>
      </aside>
    </>
  );
}
