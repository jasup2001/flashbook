import { useState } from 'react';
import { Navigation } from '../components/Navigation';

export function Home() {
  const [logoReady, setLogoReady] = useState(false);
  return <main className="home" aria-label="jasup2001 — tattoo portfolio">
    <div className={`home__composition${logoReady ? ' home__composition--ready' : ''}`}>
      <img className={`home__logo${logoReady ? ' home__logo--reveal' : ''}`} onLoad={() => setLogoReady(true)} onError={() => setLogoReady(true)} src="/media/logo2.png" alt="jasup2001" width="1000" height="750" fetchPriority="high" />
      <Navigation home />
    </div>
  </main>;
}
