import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/600.css';
import './promo.css';
import changelogRaw from '../../CHANGELOG.md?raw';
import { PromoChangelogPage } from './PromoChangelogPage';

const initialVersion =
  typeof __PROMO_APP_VERSION__ === 'string' && __PROMO_APP_VERSION__.length > 0
    ? __PROMO_APP_VERSION__
    : '2.5.0';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PromoChangelogPage
      markdown={changelogRaw}
      initialVersion={initialVersion}
    />
  </StrictMode>,
);
