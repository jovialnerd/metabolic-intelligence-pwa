import { render } from 'preact';
import './styles.css';
import { App } from './app/App';
import { startRouter } from './app/router';
import { startTheme } from './app/theme';
import { migrateDays } from './train/store';
import { registerServiceWorker } from './app/sw-register';
import { startInstallWatch } from './app/install';
import { startPack } from './data/pack-state';
import { loadStackChoice } from './data/settings';
import { loadProfile } from './markers/profile';
import { startShellBridge } from './app/shell';
import { startSetup } from './setup/setup';
import { recordOpen } from './app/usage-log';

// First, so the Android app's first message (it carries the port) cannot be missed.
startShellBridge();
startTheme();
startRouter();
startInstallWatch();
render(<App />, document.getElementById('app')!);
registerServiceWorker();
void startPack();
void loadStackChoice();
void loadProfile();
// Onboarding on a fresh install only (1.10.0-alpha.21); a phone with data keeps its setup.
void startSetup();
void migrateDays();
// Navigation build 4 (1.10.0-alpha.44): the days the app is opened, counted on this phone only.
void recordOpen();
