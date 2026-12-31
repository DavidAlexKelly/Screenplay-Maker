import { createRoot } from 'react-dom/client';
import { App } from './App';
import { getBackend } from './storage/backend';
import type { Boot } from './storage/filmStore';
import { createFilms } from './storage/films';
import './styles/app.css';

const start = async (boot?: unknown) => {
  const backend = await getBackend();
  createRoot(document.getElementById('app')!).render(
    <App backend={backend} films={createFilms(backend)} boot={boot as Boot | undefined} />,
  );
};
// Inside Claude, a new version of the page hands over anything not yet saved.
const hot = window.claude?.hot;
if (hot?.ready) hot.ready((d) => void start(d));
else void start(hot?.data);
