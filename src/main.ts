import '@fontsource-variable/inter';
import './index.css';
import { listenInstall } from './app/install';
import { initSim } from './app/sim';
import { prepareLanguage } from './i18n/lang';

initSim();
listenInstall();

void prepareLanguage()
  .catch(() => undefined)
  .then(() => import('./app/boot'))
  .then((m) => m.boot());
