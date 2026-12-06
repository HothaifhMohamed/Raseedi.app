import type { PlanTier } from '../types';
import {
  shouldShowAds,
  type ShouldShowAdsOptions,
  type UserSubscriptionSummary,
} from './subscriptionHelpers';

export const MONETAG_ZONE_ID = '12339417';
export const MONETAG_VIGNETTE_ZONE_ID = '12336201';
export const MONETAG_LEGACY_ZONE_IDS = ['12336201'] as const;
export const MONETAG_SCRIPT_SRC = 'https://nap5k.com/tag.min.js';
export const MONETAG_VIGNETTE_SCRIPT_SRC = 'https://jhnwr.com/400/12336201';
export const MONETAG_SCRIPT_ID = `raseedi-monetag-zone-${MONETAG_ZONE_ID}`;
export const MONETAG_VIGNETTE_SCRIPT_ID = `raseedi-monetag-zone-${MONETAG_VIGNETTE_ZONE_ID}`;
export const MONETAG_META_VERIFICATION = '28dce08c56e1ff333a8ef6b51ff91fe0';

export interface MonetagZoneConfig {
  zoneId: string;
  scriptId: string;
  scriptSrc: string;
  srcMatch: string;
}

export const MONETAG_ACTIVE_ZONES: readonly MonetagZoneConfig[] = [
  {
    zoneId: MONETAG_ZONE_ID,
    scriptId: MONETAG_SCRIPT_ID,
    scriptSrc: MONETAG_SCRIPT_SRC,
    srcMatch: 'nap5k.com/tag.min.js',
  },
  {
    zoneId: MONETAG_VIGNETTE_ZONE_ID,
    scriptId: MONETAG_VIGNETTE_SCRIPT_ID,
    scriptSrc: MONETAG_VIGNETTE_SCRIPT_SRC,
    srcMatch: 'jhnwr.com/400/12336201',
  },
];

export interface ResolveMonetagEligibilityParams {
  subscriptionSummary: Pick<
    UserSubscriptionSummary,
    'isPro' | 'isAdminOverride'
  > & {
    isBusinessPro?: boolean;
    planTier?: PlanTier;
  };
  isProFlag?: boolean;
  creditsAdFreeActive?: boolean;
  activeOrgSubscriptionState?: ShouldShowAdsOptions['activeOrgSubscriptionState'];
  hasConsent: boolean;
  isOnline: boolean;
  /** True only after onboarding/auth/PIN-lock are cleared so tags never appear on Splash/AuthGate/Lock. */
  isMainShellReady: boolean;
  /** True once cloud/subscription entitlement finished resolving for signed-in users. */
  isEntitlementResolved?: boolean;
  /** False on empty states or navigation-only hubs without substantive user content. */
  screenHasPublisherContent?: boolean;
  /** True when a modal, dialog, or header popover overlays the active screen. */
  hasBlockingModalOpen?: boolean;
  /** True when a toast, undo snackbar, sync banner, or notification popover is active. */
  hasActiveAlertOrNavMessage?: boolean;
}

/**
 * Strictly gates Monetag zones `12339417` (`https://nap5k.com/tag.min.js`) and
 * `12336201` (`https://jhnwr.com/400/12336201`) to eligible Free-tier sessions only.
 *
 * Returns `false` for:
 * - PRO, Business PRO, Admin, and active paid/trial Organization subscribers
 * - Free users with an active 24h Credits Ad-Free or 24h PRO Pass
 * - Users who declined/disabled ads (`hasConsent === false`)
 * - Offline sessions (`isOnline === false`)
 * - Unauthenticated / AuthGate / Splash / Onboarding / PIN-Lock states
 * - Signed-in sessions whose entitlement is still loading
 * - Empty screens or navigation-only views without publisher/user content
 * - Active modals, popovers, notifications, or system alert banners
 */
export function shouldLoadMonetagZone(
  params: ResolveMonetagEligibilityParams
): boolean {
  if (
    !params.isMainShellReady ||
    params.isEntitlementResolved === false ||
    params.screenHasPublisherContent === false ||
    params.hasBlockingModalOpen === true ||
    params.hasActiveAlertOrNavMessage === true ||
    !params.hasConsent ||
    !params.isOnline
  ) {
    return false;
  }

  return shouldShowAds(params.subscriptionSummary, {
    isProFlag: params.isProFlag,
    creditsAdFreeActive: params.creditsAdFreeActive,
    activeOrgSubscriptionState: params.activeOrgSubscriptionState,
  });
}

export type MonetagSyncOutcome = 'injected' | 'already-loaded' | 'removed' | 'idle';

export interface MinimalDomNode {
  parentNode: { removeChild(child: MinimalDomNode): unknown } | null;
  remove?: () => void;
  id?: string;
  src?: string;
  async?: boolean;
  referrerPolicy?: string;
  getAttribute?(name: string): string | null;
  setAttribute?(name: string, value: string): void;
}

export interface MinimalDocumentLike {
  body?: { appendChild(child: MinimalDomNode): unknown } | null;
  head?: { appendChild(child: MinimalDomNode): unknown } | null;
  documentElement?: { appendChild(child: MinimalDomNode): unknown } | null;
  createElement(tagName: string): MinimalDomNode;
  querySelectorAll(selector: string): ArrayLike<MinimalDomNode>;
}

const MONETAG_SCRIPT_SELECTOR = [
  `script#${MONETAG_SCRIPT_ID}`,
  `script#${MONETAG_VIGNETTE_SCRIPT_ID}`,
  'script[src*="nap5k.com/tag.min.js"]',
  'script[src*="jhnwr.com/400/"]',
  `script[data-zone="${MONETAG_ZONE_ID}"]`,
  `script[data-zone="${MONETAG_VIGNETTE_ZONE_ID}"]`,
].join(', ');

const MONETAG_ARTIFACT_SELECTOR = [
  `[data-monetag-zone="${MONETAG_ZONE_ID}"]`,
  `[data-monetag-zone="${MONETAG_VIGNETTE_ZONE_ID}"]`,
  'iframe[src*="nap5k.com"]',
  'iframe[src*="jhnwr.com"]',
  'iframe[src*="rtmark.net"]',
].join(', ');

function removeDomNode(node: MinimalDomNode): void {
  if (typeof node.remove === 'function') {
    node.remove();
  } else if (node.parentNode) {
    node.parentNode.removeChild(node);
  }
}

function getScriptSrc(node: MinimalDomNode): string {
  return node.getAttribute?.('src') || node.src || '';
}

function isManagedZoneScript(node: MinimalDomNode, zone: MonetagZoneConfig): boolean {
  const nodeId = node.id || node.getAttribute?.('id') || '';
  const nodeZone = node.getAttribute?.('data-zone');
  const nodeSrc = getScriptSrc(node);
  return nodeId === zone.scriptId && nodeZone === zone.zoneId && nodeSrc.includes(zone.srcMatch);
}

/**
 * Idempotently injects or tears down both Monetag zones (`12339417` In-Page Push
 * via `https://nap5k.com/tag.min.js` and `12336201` via `https://jhnwr.com/400/12336201`).
 * - Guarantees at most ONE managed `<script>` per active zone in the document
 *   (never duplicates across tab switches or re-renders, and normalizes any bare legacy script).
 * - Immediately removes all Monetag scripts (including bare `<script src="https://jhnwr.com/400/...">`)
 *   and any Monetag iframe/zone artifacts whenever `enabled` transitions to `false`
 *   (PRO/Business/Admin/Org/Ad-Free/Logout/Offline), without touching `<meta name="monetag">`.
 */
export function syncMonetagZoneScript(
  enabled: boolean,
  doc: MinimalDocumentLike | null = typeof document !== 'undefined' ? document : null
): MonetagSyncOutcome {
  if (!doc) return 'idle';

  const existingScripts = Array.from(doc.querySelectorAll(MONETAG_SCRIPT_SELECTOR));

  if (!enabled) {
    const existingArtifacts = Array.from(doc.querySelectorAll(MONETAG_ARTIFACT_SELECTOR));
    if (existingScripts.length === 0 && existingArtifacts.length === 0) {
      return 'idle';
    }
    existingScripts.forEach(removeDomNode);
    existingArtifacts.forEach(removeDomNode);
    return 'removed';
  }

  const mountTarget = doc.body || doc.head || doc.documentElement;
  if (!mountTarget) return 'idle';

  const matchedPrimaries = new Set<MinimalDomNode>();
  const missingZones: MonetagZoneConfig[] = [];

  for (const zone of MONETAG_ACTIVE_ZONES) {
    const primary = existingScripts.find(
      (node) => !matchedPrimaries.has(node) && isManagedZoneScript(node, zone)
    );
    if (primary) {
      matchedPrimaries.add(primary);
    } else {
      missingZones.push(zone);
    }
  }

  // Remove duplicates or unmanaged/bare legacy scripts so each active zone has at most one managed tag
  for (const node of existingScripts) {
    if (!matchedPrimaries.has(node)) {
      removeDomNode(node);
    }
  }

  if (missingZones.length === 0) {
    return 'already-loaded';
  }

  for (const zone of missingZones) {
    const script = doc.createElement('script');
    script.id = zone.scriptId;
    script.src = zone.scriptSrc;
    script.async = true;
    script.referrerPolicy = 'no-referrer-when-downgrade';
    script.setAttribute?.('src', zone.scriptSrc);
    script.setAttribute?.('data-zone', zone.zoneId);
    script.setAttribute?.('data-cfasync', 'false');
    script.setAttribute?.('data-ad-network', 'monetag');
    mountTarget.appendChild(script);
  }

  return 'injected';
}

export function teardownMonetagZoneScript(
  doc: MinimalDocumentLike | null = typeof document !== 'undefined' ? document : null
): MonetagSyncOutcome {
  return syncMonetagZoneScript(false, doc);
}
