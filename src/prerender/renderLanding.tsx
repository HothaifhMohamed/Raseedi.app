import React from 'react';
import { renderToString } from 'react-dom/server';
import { AuthGateScreen } from '../components/auth/AuthGateScreen';

/**
 * Renders the public AuthGateScreen landing view to static HTML for "/".
 * Used strictly at build time so search engines and AI crawlers receive the
 * complete landing content without requiring JavaScript execution.
 */
export function renderLandingHtml(): string {
  return renderToString(React.createElement(AuthGateScreen));
}
