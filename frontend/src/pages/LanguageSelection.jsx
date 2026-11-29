import { useState } from 'react';
import { updateUserPreferences } from '../services/api.js';
import BrandLogo from '../components/BrandLogo';
import './Auth.css';
import './LanguageSelection.css';
import ThemeToggle from '../components/ThemeToggle';

const choices = [
  { code: 'en', name: 'English', description: 'Manage your shop with your voice.', action: 'Continue in English.' },
  { code: 'te', name: 'తెలుగు', description: 'మీ స్వరంతో మీ దుకాణాన్ని నిర్వహించండి.', action: 'తెలుగులో కొనసాగించండి.' },
  { code: 'hi', name: 'हिन्दी', description: 'अपनी आवाज़ से अपनी दुकान चलाएँ।', action: 'हिन्दी में आगे बढ़ें।' },
];

export default function LanguageSelection({ onSelected }) {
  const [selected, setSelected] = useState(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const continueToDashboard = async () => {
    if (!selected || saving) return;
    setSaving(true);
    setError('');
    try {
      const result = await updateUserPreferences({ preferredUiLanguage: selected });
      onSelected(result.data);
    } catch (err) {
      setError(err?.response?.data?.message || 'Could not save your language preference. Please try again.');
    } finally {
      setSaving(false);
    }
  };
  return (
    <main className="language-onboarding"><ThemeToggle className="auth-theme-toggle" />
      <section className="language-onboarding-card">
        <BrandLogo className="language-onboarding-logo" />
        <h1>Welcome to VoiceSakhi!</h1>
        <p>Choose your preferred language</p>
        <div className="language-choice-grid" role="radiogroup" aria-label="Preferred interface language">
          {choices.map((choice) => (
            <button key={choice.code} type="button" role="radio" aria-checked={selected === choice.code}
              className={`language-choice ${selected === choice.code ? 'selected' : ''}`}
              onClick={() => setSelected(choice.code)}>
              <strong lang={choice.code}>{choice.name}</strong>
              <span lang={choice.code}>{choice.description}</span>
              <small lang={choice.code}>{choice.action}</small>
            </button>
          ))}
        </div>
        {error && <div className="auth-error" role="alert">{error}</div>}
        <button className="auth-submit" type="button" disabled={!selected || saving} onClick={continueToDashboard}>
          {saving ? 'Saving…' : 'Continue'}
        </button>
      </section>
    </main>
  );
}

