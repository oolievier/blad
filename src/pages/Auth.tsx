import { useState } from 'react';
import { useAuth } from '../auth';
import { api } from '../api';
import type { User } from '../api';
import { navigate } from '../router';
import { Button, Field } from '../components/UI';
import { Leaf } from '../components/Icons';

export function AuthPage({ mode }: { mode: 'login' | 'register' }) {
  const { refresh } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const isRegister = mode === 'register';

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      await api<{ user: User }>(`/api/auth?action=${isRegister ? 'register' : 'login'}`, {
        method: 'POST',
        body: JSON.stringify(isRegister ? { name, email, password } : { email, password }),
      });
      await refresh();
      navigate('/app');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Er ging iets mis.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="auth-page">
      <div className="auth-card">
        <button className="brand" onClick={() => navigate('/')}><span className="brand-mark"><Leaf size={20} /></span><span>Blad</span></button>
        <h1>{isRegister ? 'Maak je leesplek.' : 'Welkom terug.'}</h1>
        <p className="auth-sub">{isRegister ? 'Een account is genoeg om te beginnen. Upload daarna je eerste pdf.' : 'Log in om verder te lezen waar je gebleven was.'}</p>
        <form onSubmit={submit}>
          {isRegister && <Field label="Naam" value={name} onChange={(e) => setName(e.target.value)} required autoComplete="name" placeholder="Jouw naam" />}
          <Field label="E-mailadres" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" placeholder="jij@voorbeeld.nl" />
          <Field label="Wachtwoord" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} autoComplete={isRegister ? 'new-password' : 'current-password'} placeholder="Minimaal 8 tekens" />
          {error && <div className="form-error">{error}</div>}
          <Button type="submit" disabled={busy} className="btn-primary big">{busy ? 'Even geduld…' : isRegister ? 'Account aanmaken' : 'Inloggen'}</Button>
        </form>
        <p className="auth-switch">{isRegister ? 'Al een account?' : 'Nog geen account?'} <button onClick={() => navigate(isRegister ? '/login' : '/register')}>{isRegister ? 'Log in' : 'Registreer je'}</button></p>
      </div>
      <div className="auth-side" aria-hidden="true"><div className="auth-quote">“Een boek is een droom die je vasthoudt.”<span>— Blad</span></div></div>
    </main>
  );
}
