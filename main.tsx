import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/limelight/latin-400.css';
import '@fontsource/libre-franklin/latin-400.css';
import '@fontsource/libre-franklin/latin-500.css';
import '@fontsource/libre-franklin/latin-600.css';
import '@fontsource/libre-franklin/latin-700.css';
import { App } from './App';
import { Garde } from './ui';
import { enregistrerServiceWorker, suivreVisibilite } from './appli';
import './styles.css';

// « ?test » dans l'adresse : retenu pour la session avant que l'appli ne réécrive l'adresse (bouton de test des machines ;
// le serveur exige toujours son code secret).
try {
  if (/test/i.test(location.search + location.hash)) sessionStorage.setItem('sf-test-dispo', '1');
} catch {
  /* navigation privée */
}

enregistrerServiceWorker();
suivreVisibilite();

createRoot(document.getElementById('racine') as HTMLElement).render(
  <StrictMode>
    <Garde>
      <App />
    </Garde>
  </StrictMode>,
);
