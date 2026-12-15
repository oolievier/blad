import { useAuth } from '../auth';
import { navigate } from '../router';
import { Book, Globe, Leaf, Lock, Upload } from '../components/Icons';

export function Landing() {
  const { user } = useAuth();
  const start = () => navigate(user ? '/app' : '/register');
  return (
    <main className="landing">
      <section className="hero">
        <div className="hero-copy">
          <span className="eyebrow"><Leaf size={15} /> Je eigen leesplek</span>
          <h1>Al je pdf’s.<br /><em>Rustig bij elkaar.</em></h1>
          <p>Upload je pdf’s, lees ze zonder afleiding en deel precies wat je wilt. Privé van nature, openbaar als jij dat kiest.</p>
          <div className="hero-actions">
            <button className="btn btn-primary big" onClick={start}>Begin met lezen</button>
            {!user && <button className="btn btn-ghost big" onClick={() => navigate('/login')}>Ik heb al een account</button>}
          </div>
          <div className="hero-trust"><span><Lock size={15} /> Standaard privé</span><span><Globe size={15} /> Deelbaar in één klik</span></div>
        </div>
        <div className="hero-art" aria-hidden="true">
          <div className="art-glow" />
          <div className="art-sheet sheet-back" />
          <div className="art-sheet sheet-front">
            <div className="art-top"><span className="art-dot" /><span className="art-line short" /></div>
            <div className="art-lines"><i /><i /><i /><i /><i /><i /><i /><i /></div>
            <div className="art-tag"><Leaf size={14} /> Blad</div>
          </div>
          <div className="art-leaf one"><Leaf size={44} /></div>
          <div className="art-leaf two"><Leaf size={30} /></div>
        </div>
      </section>

      <section className="features">
        <h2>Een beetje rust te veel is nooit genoeg.</h2>
        <div className="feature-grid">
          <div className="feature"><span className="feature-icon"><Upload /></span><h3>Upload & lees</h3><p>Sleep je pdf naar Blad en lees hem in een rustige, wijde weergave. Je blijft gewoon waar je was.</p></div>
          <div className="feature"><span className="feature-icon"><Lock /></span><h3>Privé of openbaar</h3><p>Elk document staat standaard op privé. Zet het met één schakelaar openbaar, of deel met één persoon.</p></div>
          <div className="feature"><span className="feature-icon"><Book /></span><h3>Je boekenkast</h3><p>Alles overzichtelijk bij elkaar, met zoeken, leesvoortgang en een fijne leesmodus voor lange stukken.</p></div>
        </div>
      </section>
      <footer className="site-footer"><span><Leaf size={15} /> Blad</span><span>Gemaakt voor rustig lezen.</span></footer>
    </main>
  );
}
