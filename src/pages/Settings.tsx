import { useState } from 'react';
import { useAuth } from '../auth';
import { navigate } from '../router';
import { Button, Field } from '../components/UI';
import { api } from '../api';

export function Settings() {
  const { user, loading, logout, refresh } = useAuth();
  const [name, setName] = useState(user?.name || '');
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  if (!loading && !user) { navigate('/login'); return null; }

  const save = async () => {
    setError(''); setSaved(false);
    try {
      await api('/api/auth?action=profile', { method: 'PATCH', body: JSON.stringify({ name }) });
      await refresh(); setSaved(true);
    } catch (err) { setError(err instanceof Error ? err.message : 'Opslaan mislukt.'); }
  };

  return (
    <main className="app-main narrow">
      <div className="page-head"><div><span className="eyebrow">Jouw account</span><h1>Instellingen</h1><p>Wijzig je naam of log uit.</p></div></div>
      <div className="settings-card">
        <Field label="Naam" value={name} onChange={(e) => setName(e.target.value)} />
        <div className="field readonly"><span>E-mailadres</span><input value={user?.email || ''} readOnly /></div>
        {error && <div className="form-error">{error}</div>}
        {saved && <div className="notice success">Opgeslagen!</div>}
        <div className="modal-actions"><Button variant="ghost" onClick={() => void logout().then(() => navigate('/'))}>Uitloggen</Button><Button onClick={() => void save()}>Opslaan</Button></div>
      </div>
    </main>
  );
}
