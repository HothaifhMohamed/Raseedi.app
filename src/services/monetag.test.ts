import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  MONETAG_ACTIVE_ZONES,
  MONETAG_LEGACY_ZONE_IDS,
  MONETAG_META_VERIFICATION,
  MONETAG_SCRIPT_ID,
  MONETAG_VIGNETTE_SCRIPT_ID,
  MONETAG_VIGNETTE_SCRIPT_SRC,
  MONETAG_VIGNETTE_ZONE_ID,
  MONETAG_ZONE_ID,
  shouldLoadMonetagZone,
  syncMonetagZoneScript,
  teardownMonetagZoneScript,
  type MinimalDocumentLike,
  type MinimalDomNode,
} from './monetag';
import { computeUserSubscriptionSummary } from './subscriptionHelpers';
import { buildCspDirectives } from './serverSecurity';

interface FakeElement extends MinimalDomNode {
  tagName: string;
  attributes: Record<string, string>;
  children: FakeElement[];
  appendChild(child: FakeElement): FakeElement;
  removeChild(child: FakeElement): FakeElement;
}

function createFakeDom(): {
  doc: MinimalDocumentLike;
  head: FakeElement;
  body: FakeElement;
  metaTag: FakeElement;
} {
  const makeEl = (tagName: string): FakeElement => {
    const el: FakeElement = {
      tagName: tagName.toLowerCase(),
      id: '',
      src: '',
      async: false,
      referrerPolicy: '',
      attributes: {},
      children: [],
      parentNode: null,
      getAttribute(name: string) {
        if (name === 'id' && el.id) return el.id;
        if (name === 'src' && (el.attributes.src || el.src)) {
          return el.attributes.src || el.src || null;
        }
        return name in el.attributes ? el.attributes[name] : null;
      },
      setAttribute(name: string, value: string) {
        el.attributes[name] = value;
        if (name === 'id') el.id = value;
        if (name === 'src') el.src = value;
      },
      appendChild(child: FakeElement) {
        child.parentNode = el;
        el.children.push(child);
        return child;
      },
      removeChild(child: FakeElement) {
        const idx = el.children.indexOf(child);
        if (idx >= 0) el.children.splice(idx, 1);
        child.parentNode = null;
        return child;
      },
      remove() {
        if (el.parentNode) {
          el.parentNode.removeChild(el);
        }
      },
    };
    return el;
  };

  const head = makeEl('head');
  const body = makeEl('body');
  const metaTag = makeEl('meta');
  metaTag.setAttribute('name', 'monetag');
  metaTag.setAttribute('content', MONETAG_META_VERIFICATION);
  head.appendChild(metaTag);

  const walk = (root: FakeElement): FakeElement[] => {
    const list: FakeElement[] = [];
    for (const child of root.children) {
      list.push(child, ...walk(child));
    }
    return list;
  };

  const matchesSelector = (el: FakeElement, selector: string): boolean => {
    const parts = selector.split(',').map((s) => s.trim());
    return parts.some((part) => {
      const idMatch = part.match(/^script#(.+)$/);
      if (idMatch) {
        return el.tagName === 'script' && el.id === idMatch[1];
      }
      const srcContainsMatch = part.match(/^([a-z]+)\[src\*="(.+)"\]$/);
      if (srcContainsMatch) {
        const [, tag, needle] = srcContainsMatch;
        return el.tagName === tag && (el.getAttribute('src') || '').includes(needle);
      }
      const scriptZoneMatch = part.match(/^script\[data-zone="(.+)"\]$/);
      if (scriptZoneMatch) {
        return el.tagName === 'script' && el.getAttribute('data-zone') === scriptZoneMatch[1];
      }
      const artifactZoneMatch = part.match(/^\[data-monetag-zone="(.+)"\]$/);
      if (artifactZoneMatch) {
        return el.getAttribute('data-monetag-zone') === artifactZoneMatch[1];
      }
      return false;
    });
  };

  const doc: MinimalDocumentLike = {
    head,
    body,
    createElement: (tagName: string) => makeEl(tagName),
    querySelectorAll: (selector: string) => {
      const all = [...walk(head), ...walk(body)];
      return all.filter((el) => matchesSelector(el, selector));
    },
  };

  return { doc, head, body, metaTag };
}

test('shouldLoadMonetagZone allows Free users only and strictly blocks PRO, Business, Admin, Active Org, Ad-Free, offline, no-consent, and unresolved states', () => {
  const freeSummary = computeUserSubscriptionSummary({ verifiedPro: null, isAdminUser: false });
  const proSummary = computeUserSubscriptionSummary({
    verifiedPro: {
      isPro: true,
      planTier: 'personal_pro',
      billingCycle: 'monthly',
      expiresAt: Date.now() + 30 * 86400000,
    },
  });
  const businessSummary = computeUserSubscriptionSummary({
    verifiedPro: {
      isPro: true,
      planTier: 'business_pro',
      billingCycle: 'yearly',
      expiresAt: Date.now() + 365 * 86400000,
    },
  });
  const adminSummary = computeUserSubscriptionSummary({ verifiedPro: null, isAdminUser: true });

  const eligibleFreeBase = {
    subscriptionSummary: freeSummary,
    isProFlag: false,
    creditsAdFreeActive: false,
    activeOrgSubscriptionState: null,
    hasConsent: true,
    isOnline: true,
    isMainShellReady: true,
    isEntitlementResolved: true,
  };

  // Eligible free user -> allowed
  assert.equal(shouldLoadMonetagZone(eligibleFreeBase), true);

  // Paid / Admin / Active Paid Org -> strictly blocked
  assert.equal(shouldLoadMonetagZone({ ...eligibleFreeBase, subscriptionSummary: proSummary }), false);
  assert.equal(shouldLoadMonetagZone({ ...eligibleFreeBase, subscriptionSummary: businessSummary }), false);
  assert.equal(shouldLoadMonetagZone({ ...eligibleFreeBase, subscriptionSummary: adminSummary }), false);
  assert.equal(shouldLoadMonetagZone({ ...eligibleFreeBase, isProFlag: true }), false);
  assert.equal(shouldLoadMonetagZone({ ...eligibleFreeBase, creditsAdFreeActive: true }), false);
  assert.equal(
    shouldLoadMonetagZone({
      ...eligibleFreeBase,
      activeOrgSubscriptionState: { planTier: 'business_pro', status: 'active', isReadOnly: false },
    }),
    false
  );
  assert.equal(
    shouldLoadMonetagZone({
      ...eligibleFreeBase,
      activeOrgSubscriptionState: { planTier: 'business_pro', status: 'trial', isReadOnly: false },
    }),
    false
  );

  // Read-only expired org falls back to user's own Free status
  assert.equal(
    shouldLoadMonetagZone({
      ...eligibleFreeBase,
      activeOrgSubscriptionState: { planTier: 'business_pro', status: 'expired', isReadOnly: true },
    }),
    true
  );

  // No consent, offline, AuthGate/Splash/Lock, or unresolved entitlement -> strictly blocked
  assert.equal(shouldLoadMonetagZone({ ...eligibleFreeBase, hasConsent: false }), false);
  assert.equal(shouldLoadMonetagZone({ ...eligibleFreeBase, isOnline: false }), false);
  assert.equal(shouldLoadMonetagZone({ ...eligibleFreeBase, isMainShellReady: false }), false);
  assert.equal(shouldLoadMonetagZone({ ...eligibleFreeBase, isEntitlementResolved: false }), false);
});

test('syncMonetagZoneScript injects only zone 12336201 (jhnwr.com) once for Free users, cleans bare/legacy 12339417 scripts & artifacts, and removes all tags when disabled', () => {
  assert.equal(MONETAG_ZONE_ID, '12339417');
  assert.equal(MONETAG_SCRIPT_ID, 'raseedi-monetag-zone-12339417');
  assert.deepEqual(MONETAG_LEGACY_ZONE_IDS, ['12339417']);
  assert.equal(MONETAG_VIGNETTE_ZONE_ID, '12336201');
  assert.equal(MONETAG_VIGNETTE_SCRIPT_SRC, 'https://jhnwr.com/400/12336201');
  assert.equal(MONETAG_VIGNETTE_SCRIPT_ID, 'raseedi-monetag-zone-12336201');
  assert.equal(MONETAG_ACTIVE_ZONES.length, 1);
  assert.equal(MONETAG_ACTIVE_ZONES[0].zoneId, '12336201');
  assert.equal(MONETAG_ACTIVE_ZONES[0].scriptSrc, 'https://jhnwr.com/400/12336201');

  const { doc, head, body, metaTag } = createFakeDom();

  // Disabled initially -> does nothing
  assert.equal(syncMonetagZoneScript(false, doc), 'idle');
  assert.equal(body.children.length, 0);

  // If a bare legacy jhnwr.com script or legacy 12339417 script exists, syncMonetagZoneScript(false) removes it
  const bareLegacyScript = doc.createElement('script') as FakeElement;
  bareLegacyScript.setAttribute('src', 'https://jhnwr.com/400/12336201');
  head.appendChild(bareLegacyScript);
  const legacyZoneScript = doc.createElement('script') as FakeElement;
  legacyZoneScript.setAttribute('id', MONETAG_SCRIPT_ID);
  legacyZoneScript.setAttribute('data-zone', MONETAG_ZONE_ID);
  head.appendChild(legacyZoneScript);
  assert.equal(syncMonetagZoneScript(false, doc), 'removed');
  assert.equal(head.children.filter((el) => el.tagName === 'script').length, 0);
  assert.equal(head.children.includes(metaTag), true);

  // Re-add bare legacy script + legacy 12339417 script, then enable for eligible Free user -> replaces with ONLY zone 12336201
  const bareLegacyScript2 = doc.createElement('script') as FakeElement;
  bareLegacyScript2.setAttribute('src', 'https://jhnwr.com/400/12336201');
  body.appendChild(bareLegacyScript2);
  const legacyZoneScript2 = doc.createElement('script') as FakeElement;
  legacyZoneScript2.setAttribute('id', MONETAG_SCRIPT_ID);
  legacyZoneScript2.setAttribute('data-zone', MONETAG_ZONE_ID);
  body.appendChild(legacyZoneScript2);

  assert.equal(syncMonetagZoneScript(true, doc), 'injected');
  assert.equal(body.children.length, 1);

  const vignette = body.children.find((el) => el.id === 'raseedi-monetag-zone-12336201');
  assert.ok(vignette, 'Zone 12336201 script must be injected for Free users');
  assert.equal(
    body.children.some((el) => el.id === 'raseedi-monetag-zone-12339417' || el.getAttribute('data-zone') === '12339417'),
    false,
    'Legacy zone 12339417 must not remain active'
  );
  assert.equal(vignette.getAttribute('src'), 'https://jhnwr.com/400/12336201');
  assert.equal(vignette.getAttribute('data-zone'), '12336201');
  assert.equal(vignette.getAttribute('data-cfasync'), 'false');
  assert.equal(vignette.async, true);

  // Calling again does NOT duplicate
  assert.equal(syncMonetagZoneScript(true, doc), 'already-loaded');
  assert.equal(body.children.length, 1);

  // Simulate injected Monetag artifacts from legacy 12339417, jhnwr.com, and rtmark.net
  const legacyArtifact = doc.createElement('div');
  legacyArtifact.setAttribute?.('data-monetag-zone', '12339417');
  const iframe2 = doc.createElement('iframe');
  iframe2.setAttribute?.('src', 'https://jhnwr.com/frame?zone=12336201');
  const iframe3 = doc.createElement('iframe');
  iframe3.setAttribute?.('src', 'https://my.rtmark.net/p');
  body.appendChild(legacyArtifact as FakeElement);
  body.appendChild(iframe2 as FakeElement);
  body.appendChild(iframe3 as FakeElement);
  assert.equal(body.children.length, 4);

  // Disable (e.g. user upgrades to PRO or disables ads) -> removes ALL scripts & artifacts, keeps meta verification
  assert.equal(teardownMonetagZoneScript(doc), 'removed');
  assert.equal(body.children.length, 0);
  assert.equal(head.children.includes(metaTag), true);
  assert.equal(metaTag.getAttribute('content'), MONETAG_META_VERIFICATION);
});

test('PRO entitlement states never inject any Monetag script element while Free entitlement loads both zones', () => {
  const proStates = [
    {
      label: 'personal_pro',
      params: {
        subscriptionSummary: computeUserSubscriptionSummary({
          verifiedPro: { isPro: true, planTier: 'personal_pro', billingCycle: 'monthly', expiresAt: Date.now() + 86400000 },
        }),
      },
    },
    {
      label: 'business_pro',
      params: {
        subscriptionSummary: computeUserSubscriptionSummary({
          verifiedPro: { isPro: true, planTier: 'business_pro', billingCycle: 'yearly', expiresAt: Date.now() + 86400000 },
        }),
      },
    },
    {
      label: 'adminOverride',
      params: {
        subscriptionSummary: computeUserSubscriptionSummary({ verifiedPro: null, isAdminUser: true }),
      },
    },
    {
      label: 'creditsAdFreeActive',
      params: {
        subscriptionSummary: computeUserSubscriptionSummary({ verifiedPro: null, isAdminUser: false }),
        creditsAdFreeActive: true,
      },
    },
    {
      label: 'activeOrgSubscription',
      params: {
        subscriptionSummary: computeUserSubscriptionSummary({ verifiedPro: null, isAdminUser: false }),
        activeOrgSubscriptionState: { planTier: 'business_pro' as const, status: 'active', isReadOnly: false },
      },
    },
    {
      label: 'unresolvedEntitlement',
      params: {
        subscriptionSummary: computeUserSubscriptionSummary({ verifiedPro: null, isAdminUser: false }),
        isEntitlementResolved: false,
      },
    },
  ];

  for (const scenario of proStates) {
    const { doc, body } = createFakeDom();
    const allow = shouldLoadMonetagZone({
      hasConsent: true,
      isOnline: true,
      isMainShellReady: true,
      isEntitlementResolved: true,
      ...scenario.params,
    });
    assert.equal(allow, false, `${scenario.label} must not allow Monetag loading`);
    syncMonetagZoneScript(allow, doc);
    assert.equal(body.children.length, 0, `${scenario.label} must inject zero Monetag scripts`);
  }

  // Free user loads ONLY zone 12336201 cleanly
  const { doc: freeDoc, body: freeBody } = createFakeDom();
  const freeAllow = shouldLoadMonetagZone({
    subscriptionSummary: computeUserSubscriptionSummary({ verifiedPro: null, isAdminUser: false }),
    hasConsent: true,
    isOnline: true,
    isMainShellReady: true,
    isEntitlementResolved: true,
  });
  assert.equal(freeAllow, true);
  assert.equal(syncMonetagZoneScript(freeAllow, freeDoc), 'injected');
  assert.equal(freeBody.children.length, 1);
  assert.equal(freeBody.children[0].id, 'raseedi-monetag-zone-12336201');
});

test('CSP in serverSecurity.ts, server.ts, vercel.json, index.html, and App.tsx allow uplcm.com + jhnwr.com, remove Adsterra/deprecated hosts, and keep index.html free of unconditional ad tags', () => {
  const prod = buildCspDirectives({ isProduction: true, allowPreviewFraming: false });
  for (const host of ['https://uplcm.com', 'https://*.uplcm.com', 'https://jhnwr.com']) {
    assert.ok(prod.scriptSrc.includes(host), `scriptSrc must include ${host}`);
    assert.ok(prod.connectSrc.includes(host), `connectSrc must include ${host}`);
    assert.ok(prod.frameSrc.includes(host), `frameSrc must include ${host}`);
  }
  assert.ok(prod.imgSrc.includes('https://uplcm.com'));
  assert.deepEqual(prod.frameAncestors, ["'self'"]);
  assert.ok(prod.scriptSrc.includes('https://pagead2.googlesyndication.com'));

  const allCspText = [
    ...prod.scriptSrc,
    ...prod.connectSrc,
    ...prod.frameSrc,
    ...prod.imgSrc,
  ].join(' ');
  for (const forbidden of ['bauval.org', 'araplhn.org', 'nap5k.com', 'adsterratools.com', 'effectivegatecpm.com', 'highperformanceformat.com']) {
    assert.equal(allCspText.includes(forbidden), false, `CSP must not include ${forbidden}`);
  }

  const vercelConfig = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'vercel.json'), 'utf8')
  ) as { headers?: Array<{ headers?: Array<{ key: string; value: string }> }> };
  const cspHeader = vercelConfig.headers
    ?.flatMap((rule) => rule.headers || [])
    .find((h) => h.key === 'Content-Security-Policy');
  assert.ok(cspHeader);
  assert.ok(cspHeader.value.includes('https://uplcm.com'));
  assert.ok(cspHeader.value.includes('https://*.uplcm.com'));
  assert.ok(cspHeader.value.includes('https://jhnwr.com'));
  assert.ok(cspHeader.value.includes("frame-ancestors 'self'"));
  assert.ok(cspHeader.value.includes('https://pagead2.googlesyndication.com'));
  for (const forbidden of ['bauval.org', 'araplhn.org', 'nap5k.com', 'adsterratools.com', 'effectivegatecpm.com', 'highperformanceformat.com']) {
    assert.equal(cspHeader.value.includes(forbidden), false, `vercel.json CSP must not include ${forbidden}`);
  }

  const serverSrc = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf8');
  assert.ok(serverSrc.includes('buildCspDirectives('));

  // index.html keeps single <meta name="monetag"> verification and does NOT statically hardcode jhnwr.com scripts
  const indexHtml = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
  const metaMatches =
    indexHtml.match(/<meta\s+name="monetag"\s+content="28dce08c56e1ff333a8ef6b51ff91fe0"\s*\/?>/g) ||
    [];
  assert.equal(metaMatches.length, 1);
  assert.equal(indexHtml.includes('jhnwr.com/400/12336201'), false);

  // Legacy Adsterra banner component & service are completely removed
  assert.equal(
    fs.existsSync(path.resolve(process.cwd(), 'src/components/common/AdBanner.tsx')),
    false
  );
  assert.equal(fs.existsSync(path.resolve(process.cwd(), 'src/services/adsterra.ts')), false);

  // App.tsx dynamically gates Monetag via shouldLoadMonetagZone + syncMonetagZoneScript
  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  assert.ok(appSrc.includes('shouldLoadMonetagZone'));
  assert.ok(appSrc.includes('syncMonetagZoneScript'));
  assert.ok(appSrc.includes('teardownMonetagZoneScript'));
});
