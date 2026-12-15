import { AuthProvider } from './auth';
import { Header } from './components/Header';
import { useRoute } from './router';
import { Landing } from './pages/Landing';
import { AuthPage } from './pages/Auth';
import { Library } from './pages/Library';
import { UploadPage } from './pages/Upload';
import { Reader } from './pages/Reader';
import { Shared } from './pages/Shared';
import { Settings } from './pages/Settings';
import { Button } from './components/UI';
import { navigate } from './router';

function Routes() {
  const path = useRoute();

  if (path === '/') return <Landing />;
  if (path === '/login') return <AuthPage mode="login" />;
  if (path === '/register') return <AuthPage mode="register" />;
  if (path === '/app') return <Library />;
  if (path === '/app/upload') return <UploadPage />;
  if (path === '/app/instellingen') return <Settings />;
  if (path.startsWith('/app/lees/')) return <Reader id={path.split('/')[3]} />;

  const shared = path.match(/^\/d\/([^/]+)(\/lees)?$/);
  if (shared) return shared[2] ? <Reader shareId={shared[1]} /> : <Shared shareId={shared[1]} />;

  return <main className="not-found"><h1>Deze pagina bestaat niet.</h1><p>Maar er is altijd weer een nieuwe bladzijde.</p><Button onClick={() => navigate('/')}>Terug naar Blad</Button></main>;
}

export default function App() {
  const path = useRoute();
  const bare = path.startsWith('/app/lees/') || /^\/d\/[^/]+\/lees$/.test(path);
  return (
    <AuthProvider>
      {!bare && <Header />}
      <Routes />
    </AuthProvider>
  );
}
