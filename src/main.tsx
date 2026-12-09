import { render } from 'preact';
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/inter/latin-700.css';
import '@fontsource/space-grotesk/latin-600.css';
import '@fontsource/space-grotesk/latin-700.css';
import './styles.css';
import { App } from './app/App';
import { startRouter } from './app/router';
import { registerServiceWorker } from './app/sw-register';
import { startInstallWatch } from './app/install';
import { startPack } from './data/pack-state';

startRouter();
startInstallWatch();
render(<App />, document.getElementById('app')!);
registerServiceWorker();
void startPack();
