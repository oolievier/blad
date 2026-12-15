import { useAuth } from '../auth';
import { navigate } from '../router';
import { Book, Leaf, Upload } from './Icons';

export function Header() {
  const { user, logout } = useAuth();
  return (
    <header className="site-header">
      <button className="brand" onClick={() => navigate('/')} aria-label="Blad, naar start">
        <span className="brand-mark"><Leaf size={20} /></span>
        <span>Blad</span>
      </button>
      <nav>
        {user ? (
          <>
            <button className="nav-link" onClick={() => navigate('/app')}><Book size={17} /> Mijn boekenkast</button>
            <button className="nav-upload" onClick={() => navigate('/app/upload')}><Upload size={17} /> Uploaden</button>
            <button className="nav-link" onClick={() => navigate('/app/instellingen')}>{user.name.split(' ')[0]}</button>
            <button className="nav-link subtle" onClick={() => void logout().then(() => navigate('/'))}>Uitloggen</button>
          </>
        ) : (
          <>
            <button className="nav-link" onClick={() => navigate('/login')}>Inloggen</button>
            <button className="nav-upload" onClick={() => navigate('/register')}>Aan de slag</button>
          </>
        )}
      </nav>
    </header>
  );
}
