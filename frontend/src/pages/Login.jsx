import { useState } from 'react';
import { Link } from 'react-router-dom';
import { login } from '../services/api';
import BrandLogo from '../components/BrandLogo';
import './Auth.css';
import ThemeToggle from '../components/ThemeToggle';
export default function Login({ onAuthenticated }) {
  const [email, setEmail] = useState(''); const [password, setPassword] = useState(''); const [show, setShow] = useState(false); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  const submit = async (event) => { event.preventDefault(); setError(''); setBusy(true); try { const result = await login({ email, password }); onAuthenticated(result.data); } catch (err) { setError(err.response?.data?.message || err.message || 'Unable to sign in.'); } finally { setBusy(false); } };
  return <main className="auth-page"><ThemeToggle className="auth-theme-toggle" /><form className="auth-card" onSubmit={submit}><BrandLogo className="auth-brand-logo" /><h1>Welcome back</h1><p>Sign in to manage your shop</p>{error && <div className="auth-error" role="alert">{error}</div>}<label>Email address<input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label><label>Password<span className="auth-password"><input type={show ? 'text' : 'password'} autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /><button type="button" onClick={() => setShow(!show)}>{show ? 'Hide' : 'Show'}</button></span></label><button className="auth-submit" disabled={busy}>{busy ? 'Signing in…' : 'Login'}</button><div className="auth-link">New to VoiceSakhi? <Link to="/register">Create an account</Link></div></form></main>;
}

