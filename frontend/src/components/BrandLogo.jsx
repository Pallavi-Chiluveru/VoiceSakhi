import { useEffect, useState } from 'react';
import lightLogo from '../assets/lightmodelogo.png';
import darkLogo from '../assets/darkmodelogo.png';
import './BrandLogo.css';

function readTheme() {
  const root = document.documentElement;
  const savedTheme = ['voicesakhi-theme', 'color-theme', 'theme']
    .map((key) => window.localStorage?.getItem(key))
    .find((value) => value === 'dark' || value === 'light');
  const explicit = root.dataset.theme || document.body.dataset.theme || savedTheme;
  if (explicit === 'dark' || root.classList.contains('dark') || document.body.classList.contains('dark')) return 'dark';
  if (explicit === 'light') return 'light';
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export default function BrandLogo({ className = '', compact = false }) {
  const [theme, setTheme] = useState(() => readTheme());

  useEffect(() => {
    const root = document.documentElement;
    const body = document.body;
    const observer = new MutationObserver(() => setTheme(readTheme()));
    observer.observe(root, { attributes: true, attributeFilter: ['class', 'data-theme'] });
    observer.observe(body, { attributes: true, attributeFilter: ['class', 'data-theme'] });
    const media = window.matchMedia?.('(prefers-color-scheme: dark)');
    const onColorSchemeChange = () => setTheme(readTheme());
    media?.addEventListener?.('change', onColorSchemeChange);
    window.addEventListener('storage', onColorSchemeChange);
    return () => {
      observer.disconnect();
      media?.removeEventListener?.('change', onColorSchemeChange);
      window.removeEventListener('storage', onColorSchemeChange);
    };
  }, []);

  return (
    <img
      className={`brand-logo-image${compact ? ' brand-logo-image--compact' : ''} ${className}`.trim()}
      src={theme === 'dark' ? darkLogo : lightLogo}
      alt="VoiceSakhi"
      draggable="false"
    />
  );
}
