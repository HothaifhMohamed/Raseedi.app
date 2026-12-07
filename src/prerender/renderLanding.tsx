import React from 'react';
import { renderToString } from 'react-dom/server';
import { AuthGateScreen } from '../components/auth/AuthGateScreen';
import type { PublicRouteSection } from '../services/publicRoutes';

/**
 * Renders the public AuthGateScreen landing view or SEO keyword/hub pages to static HTML.
 * Used strictly at build time so search engines and AI crawlers receive complete static markup.
 */
export function renderLandingHtml(section: PublicRouteSection = 'overview'): string {
  return renderToString(React.createElement(AuthGateScreen, { initialSection: section }));
}
