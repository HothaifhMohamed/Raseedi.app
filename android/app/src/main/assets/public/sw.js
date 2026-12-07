/**
 * Copyright 2018 Google Inc. All Rights Reserved.
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *     http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

// If the loader is already loaded, just stop.
if (!self.define) {
  let registry = {};

  // Used for `eval` and `importScripts` where we can't get script URL by other means.
  // In both cases, it's safe to use a global var because those functions are synchronous.
  let nextDefineUri;

  const singleRequire = (uri, parentUri) => {
    uri = new URL(uri + ".js", parentUri).href;
    return registry[uri] || (
      
        new Promise(resolve => {
          if ("document" in self) {
            const script = document.createElement("script");
            script.src = uri;
            script.onload = resolve;
            document.head.appendChild(script);
          } else {
            nextDefineUri = uri;
            importScripts(uri);
            resolve();
          }
        })
      
      .then(() => {
        let promise = registry[uri];
        if (!promise) {
          throw new Error(`Module ${uri} didn’t register its module`);
        }
        return promise;
      })
    );
  };

  self.define = (depsNames, factory) => {
    const uri = nextDefineUri || ("document" in self ? document.currentScript.src : "") || location.href;
    if (registry[uri]) {
      // Module is already loading or loaded.
      return;
    }
    let exports = {};
    const require = depUri => singleRequire(depUri, uri);
    const specialDeps = {
      module: { uri },
      exports,
      require
    };
    registry[uri] = Promise.all(depsNames.map(
      depName => specialDeps[depName] || require(depName)
    )).then(deps => {
      factory(...deps);
      return exports;
    });
  };
}
define(['./workbox-430c78aa'], (function (workbox) { 'use strict';

  self.skipWaiting();
  workbox.clientsClaim();
  /**
   * The precacheAndRoute() method efficiently caches and responds to
   * requests for URLs in the manifest.
   * See https://goo.gl/S9QRab
   */
  workbox.precacheAndRoute([{
    "url": "pwa-maskable-512x512.png",
    "revision": "3d2f5e816b5e5dd077768e1476f35e41"
  }, {
    "url": "pwa-512x512.png",
    "revision": "6d23349d47405b7bb2bf1ff58226dee3"
  }, {
    "url": "pwa-192x192.png",
    "revision": "b23b5a27f24c1903aa2fc0747e86e912"
  }, {
    "url": "index.html",
    "revision": "bd8529f5ab470c1fa1825b8f39fc9dca"
  }, {
    "url": "icon-512.png",
    "revision": "6d23349d47405b7bb2bf1ff58226dee3"
  }, {
    "url": "icon-192.png",
    "revision": "b23b5a27f24c1903aa2fc0747e86e912"
  }, {
    "url": "favicon.ico",
    "revision": "8af2fb9e1f4c7cda4392b37521d2ac4f"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "fc8b680f71c66ef9e562aedca0a8e643"
  }, {
    "url": "app-icon.png",
    "revision": "6d23349d47405b7bb2bf1ff58226dee3"
  }, {
    "url": "assets/workbox-window.prod.es5-Bd17z0YL.js",
    "revision": null
  }, {
    "url": "assets/vendor-xlsx-84FKcjrJ.js",
    "revision": null
  }, {
    "url": "assets/vendor-react-BujlNNfb.js",
    "revision": null
  }, {
    "url": "assets/vendor-icons-DqMzuKeA.js",
    "revision": null
  }, {
    "url": "assets/vendor-firebase-BuZDSV0e.js",
    "revision": null
  }, {
    "url": "assets/useScrollRestoration-D03WrleY.js",
    "revision": null
  }, {
    "url": "assets/rolldown-runtime-XKyaHtl9.js",
    "revision": null
  }, {
    "url": "assets/merchantRules-D4wYT01V.js",
    "revision": null
  }, {
    "url": "assets/index-DXxtnmai.css",
    "revision": null
  }, {
    "url": "assets/index-B1b2SKVp.js",
    "revision": null
  }, {
    "url": "assets/csvEscape-B54lk26y.js",
    "revision": null
  }, {
    "url": "assets/WhatsNewModal-CZlAAQtq.js",
    "revision": null
  }, {
    "url": "assets/WalletsPage-Bb-S4bkm.js",
    "revision": null
  }, {
    "url": "assets/WalletDetailPage-DCDH1JFB.js",
    "revision": null
  }, {
    "url": "assets/UpgradeModal-_1m98Isf.js",
    "revision": null
  }, {
    "url": "assets/TransactionsTab-CiNZB13A.js",
    "revision": null
  }, {
    "url": "assets/TransactionModal-COhqmeUO.js",
    "revision": null
  }, {
    "url": "assets/TemplatesTab-C203cNFQ.js",
    "revision": null
  }, {
    "url": "assets/StatisticsTab-DVyf311y.js",
    "revision": null
  }, {
    "url": "assets/SettingsModal-zeXf9jMr.js",
    "revision": null
  }, {
    "url": "assets/RewardedAdModal-C3hbqd5D.js",
    "revision": null
  }, {
    "url": "assets/ReportsModal-BtTjg0ep.js",
    "revision": null
  }, {
    "url": "assets/RaseediCreditsModal-XDFdVDgX.js",
    "revision": null
  }, {
    "url": "assets/OrganizationHubModal-DyL8xc5y.js",
    "revision": null
  }, {
    "url": "assets/OrgMigrationWizardModal-D8WGgNhE.js",
    "revision": null
  }, {
    "url": "assets/OnboardingModal-B1-oEhle.js",
    "revision": null
  }, {
    "url": "assets/MoreMenu-1wFfvEwq.js",
    "revision": null
  }, {
    "url": "assets/MoneyCirclesModal-DwiMMBeE.js",
    "revision": null
  }, {
    "url": "assets/MerchantRulesModal-r5BVJEq8.js",
    "revision": null
  }, {
    "url": "assets/IconRenderer-C1oz5f_L.js",
    "revision": null
  }, {
    "url": "assets/GoalsPage-1Xzb5rOy.js",
    "revision": null
  }, {
    "url": "assets/FilterModal-DXvzFMH2.js",
    "revision": null
  }, {
    "url": "assets/DebtsPage-B0Xg8GAS.js",
    "revision": null
  }, {
    "url": "assets/CurrencyPickerModal-DcTGYPza.js",
    "revision": null
  }, {
    "url": "assets/CreditsContextualPrompt-CxM1veem.js",
    "revision": null
  }, {
    "url": "assets/ConfirmationModal-B50_TUNX.js",
    "revision": null
  }, {
    "url": "assets/CategoriesManagerModal-Csq5u5WA.js",
    "revision": null
  }, {
    "url": "assets/BudgetPage-DAmM1A1o.js",
    "revision": null
  }, {
    "url": "assets/BackupModal-D_nYJQM-.js",
    "revision": null
  }, {
    "url": "assets/AppContext-BDI7nG7I.js",
    "revision": null
  }, {
    "url": "assets/AdminCodePanelModal-DYJMRnjr.js",
    "revision": null
  }, {
    "url": "assets/aistudio/app-icon_91b2aefa.png",
    "revision": null
  }, {
    "url": "app-icon.png",
    "revision": "6d23349d47405b7bb2bf1ff58226dee3"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "fc8b680f71c66ef9e562aedca0a8e643"
  }, {
    "url": "favicon.ico",
    "revision": "8af2fb9e1f4c7cda4392b37521d2ac4f"
  }, {
    "url": "icon-192.png",
    "revision": "b23b5a27f24c1903aa2fc0747e86e912"
  }, {
    "url": "icon-512.png",
    "revision": "6d23349d47405b7bb2bf1ff58226dee3"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "3d2f5e816b5e5dd077768e1476f35e41"
  }, {
    "url": "manifest.json",
    "revision": "f7aa7ca874449ea6626d4394c5148bbe"
  }], {});
  workbox.cleanupOutdatedCaches();
  workbox.registerRoute(new workbox.NavigationRoute(workbox.createHandlerBoundToURL("/index.html"), {
    denylist: [/^\/ads\.txt$/, /^\/api\//, /^\/version\.json$/]
  }));
  workbox.registerRoute(/\/version\.json(\?.*)?$/i, new workbox.NetworkOnly(), 'GET');
  workbox.registerRoute(/\/manifest\.json$/i, new workbox.NetworkFirst({
    "cacheName": "raseedi-manifest",
    "networkTimeoutSeconds": 3,
    plugins: [new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');

}));
