import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDown, ArrowRight, AudioLines, BarChart3, Check, CheckCircle2,
  ChevronDown, CreditCard, Languages, Menu, Mic, Package, Play, Receipt,
  ShieldCheck, ShoppingBag, ShoppingBasket, Sparkles, Users, Wallet, Workflow, X,
} from 'lucide-react';
import BrandLogo from '../components/BrandLogo';
import kiranaShop from '../assets/kirana-shop.svg';
import './Home.css';
import ThemeToggle from '../components/ThemeToggle';

const features = [
  { icon: Receipt, title: 'Smart sales recording', text: 'Say what sold and for how much. Your sales register is ready in seconds.', tone: 'green' },
  { icon: Wallet, title: 'Udhaar, made clear', text: 'Keep customer credit and outstanding balances easy to follow.', tone: 'orange' },
  { icon: Users, title: 'Customer records', text: 'See each customer’s credit, payments and transaction history together.', tone: 'sage' },
  { icon: Package, title: 'Inventory at a glance', text: 'Keep an eye on available stock and spot items that need restocking.', tone: 'gold' },
  { icon: CreditCard, title: 'Payments in one place', text: 'Record repayments and understand what is still due.', tone: 'blue' },
  { icon: BarChart3, title: 'Business insights', text: 'Review sales activity and shop performance from your dashboard.', tone: 'purple' },
];

const languages = [
  { id: 'en', label: 'English', native: 'English', command: 'Record a sale of ₹200.', response: 'Sale ready to confirm.' },
  { id: 'hi', label: 'हिन्दी', native: 'हिन्दी', command: '200 रुपये की बिक्री दर्ज करो।', response: 'बिक्री की पुष्टि के लिए तैयार है।' },
  { id: 'te', label: 'తెలుగు', native: 'తెలుగు', command: '200 రూపాయల అమ్మకాన్ని నమోదు చేయండి.', response: 'అమ్మకం నిర్ధారణకు సిద్ధంగా ఉంది.' },
];

const steps = [
  { icon: Mic, number: '01', title: 'Speak naturally', text: 'Say a sale, customer credit or stock request in the language you use.' },
  { icon: AudioLines, number: '02', title: 'Review the details', text: 'VoiceSakhi identifies the command and shows the transaction for confirmation.' },
  { icon: CheckCircle2, number: '03', title: 'Keep your shop in sync', text: 'After you confirm, the record appears in your shop dashboard.' },
];

function Reveal({ children, className = '', ...props }) {
  return <div className={`home-reveal ${className}`.trim()} {...props}>{children}</div>;
}

export default function Home() {
  const [activeLanguage, setActiveLanguage] = useState('en');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [exploreOpen, setExploreOpen] = useState(false);
  const [exploreRendered, setExploreRendered] = useState(false);
  const exploreRef = useRef(null);
  const selectedLanguage = languages.find((language) => language.id === activeLanguage) || languages[0];

  useEffect(() => {
    const nodes = document.querySelectorAll('.home-reveal');
    if (!('IntersectionObserver' in window)) {
      nodes.forEach((node) => node.classList.add('is-visible'));
      return undefined;
    }
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -32px 0px' });
    nodes.forEach((node) => observer.observe(node));
    return () => observer.disconnect();
  }, []);

  const closeMobileMenu = () => setMobileMenuOpen(false);

  useEffect(() => {
    if (!exploreOpen) {
      if (!exploreRendered) return undefined;
      const timer = window.setTimeout(() => setExploreRendered(false), 150);
      return () => window.clearTimeout(timer);
    }
    const closeOnOutsideClick = (event) => { if (!exploreRef.current?.contains(event.target)) setExploreOpen(false); };
    const closeOnEscape = (event) => { if (event.key === 'Escape') setExploreOpen(false); };
    document.addEventListener('pointerdown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [exploreOpen, exploreRendered]);

  const toggleExplore = () => {
    if (exploreOpen) setExploreOpen(false);
    else { setExploreRendered(true); setExploreOpen(true); }
  };

  return (
    <main id="top" className="home-page">
      <header className="home-nav">
        <Link to="/" className="home-brand" aria-label="VoiceSakhi home" onClick={closeMobileMenu}>
          <BrandLogo />
        </Link>
        <ThemeToggle className="home-theme-toggle" />
        <button className="home-menu-toggle" type="button" aria-label={mobileMenuOpen ? 'Close navigation' : 'Open navigation'} aria-expanded={mobileMenuOpen} onClick={() => setMobileMenuOpen((open) => !open)}>
          {mobileMenuOpen ? <X size={21} /> : <Menu size={21} />}
        </button>
        <nav className={`home-links${mobileMenuOpen ? ' is-open' : ''}`} aria-label="Main navigation">
          <a href="#features" onClick={closeMobileMenu}>Features</a>
          <a href="#how-it-works" onClick={closeMobileMenu}>How it works</a>
          <a href="#languages" onClick={closeMobileMenu}>Languages</a>
          <div className="home-explore" ref={exploreRef}>
            <button type="button" className="home-explore-trigger" aria-expanded={exploreOpen} aria-haspopup="menu" onClick={toggleExplore}>
              Explore <ChevronDown size={15} className={exploreOpen ? 'is-open' : ''} />
            </button>
            {exploreRendered && <div className={`home-explore-menu${exploreOpen ? ' is-open' : ' is-closing'}`} role="menu" aria-hidden={!exploreOpen} inert={!exploreOpen}>
              <Link to="/explore/customer-example" role="menuitem" onClick={() => { setExploreOpen(false); closeMobileMenu(); }}><span className="home-explore-icon"><ShoppingBasket size={18} /></span><span><strong>Customer Example</strong><small>See how VoiceSakhi manages a real customer transaction.</small></span></Link>
              <Link to="/explore/voice-command-flow" role="menuitem" onClick={() => { setExploreOpen(false); closeMobileMenu(); }}><span className="home-explore-icon"><AudioLines size={18} /></span><span><strong>Voice Command Flow</strong><small>Understand how VoiceSakhi processes voice commands.</small></span></Link>
              <Link to="/explore/system-architecture" role="menuitem" onClick={() => { setExploreOpen(false); closeMobileMenu(); }}><span className="home-explore-icon"><Workflow size={18} /></span><span><strong>System Architecture</strong><small>Explore the technical architecture behind VoiceSakhi.</small></span></Link>
            </div>}
          </div>
          <Link to="/login" className="home-login" onClick={closeMobileMenu}>Login</Link>
          <Link to="/register" className="home-nav-cta" onClick={closeMobileMenu}>Get started <ArrowRight size={16} /></Link>
        </nav>
      </header>

      <section className="home-hero" aria-labelledby="home-title">
        <div className="home-hero-copy">
          <div className="home-eyebrow"><Sparkles size={15} /> AI-powered shop assistant</div>
          <h1 id="home-title">Your shop.<br /><span>Your voice.</span><br />Your business.</h1>
          <p className="home-hindi" lang="hi">बस बोलिए, दुकान संभालिए!</p>
          <p className="home-description">Manage sales, track udhar, monitor inventory and understand your business — all through simple voice commands in your own language.</p>
          <div className="home-actions">
            <Link to="/register" className="home-primary">Get started free <ArrowRight size={18} /></Link>
            <a href="#how-it-works" className="home-secondary"><span><Play size={13} fill="currentColor" /></span> See how it works</a>
          </div>
          <div className="home-language-proof"><Languages size={16} /><span>Speak in</span><strong>English</strong><i /> <strong lang="hi">हिन्दी</strong><i /> <strong lang="te">తెలుగు</strong></div>
        </div>

        <div className="home-hero-visual" aria-label="VoiceSakhi voice command preview">
          <div className="hero-glow" />
          <div className="hero-orbit hero-orbit-one" />
          <div className="hero-orbit hero-orbit-two" />
          <div className="hero-mic-halo"><span /><span /><span /></div>
          <div className="hero-mic"><Mic size={44} strokeWidth={1.65} /><AudioLines className="hero-mic-audio" size={19} /></div>
          <div className="hero-command-card hero-card-command">
            <span className="hero-card-label"><span className="live-dot" /> VOICE COMMAND</span>
            <p>“Sita took <strong>₹500</strong> on credit.”</p>
            <span className="hero-card-language">English · detected</span>
          </div>
          <div className="hero-command-card hero-card-result">
            <div className="hero-result-check"><Check size={15} /></div>
            <div><span className="hero-card-label">READY TO CONFIRM</span><p>₹500 credit for Sita</p><small>Customer owes shop</small></div>
          </div>
          <div className="hero-sales-chip"><span className="hero-chip-icon"><ShoppingBag size={16} /></span><span><small>Shop activity</small><strong>Sales · Udhar · Stock</strong></span><ChevronDown size={14} /></div>
          <div className="hero-language-chip"><Languages size={16} /><span>English</span><span className="hero-chip-divider" /><span lang="hi">हिन्दी</span><span className="hero-chip-divider" /><span lang="te">తెలుగు</span></div>
          <div className="hero-visual-caption"><ShieldCheck size={15} /> You review every transaction before it’s saved</div>
        </div>
      </section>

      <section className="home-trust-strip" aria-label="VoiceSakhi capabilities">
        <span>Made for the rhythm of your shop</span><i /><span><Mic size={15} /> Voice first</span><i /><span><Languages size={15} /> Three languages</span><i /><span><CheckCircle2 size={15} /> You confirm each entry</span>
      </section>

      <section id="features" className="home-section home-features">
        <Reveal className="home-section-heading"><span className="home-kicker">ONE ASSISTANT. YOUR WHOLE SHOP.</span><h2>Everything your shop needs.<br /><em>One smart assistant.</em></h2><p>Spend less time managing registers and more time with the people who keep your shop moving.</p></Reveal>
        <div className="home-feature-grid">
          {features.map(({ icon: Icon, title, text, tone }, index) => (
            <Reveal className={`home-feature-card feature-${tone}`} key={title} style={{ '--reveal-delay': `${index * 65}ms` }}>
              <div className="feature-icon"><Icon size={21} strokeWidth={1.8} /></div>
              <h3>{title}</h3><p>{text}</p><span className="feature-arrow"><ArrowRight size={17} /></span>
            </Reveal>
          ))}
        </div>
      </section>

      <section id="how-it-works" className="home-how-section">
        <div className="home-section home-how">
          <Reveal className="home-section-heading home-how-heading"><span className="home-kicker">A SIMPLE WAY TO STAY ON TOP</span><h2>From spoken words<br />to a <em>clearer shop.</em></h2><p>No complicated workflow. Just say what happened, review it, and confirm.</p></Reveal>
          <div className="home-steps">
            {steps.map(({ icon: Icon, number, title, text }, index) => (
              <Reveal className="home-step" key={number} style={{ '--reveal-delay': `${index * 100}ms` }}>
                <div className="step-top"><span className="step-number">{number}</span><span className="step-icon"><Icon size={21} /></span></div>
                <h3>{title}</h3><p>{text}</p>
                {index < steps.length - 1 && <ArrowRight className="step-connector" size={20} />}
              </Reveal>
            ))}
          </div>
          <Reveal className="home-confirm-preview">
            <span className="preview-sparkle"><Sparkles size={17} /></span>
            <div className="confirm-preview-quote"><small>VOICE COMMAND</small><p>“Ravi owes me ₹300.”</p></div>
            <ArrowRight className="confirm-preview-arrow" size={18} />
            <div className="confirm-preview-ready"><CheckCircle2 size={18} /><span><small>TRANSACTION PREVIEW</small><strong>₹300 · Credit for Ravi</strong></span></div>
            <span className="confirm-preview-button">Confirm entry <Check size={14} /></span>
          </Reveal>
        </div>
      </section>

      <section id="languages" className="home-section home-language-section">
        <Reveal className="language-intro"><span className="home-kicker">YOUR VOICE, YOUR LANGUAGE</span><h2>Your language.<br /><em>Your shop. Your way.</em></h2><p>Speak in English, Hindi or Telugu. Your spoken language can be different from the language you use to read the app.</p><div className="language-pills"><span><Check size={13} /> English</span><span lang="hi"><Check size={13} /> हिन्दी</span><span lang="te"><Check size={13} /> తెలుగు</span></div></Reveal>
        <Reveal className="language-demo">
          <div className="language-demo-head"><span><span className="demo-live" /> TRY A COMMAND</span><span className="demo-select-label">Choose a language</span></div>
          <div className="language-tabs" role="tablist" aria-label="Command language examples">
            {languages.map((language) => <button key={language.id} type="button" role="tab" aria-selected={activeLanguage === language.id} className={activeLanguage === language.id ? 'active' : ''} onClick={() => setActiveLanguage(language.id)}>{language.native}</button>)}
          </div>
          <div className="language-command" key={activeLanguage}>
            <span className="command-mic"><Mic size={18} /></span><div><small>YOU SAY</small><p lang={activeLanguage}>{selectedLanguage.command}</p></div>
          </div>
          <div className="language-response"><span className="response-check"><Check size={14} /></span><div><small>VOICESAKHI UNDERSTANDS</small><p lang={activeLanguage}>{selectedLanguage.response}</p></div></div>
          <span className="language-demo-note"><ShieldCheck size={15} /> Review each transaction before saving it.</span>
        </Reveal>
      </section>

      <section className="home-product-section">
        <div className="home-section home-product">
          <Reveal className="product-copy"><span className="home-kicker">YOUR SHOP, AT A GLANCE</span><h2>One clear view of<br />the <em>everyday details.</em></h2><p>VoiceSakhi brings sales, customer credit, payments and inventory into one shop dashboard.</p><ul><li><Check size={16} /> Review recent shop activity</li><li><Check size={16} /> Follow customer balances</li><li><Check size={16} /> Keep track of stock and payments</li></ul><Link to="/register" className="product-text-link">Explore your dashboard <ArrowRight size={17} /></Link></Reveal>
          <Reveal className="dashboard-preview" aria-label="Illustrative VoiceSakhi dashboard preview">
            <div className="preview-window-bar"><span className="preview-window-dots"><i /><i /><i /></span><span className="preview-window-title">VoiceSakhi · Shop dashboard</span><span className="preview-window-avatar">VS</span></div>
            <div className="preview-app-body"><div className="preview-sidebar"><span className="preview-sidebar-mark"><Mic size={13} /></span><i className="selected"><BarChart3 size={14} /></i><i><Receipt size={14} /></i><i><Users size={14} /></i><i><Package size={14} /></i></div>
              <div className="preview-main"><div className="preview-welcome"><div><small>YOUR SHOP OVERVIEW</small><strong>Today’s activity</strong></div><span>Today <ChevronDown size={12} /></span></div>
                <div className="preview-metric-row"><div className="preview-metric"><span><ShoppingBag size={13} /> Sales</span><strong>Shop records</strong><small>Daily register</small></div><div className="preview-metric"><span><Wallet size={13} /> Udhar</span><strong>Customer balances</strong><small>Pending credit</small></div><div className="preview-metric"><span><Package size={13} /> Stock</span><strong>Inventory</strong><small>Items to track</small></div></div>
                <div className="preview-activity"><div className="preview-activity-head"><strong>Recent activity</strong><span>View history <ArrowRight size={11} /></span></div><div className="preview-activity-row"><span className="activity-bullet sale"><Receipt size={13} /></span><div><strong>Sale recorded</strong><small>Shop transaction</small></div><span className="activity-status">Sale</span></div><div className="preview-activity-row"><span className="activity-bullet credit"><Users size={13} /></span><div><strong>Customer credit</strong><small>Customer ledger</small></div><span className="activity-status credit-status">Udhaar</span></div></div>
              </div>
            </div>
            <div className="preview-voice-toast"><span><Mic size={15} /></span><div><small>VOICE ASSISTANT</small><strong>Ready when you are</strong></div><AudioLines size={18} /></div>
          </Reveal>
        </div>
      </section>

      <section className="home-local-section">
        <div className="home-section home-local">
          <Reveal className="local-art"><div className="local-art-backdrop" /><img src={kiranaShop} alt="Illustration of a neighborhood kirana shop" /><span className="local-art-tag"><ShoppingBag size={15} /> Built around local shops</span></Reveal>
          <Reveal className="local-copy"><span className="home-kicker">MADE FOR YOUR KIND OF BUSINESS</span><h2>More time for<br /><em>your customers.</em></h2><p>Your shop runs on trust, quick decisions and familiar faces. VoiceSakhi helps keep the day’s details organized, without making your work feel complicated.</p><div className="local-promise"><span><CheckCircle2 size={19} /></span><div><strong>Speak. Review. Confirm.</strong><small>Your records stay in your hands.</small></div></div></Reveal>
        </div>
      </section>

      <section className="home-final-cta">
        <div className="cta-pattern" />
        <Reveal className="home-cta-content"><span className="home-kicker">A SMARTER DAY STARTS WITH A WORD</span><h2>Your shop deserves<br />a smarter way to work.</h2><p>Start managing your business with the power of your voice.</p><Link to="/register" className="home-cta-button">Get started free <ArrowRight size={18} /></Link><small>No complicated setup. Just your shop and your voice.</small></Reveal>
        <div className="cta-decoration cta-decoration-one" /><div className="cta-decoration cta-decoration-two" />
      </section>

      <footer className="home-footer">
        <div className="footer-main"><Link to="/" className="footer-brand" aria-label="VoiceSakhi home"><BrandLogo /><span>Voice-led shop management, made for local business.</span></Link>
          <div className="footer-link-group"><strong>Explore</strong><a href="#features">Features</a><a href="#how-it-works">How it works</a><a href="#languages">Languages</a></div>
          <div className="footer-link-group"><strong>Your account</strong><Link to="/login">Login</Link><Link to="/register">Create an account</Link><Link to="/dashboard">Dashboard</Link></div>
          <div className="footer-link-group footer-languages"><strong>Speak your way</strong><span>English</span><span lang="hi">हिन्दी</span><span lang="te">తెలుగు</span></div>
        </div>
        <div className="footer-bottom"><span>© {new Date().getFullYear()} VoiceSakhi. Made for the people behind the counter.</span><a href="#top" onClick={(event) => { event.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>Back to top <ArrowDown size={14} /></a></div>
      </footer>
    </main>
  );
}
