import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  ANDROID_APK_ASSET_NAME,
  ANDROID_DOWNLOAD_URL,
  DOWNLOADS_PAGE_PATH,
  LIVE_APP_HOST,
  LIVE_APP_ORIGIN,
  MOBILE_DOWNLOAD_NOTICE_STORAGE_KEY,
  classifyExternalUrl,
  computeOfflineTransition,
  isMobileWebUserAgent,
  parseDeepLinkUrl,
  resolveAndroidBackAction,
  resolveBiometricLockAction,
  resolveBiometricSettingState,
  shouldShowMobileDownloadNotice,
} from './androidPlatform.ts';

const ROOT = process.cwd();
const readRepoFile = (relPath: string) =>
  fs.readFileSync(path.join(ROOT, relPath), 'utf8');

describe('androidPlatform: classifyExternalUrl', () => {
  it('keeps live Raseedi HTTPS URLs, relative paths, and hashes internal', () => {
    assert.equal(classifyExternalUrl(`${LIVE_APP_ORIGIN}/downloads`), 'internal');
    assert.equal(classifyExternalUrl(`${LIVE_APP_ORIGIN}/`), 'internal');
    assert.equal(classifyExternalUrl('/budget'), 'internal');
    assert.equal(classifyExternalUrl('/downloads'), 'internal');
    assert.equal(classifyExternalUrl('#features'), 'internal');
  });

  it('routes WhatsApp, social, GitHub, and other external hosts outside WebView', () => {
    assert.equal(classifyExternalUrl('https://wa.me/201000000000'), 'external');
    assert.equal(
      classifyExternalUrl('https://api.whatsapp.com/send?phone=201000000000'),
      'external'
    );
    assert.equal(classifyExternalUrl('whatsapp://send?text=hi'), 'external');
    assert.equal(classifyExternalUrl('https://facebook.com/raseedi'), 'external');
    assert.equal(classifyExternalUrl('https://www.instagram.com/raseedi'), 'external');
    assert.equal(classifyExternalUrl('https://t.me/raseedi'), 'external');
    assert.equal(classifyExternalUrl(ANDROID_DOWNLOAD_URL), 'external');
    assert.equal(classifyExternalUrl('https://example-ad-network.test/offer'), 'external');
    assert.equal(classifyExternalUrl(`http://${LIVE_APP_HOST}/`), 'external');
    assert.equal(classifyExternalUrl('//evil.example/path'), 'external');
    assert.equal(classifyExternalUrl('mailto:support@raseedi.app'), 'external');
    assert.equal(classifyExternalUrl('tel:+201000000000'), 'external');
  });

  it('blocks empty, malformed, and unsafe schemes', () => {
    assert.equal(classifyExternalUrl(''), 'unsafe');
    assert.equal(classifyExternalUrl(null), 'unsafe');
    assert.equal(classifyExternalUrl('javascript:alert(1)'), 'unsafe');
    assert.equal(classifyExternalUrl('data:text/html,<h1>x</h1>'), 'unsafe');
    assert.equal(classifyExternalUrl('vbscript:msgbox(1)'), 'unsafe');
    assert.equal(classifyExternalUrl('file:///etc/passwd'), 'unsafe');
    assert.equal(classifyExternalUrl('blob:https://raseedi-app-steel.vercel.app/1'), 'unsafe');
    assert.equal(classifyExternalUrl('not-a-valid-url'), 'unsafe');
  });
});

describe('androidPlatform: parseDeepLinkUrl', () => {
  it('allows valid HTTPS live host and custom raseedi:// scheme routes', () => {
    const downloadsHttps = parseDeepLinkUrl(`${LIVE_APP_ORIGIN}/downloads`);
    assert.deepEqual(downloadsHttps, {
      allowed: true,
      targetPath: '/downloads',
      publicSection: 'downloads',
    });

    const privacyHttps = parseDeepLinkUrl(`${LIVE_APP_ORIGIN}/privacy/`);
    assert.deepEqual(privacyHttps, {
      allowed: true,
      targetPath: '/privacy',
      publicSection: 'privacy',
    });

    const walletsHttps = parseDeepLinkUrl(`${LIVE_APP_ORIGIN}/wallets`);
    assert.deepEqual(walletsHttps, {
      allowed: true,
      targetPath: '/wallets',
    });

    const customDownloads = parseDeepLinkUrl('raseedi://downloads');
    assert.deepEqual(customDownloads, {
      allowed: true,
      targetPath: '/downloads',
      publicSection: 'downloads',
    });

    const customOpenBudget = parseDeepLinkUrl('raseedi://open/budget');
    assert.deepEqual(customOpenBudget, {
      allowed: true,
      targetPath: '/budget',
    });
  });

  it('rejects wrong hosts, unsafe schemes, traversal, and unknown routes', () => {
    assert.deepEqual(parseDeepLinkUrl(''), { allowed: false, reason: 'EMPTY' });
    assert.deepEqual(parseDeepLinkUrl('javascript:alert(1)'), {
      allowed: false,
      reason: 'UNSAFE_SCHEME',
    });
    assert.deepEqual(parseDeepLinkUrl(`http://${LIVE_APP_HOST}/downloads`), {
      allowed: false,
      reason: 'UNSAFE_SCHEME',
    });
    assert.deepEqual(parseDeepLinkUrl('https://evil.example/downloads'), {
      allowed: false,
      reason: 'DISALLOWED_HOST',
    });
    assert.deepEqual(parseDeepLinkUrl(`${LIVE_APP_ORIGIN}/../admin`), {
      allowed: false,
      reason: 'UNSAFE_PATH',
    });
    assert.deepEqual(parseDeepLinkUrl(`${LIVE_APP_ORIGIN}/unknown-secret-page`), {
      allowed: false,
      reason: 'UNKNOWN_ROUTE',
    });
  });
});

describe('androidPlatform: resolveAndroidBackAction', () => {
  it('follows strict priority: close_modal -> history_back -> exit_app', () => {
    assert.equal(
      resolveAndroidBackAction({
        hasOpenModal: true,
        canGoBackInHistory: true,
        isAtRoot: false,
      }),
      'close_modal'
    );
    assert.equal(
      resolveAndroidBackAction({
        hasOpenModal: false,
        canGoBackInHistory: true,
        isAtRoot: false,
      }),
      'history_back'
    );
    assert.equal(
      resolveAndroidBackAction({
        hasOpenModal: false,
        canGoBackInHistory: true,
        isAtRoot: true,
      }),
      'exit_app'
    );
    assert.equal(
      resolveAndroidBackAction({
        hasOpenModal: false,
        canGoBackInHistory: false,
        isAtRoot: false,
      }),
      'exit_app'
    );
  });
});

describe('androidPlatform: mobile download notice eligibility', () => {
  const baseEligible = {
    isNative: false,
    isMobileViewportOrUA: true,
    isDownloadsPage: false,
    alreadyShownOrDismissed: false,
    isNotificationPrimerVisible: false,
    isOverlayOpen: false,
  };

  it('shows once on mobile web only and never stacks or repeats', () => {
    assert.equal(shouldShowMobileDownloadNotice(baseEligible), true);
    assert.equal(shouldShowMobileDownloadNotice({ ...baseEligible, isNative: true }), false);
    assert.equal(
      shouldShowMobileDownloadNotice({ ...baseEligible, isMobileViewportOrUA: false }),
      false
    );
    assert.equal(
      shouldShowMobileDownloadNotice({ ...baseEligible, isDownloadsPage: true }),
      false
    );
    assert.equal(
      shouldShowMobileDownloadNotice({ ...baseEligible, alreadyShownOrDismissed: true }),
      false
    );
    assert.equal(
      shouldShowMobileDownloadNotice({ ...baseEligible, isNotificationPrimerVisible: true }),
      false
    );
    assert.equal(
      shouldShowMobileDownloadNotice({ ...baseEligible, isOverlayOpen: true }),
      false
    );
  });

  it('detects mobile web user agents conservatively', () => {
    assert.equal(isMobileWebUserAgent('Mozilla/5.0 (Linux; Android 14; Pixel 8) Mobile'), true);
    assert.equal(isMobileWebUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)'), true);
    assert.equal(isMobileWebUserAgent('Mozilla/5.0 (X11; Linux x86_64) Chrome/130.0.0.0'), false);
    assert.equal(isMobileWebUserAgent(''), false);
  });
});

describe('androidPlatform: biometric lock & setting invariants', () => {
  const baseEligible = {
    isNative: true,
    isPinEnabled: true,
    isBiometricEnabled: true,
    isBiometricAvailable: true,
    biometricFailedOrUnavailable: false,
    isPinLockedOut: false,
  };

  it('offers biometric only when native, PIN set, opted in, available, and not failed/locked out', () => {
    assert.equal(resolveBiometricLockAction(baseEligible), 'offer_biometric');
    assert.equal(resolveBiometricLockAction({ ...baseEligible, isNative: false }), 'pin_only');
    assert.equal(resolveBiometricLockAction({ ...baseEligible, isPinEnabled: false }), 'pin_only');
    assert.equal(
      resolveBiometricLockAction({ ...baseEligible, isBiometricEnabled: false }),
      'pin_only'
    );
    assert.equal(
      resolveBiometricLockAction({ ...baseEligible, isBiometricAvailable: false }),
      'pin_only'
    );
    assert.equal(
      resolveBiometricLockAction({ ...baseEligible, biometricFailedOrUnavailable: true }),
      'pin_only'
    );
    assert.equal(resolveBiometricLockAction({ ...baseEligible, isPinLockedOut: true }), 'pin_only');
  });

  it('forces biometric off when PIN is disabled', () => {
    assert.equal(
      resolveBiometricSettingState({ isPinEnabled: false, requestedEnabled: true }),
      false
    );
    assert.equal(
      resolveBiometricSettingState({ isPinEnabled: true, requestedEnabled: true }),
      true
    );
    assert.equal(
      resolveBiometricSettingState({ isPinEnabled: true, requestedEnabled: false }),
      false
    );
  });
});

describe('androidPlatform: offline transition', () => {
  it('computes banner visibility and auto-recovery cleanly', () => {
    assert.deepEqual(computeOfflineTransition(true, false), {
      isOnline: false,
      showOfflineBanner: true,
      shouldAutoRecover: false,
    });
    assert.deepEqual(computeOfflineTransition(false, false), {
      isOnline: false,
      showOfflineBanner: true,
      shouldAutoRecover: false,
    });
    assert.deepEqual(computeOfflineTransition(false, true), {
      isOnline: true,
      showOfflineBanner: false,
      shouldAutoRecover: true,
    });
    assert.deepEqual(computeOfflineTransition(true, true), {
      isOnline: true,
      showOfflineBanner: false,
      shouldAutoRecover: false,
    });
  });
});

describe('androidPlatform: repository & security configuration invariants', () => {
  it('keeps fixed APK download URL, asset name, and storage key', () => {
    assert.equal(DOWNLOADS_PAGE_PATH, '/downloads');
    assert.equal(ANDROID_APK_ASSET_NAME, 'raseedi.apk');
    assert.equal(
      ANDROID_DOWNLOAD_URL,
      'https://github.com/HothaifhMohamed/Raseedi.app/releases/latest/download/raseedi.apk'
    );
    assert.equal(MOBILE_DOWNLOAD_NOTICE_STORAGE_KEY, 'raseedi_android_download_notice_v1');
  });

  it('configures Capacitor live site securely with Arabic-only label, safe plugin whitelist, and offline fallback', () => {
    const capConfig = readRepoFile('capacitor.config.ts');
    assert.ok(capConfig.includes("appName: 'رَصِيدِي'"));
    assert.equal(capConfig.includes("appName: 'Raseedi'"), false);
    assert.equal(capConfig.includes('Raseedi /'), false);
    assert.ok(capConfig.includes(`'${LIVE_APP_ORIGIN}/'`));
    assert.ok(capConfig.includes('url: LIVE_SITE_URL'));
    assert.ok(capConfig.includes('cleartext: false'));
    assert.ok(capConfig.includes('allowMixedContent: false'));
    assert.ok(capConfig.includes(`'${LIVE_APP_HOST}'`));
    assert.ok(capConfig.includes("errorPath: 'offline.html'"));
    assert.ok(capConfig.includes('includePlugins:'));
    assert.equal(capConfig.includes("'@capacitor/push-notifications'"), false);
    assert.equal(capConfig.includes("'@capgo/capacitor-native-biometric'"), false);
    assert.ok(capConfig.includes('launchAutoHide: true'));
    assert.ok(capConfig.includes('launchShowDuration: 3000'));
    assert.ok(capConfig.includes('backgroundColor:'));
  });

  it('keeps native startup minimal and crash-free across MainActivity, Manifest, styles, gradle, plugins, and icons', () => {
    const mainActivity = readRepoFile('android/app/src/main/java/com/raseedi/app/MainActivity.java');
    assert.ok(mainActivity.includes('public class MainActivity extends BridgeActivity'));
    assert.equal(mainActivity.includes('MobileAds'), false);
    assert.equal(mainActivity.includes('EdgeToEdge'), false);

    const manifest = readRepoFile('android/app/src/main/AndroidManifest.xml');
    assert.equal(manifest.includes('com.google.android.gms.ads.INTEGRATION_MANAGER'), false);
    assert.ok(manifest.includes('android:label="@string/app_name"'));

    const strings = readRepoFile('android/app/src/main/res/values/strings.xml');
    assert.ok(strings.includes('<string name="app_name">رَصِيدِي</string>'));
    assert.ok(strings.includes('<string name="title_activity_main">رَصِيدِي</string>'));
    assert.equal(strings.includes('Raseedi'), false);

    const styles = readRepoFile('android/app/src/main/res/values/styles.xml');
    assert.ok(styles.includes('postSplashScreenTheme'));
    assert.ok(styles.includes('<item name="windowSplashScreenBackground">#08423E</item>'));
    assert.ok(styles.includes('windowSplashScreenAnimatedIcon'));
    assert.equal(styles.includes('android:background">@drawable/splash'), false);

    const proguard = readRepoFile('android/app/proguard-rules.pro');
    assert.ok(proguard.includes('com.getcapacitor.**'));
    assert.ok(proguard.includes('com.raseedi.app.MainActivity'));
    assert.equal(proguard.includes('MobileAds'), false);

    const varsGradle = readRepoFile('android/variables.gradle');
    assert.ok(/compileSdkVersion\s*=\s*37\b/.test(varsGradle));
    assert.ok(/targetSdkVersion\s*=\s*35\b/.test(varsGradle));
    assert.ok(/minSdkVersion\s*=\s*26\b/.test(varsGradle));

    const buildGradle = readRepoFile('android/app/build.gradle');
    assert.ok(buildGradle.includes('targetSdkVersion rootProject.ext.targetSdkVersion'));
    assert.equal(buildGradle.includes('play-services-ads'), false);
    assert.ok(/minifyEnabled\s+false\b/.test(buildGradle));
    assert.ok(/versionCode\s+3\b/.test(buildGradle));
    assert.ok(/versionName\s+"1\.0\.2"/.test(buildGradle));

    const pluginsJson = JSON.parse(readRepoFile('android/app/src/main/assets/capacitor.plugins.json'));
    assert.ok(Array.isArray(pluginsJson) && pluginsJson.length === 7);
    assert.equal(
      pluginsJson.some((p: { pkg?: string }) => p.pkg === '@capacitor/push-notifications'),
      false
    );
    assert.equal(
      pluginsJson.some((p: { pkg?: string }) => p.pkg === '@capgo/capacitor-native-biometric'),
      false
    );

    const settingsGradle = readRepoFile('android/capacitor.settings.gradle');
    assert.equal(settingsGradle.includes('capacitor-push-notifications'), false);
    const capBuildGradle = readRepoFile('android/app/capacitor.build.gradle');
    assert.equal(capBuildGradle.includes('capacitor-push-notifications'), false);

    const iconBg = readRepoFile('android/app/src/main/res/values/ic_launcher_background.xml');
    assert.ok(iconBg.includes('<color name="ic_launcher_background">#08423E</color>'));
    assert.equal(iconBg.includes('#F5EFE3'), false);

    for (const adaptive of [
      'android/app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml',
      'android/app/src/main/res/mipmap-anydpi-v26/ic_launcher_round.xml',
    ]) {
      const xml = readRepoFile(adaptive);
      assert.ok(xml.includes('<background'));
      assert.ok(xml.includes('<foreground'));
      assert.ok(xml.includes('<monochrome'));
    }

    for (const density of ['mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi']) {
      for (const file of [
        'ic_launcher.png',
        'ic_launcher_round.png',
        'ic_launcher_foreground.png',
        'ic_launcher_monochrome.png',
      ]) {
        assert.ok(
          fs.existsSync(path.join(ROOT, `android/app/src/main/res/mipmap-${density}/${file}`)),
          `Missing mipmap-${density}/${file}`
        );
      }
    }
  });

  it('keeps native JS plugins dynamically imported, push/biometric deferred, and SW/reload skipped on native', () => {
    const nativeShell = readRepoFile('src/services/nativeShell.ts');
    assert.equal(/^import .* from '@capacitor\/(app|browser|filesystem|network|share|splash-screen)'/m.test(nativeShell), false);
    assert.equal(/^import .* from '@capgo\/capacitor-native-biometric'/m.test(nativeShell), false);
    assert.ok(nativeShell.includes("import('@capacitor/splash-screen')"));
    assert.ok(nativeShell.includes("import('@capacitor/app')"));
    assert.ok(nativeShell.includes('isStartupReady'));
    assert.ok(nativeShell.includes('activeBackButtonRegistrations'));

    const pkg = JSON.parse(readRepoFile('package.json'));
    assert.equal(pkg.dependencies?.['@capacitor/push-notifications'], undefined);
    assert.equal(pkg.devDependencies?.['@capacitor/push-notifications'], undefined);

    const lockRaw = readRepoFile('package-lock.json');
    assert.equal(lockRaw.includes('@capacitor/push-notifications'), false);

    const capIntegration = readRepoFile('src/services/capacitorIntegration.ts');
    assert.equal(/^import .* from '@capacitor\/(camera|push-notifications)'/m.test(capIntegration), false);
    assert.equal(capIntegration.includes('@capacitor/push-notifications'), false);
    assert.equal(capIntegration.includes('void requestCapacitorPushPermission();'), false);

    const appUpdate = readRepoFile('src/services/appUpdate.ts');
    assert.ok(appUpdate.includes('isNativeCapacitorRuntime()'));

    const initScript = readRepoFile('public/raseedi-init.js');
    assert.ok(initScript.includes('isNativePlatform'));

    const offlineHtml = readRepoFile('public/offline.html');
    assert.ok(offlineHtml.includes('COOLDOWN_KEY'));
    assert.ok(offlineHtml.includes('navigator.onLine === false'));

    const appSrc = readRepoFile('src/App.tsx');
    assert.ok(appSrc.includes('backButtonCallbacksRef'));
    assert.ok(appSrc.includes('isStartupReady: () => !isLoading'));
  });

  it('verifies CI workflow runs cap sync, checks safe plugins, verifies APK badging, and runs emulator smoke test', () => {
    const wf = readRepoFile('.github/workflows/android-release.yml');
    assert.ok(wf.includes("NODE_VERSION: '24'"));
    assert.ok(wf.includes('npm run build'));
    assert.ok(wf.includes('npx cap sync android'));
    assert.ok(wf.includes('Verify synced Capacitor assets and plugin list'));
    assert.ok(wf.includes('android/app/src/main/assets/public/offline.html'));
    assert.ok(wf.includes('android/app/src/main/assets/capacitor.config.json'));
    assert.ok(wf.includes('Duplicate plugin classpath'));
    assert.ok(wf.includes('PushNotificationsPlugin'));
    assert.ok(wf.includes('Verify APK badging, English label, version, and safe plugin classes'));
    assert.ok(wf.includes("versionCode='3'"));
    assert.ok(wf.includes("versionName='1.0.2'"));
    assert.ok(wf.includes("application-label:'Raseedi'"));
    assert.ok(wf.includes('MobileAdsInitProvider'));
    assert.ok(wf.includes('FirebaseInitProvider'));
    assert.ok(wf.includes('Smoke test APK launch on Android emulator'));
    assert.ok(wf.includes('reactivecircus/android-emulator-runner@v2'));
    assert.ok(wf.includes('pidof com.raseedi.app'));
    assert.ok(wf.includes('ANDROID_SIGNING_PASSPHRASE'));
    assert.ok(wf.includes('.github/signing/raseedi-release.tar.gz.enc'));
    assert.ok(wf.includes('apksigner'));
    assert.ok(wf.includes('verify --verbose --print-certs raseedi.apk'));
    assert.ok(wf.includes("RELEASE_TAG: 'android-latest'"));
    assert.ok(wf.includes('releases/download/${RELEASE_TAG}/raseedi.apk'));

    const syncIdx = wf.indexOf('npx cap sync android');
    const verifyIdx = wf.indexOf('Verify synced Capacitor assets and plugin list');
    const gradleIdx = wf.indexOf('./gradlew assembleRelease');
    const badgingIdx = wf.indexOf('Verify APK badging, English label, version, and safe plugin classes');
    const smokeIdx = wf.indexOf('Smoke test APK launch on Android emulator');
    const uploadIdx = wf.indexOf('Upload workflow artifact');
    assert.ok(syncIdx > 0 && verifyIdx > syncIdx && gradleIdx > verifyIdx);
    assert.ok(badgingIdx > gradleIdx && smokeIdx > badgingIdx && uploadIdx > smokeIdx);
  });

  it('exposes /downloads in sitemap.xml and excludes static/SEO routes in vercel.json', () => {
    const sitemap = readRepoFile('public/sitemap.xml');
    assert.ok(sitemap.includes(`${LIVE_APP_ORIGIN}/downloads`));

    const vercelConfig = JSON.parse(readRepoFile('vercel.json'));
    const source: string = vercelConfig.rewrites[0].source;
    assert.ok(source.includes('downloads$'));
    assert.ok(source.includes('\\.well-known/'));
    assert.ok(source.includes('offline\\.html'));
    assert.ok(source.includes('ads\\.txt'));
  });

  it('keeps assetlinks.json valid with a real SHA-256 certificate fingerprint', () => {
    const raw = readRepoFile('public/.well-known/assetlinks.json');
    const parsed = JSON.parse(raw);
    assert.ok(Array.isArray(parsed) && parsed.length === 1);
    assert.ok(parsed[0].relation.includes('delegate_permission/common.handle_all_urls'));
    assert.equal(parsed[0].target.namespace, 'android_app');
    assert.equal(parsed[0].target.package_name, 'com.raseedi.app');
    const fps: unknown = parsed[0].target.sha256_cert_fingerprints;
    assert.ok(Array.isArray(fps) && fps.length >= 1);
    const sha256ColonRegex = /^(?:[0-9A-F]{2}:){31}[0-9A-F]{2}$/;
    for (const fp of fps) {
      assert.equal(typeof fp, 'string');
      assert.match(fp as string, sha256ColonRegex);
      assert.notEqual(fp, '00:'.repeat(31) + '00');
    }
  });

  it('removes push registration token logging from capacitorIntegration.ts', () => {
    const capIntegration = readRepoFile('src/services/capacitorIntegration.ts');
    assert.equal(capIntegration.includes('Push registration token'), false);
    assert.equal(/console\.(log|info|warn|error)\([^)]*token\.value/.test(capIntegration), false);
  });
});
