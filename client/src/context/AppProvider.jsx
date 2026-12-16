import { useMemo } from 'react';
import { APP_NAME, APP_TAGLINE, NAV_LINKS } from '../utils/constants.js';
import { AppContext } from './appContext.js';

export function AppProvider({ children }) {
  const value = useMemo(
    () => ({
      appName: APP_NAME,
      tagline: APP_TAGLINE,
      navLinks: NAV_LINKS,
    }),
    []
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}
