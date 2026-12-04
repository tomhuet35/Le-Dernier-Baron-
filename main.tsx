import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/limelight/latin-400.css';
import '@fontsource/libre-franklin/latin-400.css';
import '@fontsource/libre-franklin/latin-500.css';
import '@fontsource/libre-franklin/latin-600.css';
import '@fontsource/libre-franklin/latin-700.css';
import { App } from './App';
import { Garde } from './ui';
import { enregistrerServiceWorker, ESPACE, suivreVisibilite } from './appli';
import { CadrePaysage, DANS_CADRE, estTelephone } from './paysage';
import './styles.css';

enregistrerServiceWorker();
const racine = createRoot(document.getElementById('racine') as HTMLElement);
// Le casino se joue en paysage sur téléphone : la page n'est alors qu'un cadre, l'appli tourne dedans (paysage.tsx).
if (ESPACE === 'casino' && estTelephone() && !DANS_CADRE) {
  racine.render(<CadrePaysage />);
} else {
  if (DANS_CADRE) document.documentElement.dataset.cadre = 'paysage';
  suivreVisibilite();
  racine.render(
    <StrictMode>
      <Garde>
        <App />
      </Garde>
    </StrictMode>,
  );
}
