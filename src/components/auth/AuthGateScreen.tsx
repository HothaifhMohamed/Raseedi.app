import React, { useCallback, useEffect, useState } from 'react';
import {
  Cloud,
  ShieldCheck,
  UserRound,
  Loader2,
  AlertCircle,
  Globe,
  Sun,
  Moon,
  Wallet,
  PieChart,
  Users,
  WifiOff,
  Building2,
  RefreshCw,
  ChevronDown,
  Headphones,
  FileText,
  HelpCircle,
  BookOpen,
  Lightbulb,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Database,
  Cookie,
  FileCheck,
  Mail,
  MessageCircle,
  ExternalLink,
  CheckCircle2,
  Sparkles,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { auth } from '../../services/firebase';
import { SUPPORT_CONFIG } from '../../constants/support';
import {
  buildPublicRouteUrl,
  FINANCIAL_PLANNING_TIPS,
  parsePublicRouteFromLocation,
  PUBLISHER_CAPABILITY_GUIDES,
  type PublicRouteSection,
} from '../../services/publicRoutes';
import { getSystemPrefersDark, resolveEffectiveDarkMode } from '../../services/workspaceSync';
import { formatFirestoreErrorForDisplay } from '../../services/safeRecovery';
import { BrandLogo } from '../common/BrandLogo';
import { DirectPWAInstallButton } from '../common/PWAInstallPrompt';
import { PublicSEOContent } from './PublicSEOContent';
import { SupportAndLegalModal } from '../more/SupportAndLegalModal';

interface FeatureHighlight {
  icon: React.ComponentType<{ className?: string }>;
  titleAr: string;
  titleEn: string;
  descAr: string;
  descEn: string;
}

interface FaqItem {
  id: string;
  questionAr: string;
  questionEn: string;
  answerAr: string;
  answerEn: string;
}

const KEY_FEATURES: FeatureHighlight[] = [
  {
    icon: Wallet,
    titleAr: 'المحافظ والأصول',
    titleEn: 'Wallets & Assets',
    descAr: 'فصل واضح بين السيولة المتاحة للصرف والمدخرات والأصول وصافي الثروة والمحافظ المستثناة.',
    descEn: 'Clear separation between spendable liquidity, savings, assets, net worth, and excluded accounts.',
  },
  {
    icon: PieChart,
    titleAr: 'الميزانيات والتقارير',
    titleEn: 'Budgets & Insights',
    descAr: 'حدود صرف شهرية وفق يوم الراتب، تنبيهات مبكرة، وتحليلات مرئية للتدفقات النقدية.',
    descEn: 'Custom-cycle monthly limits, early alerts, and visual cashflow analytics.',
  },
  {
    icon: Users,
    titleAr: 'الجمعيات والديون',
    titleEn: 'Money Circles & Debts',
    descAr: 'تنظيم الجمعيات المالية، متابعة الأقساط والالتزامات، وتذكيرات الاستحقاق.',
    descEn: 'Track money circles (ROSCAs), installments, debts, and due-date reminders.',
  },
  {
    icon: WifiOff,
    titleAr: 'يعمل بدون إنترنت',
    titleEn: 'Offline-First & Multi-Currency',
    descAr: 'سجّل معاملاتك بعملات متعددة في أي وقت وتُزامَن تلقائياً عند الاتصال.',
    descEn: 'Log multi-currency entries anytime offline with automatic sync on reconnect.',
  },
  {
    icon: Building2,
    titleAr: 'مساحات عمل للشركات',
    titleEn: 'Business Workspaces',
    descAr: 'إدارة حسابات الفرق، الصلاحيات، الاعتمادات، وسندات القبض والصرف.',
    descEn: 'Manage team workspaces, role permissions, approvals, and formal vouchers.',
  },
  {
    icon: RefreshCw,
    titleAr: 'نسخ سحابي تلقائي',
    titleEn: 'Automatic Cloud Backups',
    descAr: 'حفظ سحابي سريع بعد المعاملات مع الاحتفاظ بآخر 7 نسخ وتصدير JSON/CSV.',
    descEn: 'Fast post-transaction cloud snapshots (last 7 kept) plus JSON/CSV exports.',
  },
];

const QUICK_FAQS: FaqItem[] = [
  {
    id: 'free',
    questionAr: 'هل تطبيق رَصِيدِي مجاني للاستخدام؟',
    questionEn: 'Is Raseedi free to use?',
    answerAr:
      'نعم، يمكنك استخدام المزايا الأساسية للمحافظ والمصاريف والميزانيات والجمعيات مجاناً، مع إمكانية الترقية الاختيارية إلى باقة PRO أو Business لإزالة الإعلانات وفتح أدوات متقدمة.',
    answerEn:
      'Yes. Core expense tracking, wallets, budgets, and money circles are free to use, with optional PRO and Business plans for an ad-free experience and advanced team tools.',
  },
  {
    id: 'privacy',
    questionAr: 'أين تُحفظ بياناتي المالية وهل هي آمنة؟',
    questionEn: 'Where is my financial data stored and is it private?',
    answerAr:
      'في وضع الزائر تبقى بياناتك محلياً على متصفحك فقط عبر IndexedDB وlocalStorage. وعند تسجيل الدخول بحساب جوجل تُحفظ بياناتك في مساحة سحابية معزولة خاصة بحسابك فقط، ولا نبيع أو نشارك سجلاتك المالية مع أي طرف ثالث.',
    answerEn:
      'In Guest Mode, all data stays strictly on your browser via IndexedDB and localStorage. When signed in with Google, your records sync to your isolated cloud space and are never sold or shared with third parties.',
  },
  {
    id: 'offline',
    questionAr: 'هل يعمل التطبيق بدون اتصال بالإنترنت؟',
    questionEn: 'Does Raseedi work offline?',
    answerAr:
      'نعم، يمكنك تثبيت التطبيق كتطبيق ويب (PWA) وتسجيل معاملاتك دون إنترنت، وعند عودة الاتصال تتم مزامنة النسخة الاحتياطية السحابية تلقائياً.',
    answerEn:
      'Yes. You can install Raseedi as a PWA, log transactions offline, and your cloud backup syncs automatically once connectivity returns.',
  },
  {
    id: 'workspaces',
    questionAr: 'هل يمكنني الفصل بين مصاريفي الشخصية وحسابات شركتي؟',
    questionEn: 'Can I separate personal expenses from company finances?',
    answerAr:
      'بالتأكيد. يوفر رَصِيدِي مساحات عمل مستقلة تماماً تتيح لك التبديل بسلاسة بين حسابك الشخصي وحسابات المؤسسة دون تداخل في الأرصدة أو التقارير.',
    answerEn:
      'Yes. Raseedi provides fully isolated workspaces so you can switch seamlessly between your personal finances and business accounts without mixing balances or reports.',
  },
];

interface AuthGateScreenProps {
  initialSection?: PublicRouteSection;
}

export const AuthGateScreen: React.FC<AuthGateScreenProps> = ({ initialSection }) => {
  const {
    user,
    signInWithGoogleAccount,
    enterGuestMode,
    loadDemoData,
    cloudSyncError,
    settings,
    updateSettings,
    isRTL,
  } = useApp();

  const [isSigningIn, setIsSigningIn] = useState(false);
  const [signInFailedFallback, setSignInFailedFallback] = useState(false);
  const [openFaqId, setOpenFaqId] = useState<string | null>(QUICK_FAQS[0].id);
  const [legalModalState, setLegalModalState] = useState<{
    isOpen: boolean;
    tab: 'support' | 'legal';
  }>({ isOpen: false, tab: 'legal' });
  const [publicSection, setPublicSection] = useState<PublicRouteSection>(() =>
    initialSection || (typeof window !== 'undefined'
      ? parsePublicRouteFromLocation(window.location.pathname, window.location.hash)
      : 'overview')
  );

  // Sync URL back/forward navigation across public pages (/privacy, /terms, /about, /support, /guide)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncFromUrl = () => {
      setPublicSection(
        parsePublicRouteFromLocation(window.location.pathname, window.location.hash)
      );
    };
    window.addEventListener('popstate', syncFromUrl);
    window.addEventListener('hashchange', syncFromUrl);
    return () => {
      window.removeEventListener('popstate', syncFromUrl);
      window.removeEventListener('hashchange', syncFromUrl);
    };
  }, []);

  // Sync document.title per public route section
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const titles: Record<PublicRouteSection, string> = {
      overview: 'رصيدي | تطبيق تتبع المصاريف وإدارة الميزانية الشهرية',
      'expense-tracker': 'تطبيق تتبع المصاريف الأفضل لإدارة دخلك اليومي | رصيدي',
      'expense-management': 'برنامج إدارة المصاريف والسيولة النقدية بدقة | رصيدي',
      'monthly-budget': 'برنامج إدارة الميزانية الشهرية وضبط سقف الصرف | رصيدي',
      'arabic-expense-app': 'تطبيق مصاريف عربي متكامل لإدارة الأموال والأعمال | رصيدي',
      'monthly-budget-guide': 'كيفية تنظيم ميزانية شهرية بنجاح | رصيدي',
      'best-expense-app-egypt': 'أفضل تطبيق للمصاريف في مصر والعالم العربي | رصيدي',
      'debt-management': 'تطبيق إدارة الديون والالتزامات المالية | رصيدي',
      'receipts-vouchers': 'برنامج سندات قبض وصرف وإيصالات | رصيدي',
      'salary-budget-guide': 'ميزانية يوم الراتب: وزع دخلك في أول ساعة | رصيدي',
      'emergency-fund-guide': 'صندوق الطوارئ: كام تحتاج وإزاي تبنيه من غير ما تحس | رصيدي',
      'money-circles-guide': 'دليل الجمعيات المالية: إزاي تدخل جمعية من غير ما تخنق ميزانيتك | رصيدي',
      privacy: 'سياسة الخصوصية | رصيدي',
      terms: 'شروط الاستخدام | رصيدي',
      about: 'عن رصيدي | رصيدي',
      support: 'الدعم الفني | رصيدي',
      guide: 'دليل الاستخدام | رصيدي',
      downloads: 'تحميل تطبيق رصيدي للأندرويد | رصيدي',
    };
    document.title = titles[publicSection] || 'رصيدي | تطبيق تتبع المصاريف وإدارة الميزانية الشهرية';
  }, [publicSection]);

  // Support automated verification jump (?autostart=1) directly into demo session
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      loadDemoData();
    }
  }, [loadDemoData]);

  // Clear transient error notice immediately if user becomes authenticated
  useEffect(() => {
    if (user?.isLoggedIn) {
      setSignInFailedFallback(false);
    }
  }, [user?.isLoggedIn]);

  const navigatePublicSection = useCallback((section: PublicRouteSection) => {
    setPublicSection(section);
    if (typeof window !== 'undefined') {
      const targetUrl = `${buildPublicRouteUrl(section)}${window.location.search || ''}`;
      if (`${window.location.pathname}${window.location.search || ''}` !== targetUrl || window.location.hash) {
        window.history.pushState(null, '', targetUrl);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const handleGoogleSignIn = async () => {
    if (isSigningIn) return;
    setSignInFailedFallback(false);
    setIsSigningIn(true);
    try {
      const res = await signInWithGoogleAccount();
      // Never show an error if login actually succeeded or Firebase Auth has an active user
      if (!res && !auth.currentUser) {
        setSignInFailedFallback(true);
      }
    } finally {
      setIsSigningIn(false);
    }
  };

  const isEffectiveDarkTheme = resolveEffectiveDarkMode(
    settings.theme,
    getSystemPrefersDark()
  );

  const toggleTheme = () => {
    updateSettings({ theme: isEffectiveDarkTheme ? 'light' : 'dark' });
  };

  const safeCloudSyncError =
    cloudSyncError &&
    (cloudSyncError.includes('{') ||
      cloudSyncError.toLowerCase().includes('insufficient permissions') ||
      cloudSyncError.includes('backup/meta') ||
      cloudSyncError.includes('authInfo'))
      ? formatFirestoreErrorForDisplay(new Error(cloudSyncError), isRTL)
      : cloudSyncError;
  const displayedAuthError = user?.isLoggedIn
    ? null
    : safeCloudSyncError ||
      (signInFailedFallback
        ? isRTL
          ? 'تعذر إتمام تسجيل الدخول بحساب جوجل. حاول مرة أخرى أو جرب الدخول كزائر.'
          : 'Could not complete Google sign-in. Please try again or continue as Guest.'
        : null);

  const [isHeaderScrolled, setIsHeaderScrolled] = useState(false);
  const [showBackToTop, setShowBackToTop] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onScroll = () => {
      const y = window.scrollY || 0;
      setIsHeaderScrolled(y > 12);
      setShowBackToTop(y > 420);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleBackToTop = () => {
    if (typeof window === 'undefined') return;
    const prefersReduced =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: prefersReduced ? 'auto' : 'smooth' });
  };

  const BackArrow = isRTL ? ArrowRight : ArrowLeft;
  const isStandaloneLegalOrSupportPage =
    publicSection !== 'overview' &&
    publicSection !== 'about' &&
    publicSection !== 'guide';

  return (
    <div
      className="min-h-dvh w-full overflow-x-hidden bg-[var(--color-bg)] text-[var(--color-ink)] flex flex-col"
      dir={isRTL ? 'rtl' : 'ltr'}
      data-testid="auth-gate-screen"
      data-public-section={publicSection}
    >
      {/* Skip-to-Content Keyboard Accessibility Link */}
      <a href="#main-content" className="raseedi-skip-link" data-testid="skip-to-content-link">
        {isRTL ? 'تخطي إلى المحتوى الرئيسي' : 'Skip to main content'}
      </a>

      {/* Top Public Navigation Header (Always Accessible Without Login) */}
      <header
        className={`sticky top-0 z-30 w-full border-b border-[var(--color-line)] bg-[var(--color-surface)]/95 backdrop-blur-xs transition-shadow duration-200 ${
          isHeaderScrolled ? 'raseedi-header-scrolled' : 'shadow-[var(--shadow-rest)]'
        }`}
      >
        <div className="max-w-5xl mx-auto px-3 sm:px-4 py-2.5 sm:py-3 flex flex-wrap items-center justify-between gap-2 sm:gap-3">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              navigatePublicSection('overview');
            }}
            className="flex items-center gap-2.5 sm:gap-3 min-w-0 max-w-full rounded-xl min-h-[44px]"
          >
            <BrandLogo
              className="w-10 h-10 rounded-xl object-cover shadow-[var(--shadow-rest)] shrink-0"
              title={isRTL ? 'رَصِيدِي' : 'Raseedi'}
            />
            <div className="min-w-0">
              <div className="font-title text-base sm:text-lg font-bold text-[var(--color-ink)] raseedi-diacritic-safe leading-[1.6] truncate">
                {isRTL ? 'رَصِيدِي' : 'Raseedi'}
              </div>
              <div className="text-xs text-[var(--color-muted)] leading-snug truncate">
                {isRTL ? 'منصة الإدارة المالية للأفراد والشركات' : 'Personal & Business Finance Platform'}
              </div>
            </div>
          </a>

          <nav
            aria-label={isRTL ? 'روابط التنقل الرئيسية' : 'Primary public navigation'}
            className="flex flex-wrap items-center gap-1.5 sm:gap-2 text-xs font-semibold min-w-0"
          >
            <a
              href="/about"
              data-testid="auth-nav-about-link"
              onClick={(e) => {
                e.preventDefault();
                navigatePublicSection('about');
              }}
              className={`px-2.5 sm:px-3 py-1.5 rounded-lg border min-h-[44px] inline-flex items-center whitespace-nowrap shrink-0 raseedi-press ${
                publicSection === 'about' || publicSection === 'overview'
                  ? 'bg-[var(--color-accent)]/12 border-[var(--color-accent)]/45 text-[var(--color-accent)]'
                  : 'bg-[var(--color-bg)] border-[var(--color-line)] text-[var(--color-muted)] hover:text-[var(--color-ink)] hover:border-[var(--color-accent)]/40'
              }`}
            >
              {isRTL ? 'عن رصيدي' : 'About'}
            </a>
            <a
              href="/guide"
              data-testid="auth-nav-guide-link"
              onClick={(e) => {
                e.preventDefault();
                navigatePublicSection('guide');
              }}
              className={`px-2.5 sm:px-3 py-1.5 rounded-lg border min-h-[44px] inline-flex items-center whitespace-nowrap shrink-0 raseedi-press ${
                publicSection === 'guide'
                  ? 'bg-[var(--color-accent)]/12 border-[var(--color-accent)]/45 text-[var(--color-accent)]'
                  : 'bg-[var(--color-bg)] border-[var(--color-line)] text-[var(--color-muted)] hover:text-[var(--color-ink)] hover:border-[var(--color-accent)]/40'
              }`}
            >
              {isRTL ? 'الدليل' : 'Guide'}
            </a>
            <a
              href="/support"
              data-testid="auth-nav-support-link"
              onClick={(e) => {
                e.preventDefault();
                navigatePublicSection('support');
              }}
              className={`px-2.5 sm:px-3 py-1.5 rounded-lg border min-h-[44px] inline-flex items-center whitespace-nowrap shrink-0 raseedi-press ${
                publicSection === 'support'
                  ? 'bg-[var(--color-accent)] text-[var(--color-on-accent)] border-[var(--color-accent)] raseedi-gold-cta'
                  : 'bg-[var(--color-bg)] border-[var(--color-line)] text-[var(--color-muted)] hover:text-[var(--color-ink)] hover:border-[var(--color-accent)]/40'
              }`}
            >
              {isRTL ? 'الدعم' : 'Support'}
            </a>
          </nav>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={
                isEffectiveDarkTheme
                  ? isRTL
                    ? 'التبديل للوضع النهاري'
                    : 'Switch to Light mode'
                  : isRTL
                  ? 'التبديل للوضع الليلي'
                  : 'Switch to Dark mode'
              }
              className="p-2 rounded-lg bg-[var(--color-bg)] border border-[var(--color-line)] text-[var(--color-muted)] hover:text-[var(--color-ink)] hover:border-[var(--color-accent)]/40 min-h-[44px] min-w-[44px] flex items-center justify-center raseedi-press"
            >
              {isEffectiveDarkTheme ? (
                <Sun className="w-4 h-4 text-[var(--color-gold)]" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>

            <button
              type="button"
              onClick={() => updateSettings({ language: isRTL ? 'en' : 'ar' })}
              className="px-3 py-1.5 rounded-lg bg-[var(--color-bg)] border border-[var(--color-line)] text-xs font-semibold text-[var(--color-muted)] hover:text-[var(--color-ink)] hover:border-[var(--color-accent)]/40 flex items-center gap-1.5 min-h-[44px] whitespace-nowrap raseedi-press"
            >
              <Globe className="w-3.5 h-3.5 shrink-0" />
              <span>{settings.language === 'ar' ? 'English' : 'عربي'}</span>
            </button>
          </div>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className="flex-1 w-full max-w-5xl mx-auto px-4 py-6 sm:py-8 space-y-8 outline-none">
        {isStandaloneLegalOrSupportPage ? (
          publicSection === 'privacy' || publicSection === 'terms' || publicSection === 'support' ? (
            /* Full Public URL View for /privacy, /terms, /support (No Login Required) */
            <article
              data-testid={`public-${publicSection}-page`}
              className="rounded-2xl bg-[var(--color-surface)] border border-[var(--color-line)] p-5 sm:p-8 space-y-6"
            >
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--color-line)]">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-[var(--color-accent)]/12 text-[var(--color-accent)] flex items-center justify-center shrink-0">
                  {publicSection === 'support' ? (
                    <Headphones className="w-5 h-5" />
                  ) : publicSection === 'terms' ? (
                    <FileCheck className="w-5 h-5" />
                  ) : (
                    <ShieldCheck className="w-5 h-5" />
                  )}
                </div>
                <div className="min-w-0">
                  <h1 className="font-title text-lg sm:text-xl font-bold text-[var(--color-ink)]">
                    {publicSection === 'privacy'
                      ? isRTL
                        ? 'سياسة الخصوصية وحماية البيانات — رَصِيدِي'
                        : 'Privacy Policy & Data Protection — Raseedi'
                      : publicSection === 'terms'
                      ? isRTL
                        ? 'شروط الاستخدام — رَصِيدِي'
                        : 'Terms of Use — Raseedi'
                      : isRTL
                      ? 'الدعم الفني والتواصل الرسمي — رَصِيدِي'
                      : 'Official Support & Contact — Raseedi'}
                  </h1>
                  <p className="text-xs text-[var(--color-muted)] mt-0.5">
                    {isRTL
                      ? 'صفحة عامة متاحة بالكامل قبل تسجيل الدخول • آخر تحديث: 13 نوفمبر 2026'
                      : 'Publicly accessible without sign-in • Last updated: November 13, 2026'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                data-testid="public-page-back-btn"
                onClick={() => navigatePublicSection('overview')}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--color-accent)] text-[var(--color-on-accent)] text-xs font-bold hover:opacity-95 min-h-[40px]"
              >
                <BackArrow className="w-4 h-4 shrink-0" />
                <span>{isRTL ? 'العودة للرئيسية وتسجيل الدخول' : 'Back to Home & Sign In'}</span>
              </button>
            </div>

            {publicSection === 'privacy' && (
              <div className="space-y-4 text-xs sm:text-sm leading-relaxed text-[var(--color-muted)]">
                <section className="p-4 rounded-xl bg-[var(--color-bg)] border border-[var(--color-line)] space-y-2">
                  <h2 className="font-bold text-sm text-[var(--color-ink)] flex items-center gap-2">
                    <Database className="w-4 h-4 text-[var(--color-accent)] shrink-0" />
                    <span>
                      {isRTL
                        ? '1. التخزين المحلي أولاً والمزامنة السحابية الاختيارية'
                        : '1. Offline-First Local Storage & Optional Cloud Sync'}
                    </span>
                  </h2>
                  <p>
                    {isRTL
                      ? 'يحترم تطبيق رَصِيدِي خصوصيتك المالية بالكامل. تُحفظ معاملاتك الشخصية، محافظك، ميزانياتك، ديونك، وأهدافك محلياً على جهازك عبر IndexedDB وlocalStorage للعمل بسلاسة دون اتصال بالإنترنت.'
                      : 'Raseedi respects your financial privacy by design. Your transactions, wallets, budgets, debts, and savings goals are stored locally on your device via IndexedDB and localStorage so the app works reliably offline.'}
                  </p>
                  <p>
                    {isRTL
                      ? 'عند تفعيل تسجيل الدخول بحساب جوجل والمزامنة السحابية، تُحفظ نسخك الاحتياطية الخاصة في Firebase Authentication وCloud Firestore في مساحة معزولة مرتبطة بحسابك فقط. وعند الانضمام إلى مساحة عمل مؤسسة، تظل سجلات المؤسسة ومرفقات الفواتير وسجل التدقيق مقتصرة على الأعضاء المخوّلين داخل نفس المؤسسة فقط.'
                      : 'When you sign in with Google and enable Cloud Sync, your backups are persisted in Firebase Authentication and Cloud Firestore inside your isolated account scope. Within an Enterprise Organization workspace, ledgers, receipt attachments, and audit trails are accessible strictly to authorized members of that organization.'}
                  </p>
                  <p>
                    {isRTL
                      ? 'يمكنك تصدير كامل سجلاتك بصيغة JSON أو CSV في أي وقت، أو حذف حسابك وبياناتك السحابية نهائياً من إعدادات التطبيق.'
                      : 'You can export your complete ledger in JSON or CSV anytime, or permanently delete your cloud account and synced backups from Settings.'}
                  </p>
                </section>

                <section className="p-4 rounded-xl bg-[var(--color-bg)] border border-[var(--color-line)] space-y-2">
                  <h2 className="font-bold text-sm text-[var(--color-ink)] flex items-center gap-2">
                    <Cookie className="w-4 h-4 text-[var(--color-accent)] shrink-0" />
                    <span>
                      {isRTL
                        ? '2. ملفات تعريف الارتباط والإعلانات في النسخة المجانية'
                        : '2. Cookies & Free-Tier Advertising Standards'}
                    </span>
                  </h2>
                  <p>
                    {isRTL
                      ? 'يعتمد الإصدار المجاني على عرض إعلانات متوازنة بعد تسجيل الدخول فقط وعلى الشاشات الممتلئة بالمحتوى، ولا تظهر الإعلانات مطلقاً على شاشات تسجيل الدخول أو الصفحات القانونية أو الشاشات الفارغة أو أثناء إدخال المعاملات. يستخدم رصيدي خدمات إعلانية من أطراف ثالثة، منها Google AdSense وMonetag، قد تستخدم ملفات تعريف الارتباط بما فيها DoubleClick DART لعرض إعلانات بناءً على زياراتك السابقة. يمكنك إيقاف الإعلانات المخصصة من google.com/settings/ads أو إيقاف كوكيز البائعين من aboutads.info.'
                      : 'The free tier displays balanced ads strictly inside authenticated, populated content views. Advertisements never appear on login pages, public legal pages, empty states, active dialogs, or alert banners.'}
                  </p>
                  <p>
                    {isRTL
                      ? 'لا يشارك رَصِيدِي أرصدتك أو محافظك أو تصنيفاتك أو بيانات معاملاتك المالية مع أي شبكة إعلانية أو طرف ثالث. كما يتم تعطيل جميع الإعلانات بنسبة 100% لمشتركي باقات PRO وBusiness ومؤسسات الأعمال النشطة.'
                      : 'Raseedi never shares your wallet balances, categories, or financial transactions with any advertising partner. All ad placements and scripts are 100% disabled for PRO, Business, Admin, and active paid/trial Organization workspaces.'}
                  </p>
                </section>

                <section className="p-4 rounded-xl bg-[var(--color-bg)] border border-[var(--color-line)] space-y-2">
                  <h2 className="font-bold text-sm text-[var(--color-ink)] flex items-center gap-2">
                    <Mail className="w-4 h-4 text-[var(--color-accent)] shrink-0" />
                    <span>
                      {isRTL ? '3. حقوق المستخدم والتواصل بشأن الخصوصية' : '3. Your Rights & Privacy Contact'}
                    </span>
                  </h2>
                  <p>
                    {isRTL
                      ? 'للاستفسارات المتعلقة بحماية البيانات أو طلبات حذف الحساب أو سياسة ملفات تعريف الارتباط، راسلنا عبر البريد الرسمي:'
                      : 'For data protection inquiries, deletion requests, or cookie policy questions, contact us at:'}{' '}
                    <a
                      href={`mailto:${SUPPORT_CONFIG.email}`}
                      className="font-bold text-[var(--color-accent)] hover:underline"
                      dir="ltr"
                    >
                      {SUPPORT_CONFIG.email}
                    </a>
                  </p>
                </section>
              </div>
            )}

            {publicSection === 'terms' && (
              <div className="space-y-4 text-xs sm:text-sm leading-relaxed text-[var(--color-muted)]">
                <section className="p-4 rounded-xl bg-[var(--color-bg)] border border-[var(--color-line)] space-y-2">
                  <h2 className="font-bold text-sm text-[var(--color-ink)]">
                    {isRTL ? '1. نطاق الخدمة والأداة المالية' : '1. Scope of Financial Organization Service'}
                  </h2>
                  <p>
                    {isRTL
                      ? 'يُقدَّم تطبيق رَصِيدِي كأداة تنظيم ومتابعة مالية شخصية ومؤسسية «كما هو»، لمساعدتك في توثيق النفقات والمحافظ والميزانيات والجمعيات المالية، ولا يُعد بديلاً عن الاستشارات المحاسبية أو القانونية أو الضريبية المعتمدة.'
                      : 'Raseedi is provided "as is" as a personal and business financial organization platform to help track expenses, wallets, budgets, and money circles. It does not constitute certified financial, tax, or legal advice.'}
                  </p>
                </section>

                <section className="p-4 rounded-xl bg-[var(--color-bg)] border border-[var(--color-line)] space-y-2">
                  <h2 className="font-bold text-sm text-[var(--color-ink)]">
                    {isRTL ? '2. مسؤولية السجلات وأسعار الصرف والنسخ الاحتياطي' : '2. Ledger Accuracy, Exchange Rates & Backups'}
                  </h2>
                  <p>
                    {isRTL
                      ? 'يتحمل المستخدم مسؤولية مراجعة دقة القيود المسجلة وأسعار الصرف المطبقة بين العملات المختلفة، مع التوصية بالاحتفاظ بنسخة احتياطية سحابية أو تصدير دوري بصيغة JSON / CSV.'
                      : 'Users remain responsible for verifying recorded entries and multi-currency conversion rates, and are encouraged to keep Cloud Sync enabled or maintain periodic JSON/CSV exports.'}
                  </p>
                </section>

                <section className="p-4 rounded-xl bg-[var(--color-bg)] border border-[var(--color-line)] space-y-2">
                  <h2 className="font-bold text-sm text-[var(--color-ink)]">
                    {isRTL ? '3. الاشتراكات المدفوعة ومساحات عمل المؤسسات' : '3. Subscriptions & Enterprise Workspaces'}
                  </h2>
                  <p>
                    {isRTL
                      ? 'تتيح باقات PRO وBusiness استخداماً خالياً تماماً من الإعلانات ومزايا إضافية للميزانيات والمحافظ ومساحات عمل الفرق. تظل بياناتك محفوظة بالكامل حتى في حال انتهاء الاشتراك أو العودة للباقة المجانية.'
                      : 'PRO and Business tiers provide a completely ad-free workspace along with expanded limits and enterprise collaboration controls. Your stored records remain accessible even if a paid plan expires.'}
                  </p>
                </section>
              </div>
            )}

            {publicSection === 'support' && (
              <div className="space-y-4 text-xs sm:text-sm leading-relaxed text-[var(--color-muted)]">
                <p>
                  {isRTL
                    ? 'يسعد فريق رَصِيدِي بمساعدتك في استعادة النسخ الاحتياطية، إدارة مساحات العمل، تفعيل الاشتراكات، أو الإجابة عن أي استفسار تقني.'
                    : 'The Raseedi support team is ready to assist with cloud backups, organization workspaces, subscriptions, or technical inquiries.'}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <a
                    href={`mailto:${SUPPORT_CONFIG.email}`}
                    className="p-4 rounded-xl bg-[var(--color-bg)] border border-[var(--color-line)] hover:border-[var(--color-accent)] flex items-center justify-between gap-3 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Mail className="w-5 h-5 text-[var(--color-accent)] shrink-0" />
                      <div className="min-w-0">
                        <div className="font-bold text-[var(--color-ink)]">
                          {isRTL ? 'البريد الإلكتروني الرسمي' : 'Official Support Email'}
                        </div>
                        <div className="text-xs text-[var(--color-muted)] truncate" dir="ltr">
                          {SUPPORT_CONFIG.email}
                        </div>
                      </div>
                    </div>
                    <ExternalLink className="w-4 h-4 text-[var(--color-muted)] shrink-0" />
                  </a>

                  <a
                    href={SUPPORT_CONFIG.whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-4 rounded-xl bg-[var(--color-accent)] text-[var(--color-on-accent)] hover:opacity-95 flex items-center justify-between gap-3 transition-opacity"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <MessageCircle className="w-5 h-5 shrink-0" />
                      <div className="min-w-0">
                        <div className="font-bold">
                          {isRTL ? 'واتساب للدعم السريع' : 'WhatsApp Quick Support'}
                        </div>
                        <div className="text-xs opacity-90" dir="ltr">
                          {SUPPORT_CONFIG.whatsappNumber}
                        </div>
                      </div>
                    </div>
                    <ExternalLink className="w-4 h-4 shrink-0" />
                  </a>
                </div>
              </div>
            )}
          </article>
        ) : (
          <PublicSEOContent section={publicSection} onNavigate={navigatePublicSection} isRTL={isRTL} />
        )
      ) : (
          <>
            {/* HERO SPLIT: Editorial Platform Intro + Sign-In / Guest Card */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Primary Auth Card (Start column on desktop, first on mobile) */}
              <section className="lg:col-span-5 w-full rounded-2xl raseedi-surface-raised raseedi-enter p-5 sm:p-6 space-y-5">
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-[var(--color-accent)]">
                    {isRTL ? 'متاح للأفراد والشركات' : 'Personal & Business Ready'}
                  </div>
                  <h1 className="font-title text-2xl sm:text-4xl font-bold text-[var(--color-ink)] leading-[1.45] py-0.5">
                    {isRTL ? 'مصاريفك وميزانيتك ومحافظك في مكان واحد' : 'Your Expenses, Budgets & Wallets in One Place'}
                  </h1>
                  <div className="h-px w-10 bg-[var(--color-gold)]/70" aria-hidden="true" />
                  <p className="text-sm text-[var(--color-muted)] leading-relaxed">
                    {isRTL
                      ? 'رصيدي هو تطبيق لتتبع المصاريف وإدارة الميزانية، صُمم للأفراد والعائلات في مصر والعالم العربي الذين يريدون معرفة أين يذهب دخلهم كل شهر. سجّل دخلك ومصروفاتك، وزّع ميزانيتك على فئات واضحة، وتابع رصيدك ومحافظك وديونك وأهدافك في مكان واحد، مع إحصائيات وتقارير شهرية تساعدك على الالتزام بخطتك. يمكنك البدء مجانًا كضيف دون تسجيل، والترقية إلى رصيدي PRO بسعر 2.99 دولار شهريًا (99 جنيهًا مصريًا) للحصول على ميزات إضافية مثل المسح الذكي للإيصالات. سجّل دخولك بحساب جوجل لاستعادة محافظك واشتراكك من السحابة، أو ادخل كزائر لتجربة التطبيق فوراً.'
                      : 'Raseedi is an expense-tracking and budgeting app for individuals and families in Egypt and the Arab world who want to know where their income goes each month. Record your income and spending, split your budget into clear categories, and follow your balance, wallets, debts and goals in one place, with monthly statistics and reports that help you stick to your plan. You can start for free as a guest without signing up, and upgrade to Raseedi PRO for $2.99 a month (EGP 99) for extra features such as smart receipt scanning. Sign in with Google to sync your wallets and subscription from the cloud, or continue as Guest to start offline immediately.'}
                  </p>
                  <p className="text-xs font-semibold text-[var(--color-accent)] leading-relaxed break-words">
                    {isRTL ? (
                      <>
                        ابدأ مجاناً كضيف — رصيدي <bdi dir="ltr">PRO</bdi> بسعر{' '}
                        <bdi dir="ltr">2.99</bdi> دولار شهريًا (<bdi dir="ltr">99</bdi> جنيهًا مصريًا)
                      </>
                    ) : (
                      'Start free as Guest — Raseedi PRO at $2.99/month (99 EGP)'
                    )}
                  </p>
                </div>

                {/* Concise Trust Highlights */}
                <div className="space-y-2 p-4 rounded-xl bg-[var(--color-bg)] border border-[var(--color-line)] text-xs">
                  <div className="flex items-start gap-3">
                    <Cloud className="w-4 h-4 text-[var(--color-accent)] shrink-0 mt-0.5" />
                    <div>
                      <div className="font-semibold text-[var(--color-ink)]">
                        {isRTL ? 'استرجاع سحابي تلقائي' : 'Automatic Cloud Restore'}
                      </div>
                      <div className="text-xs text-[var(--color-muted)] mt-0.5">
                        {isRTL
                          ? 'فحص السحابة عند تسجيل الدخول واستعادة محافظك ومعاملاتك.'
                          : 'Restores wallets, ledger entries, and PRO entitlement on login.'}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-start gap-3 pt-2 border-t border-[var(--color-line)]">
                    <ShieldCheck className="w-4 h-4 text-[var(--color-accent)] shrink-0 mt-0.5" />
                    <div>
                      <div className="font-semibold text-[var(--color-ink)]">
                        {isRTL ? 'فصل البيانات عند تسجيل الخروج' : 'Local Data Isolation on Sign Out'}
                      </div>
                      <div className="text-xs text-[var(--color-muted)] mt-0.5">
                        {isRTL
                          ? 'تصفير البيانات المحلية عند تسجيل الخروج لمنع تداخل الحسابات على نفس الجهاز.'
                          : 'Signing out clears local caches so shared devices stay isolated.'}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-start gap-3 pt-2 border-t border-[var(--color-line)]">
                    <Building2 className="w-4 h-4 text-[var(--color-accent)] shrink-0 mt-0.5" />
                    <div>
                      <div className="font-semibold text-[var(--color-ink)]">
                        {isRTL ? 'فصل مساحات العمل الشخصية والشركات' : 'Separate Personal & Team Workspaces'}
                      </div>
                      <div className="text-xs text-[var(--color-muted)] mt-0.5">
                        {isRTL
                          ? 'فصل ميزانيتك الشخصية عن دفاتر المؤسسة والاعتمادات.'
                          : 'Keep personal cashflow cleanly separated from organization ledgers.'}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Auth Error Notice */}
                {displayedAuthError && (
                  <div
                    role="alert"
                    data-testid="auth-gate-error-banner"
                    className="p-3 rounded-xl bg-[var(--color-expense)]/10 border border-[var(--color-expense)]/30 text-xs text-[var(--color-expense)] flex items-start gap-2"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{displayedAuthError}</span>
                  </div>
                )}

                {/* Primary & Secondary Entry Actions */}
                <div className="space-y-3">
                  <button
                    type="button"
                    data-testid="auth-gate-google-btn"
                    disabled={isSigningIn}
                    onClick={() => void handleGoogleSignIn()}
                    className="w-full py-3 px-4 rounded-xl bg-[var(--color-accent)] text-[var(--color-on-accent)] font-bold text-sm hover:opacity-95 flex items-center justify-center gap-2 min-h-[48px] text-center leading-snug disabled:opacity-60 raseedi-gold-cta raseedi-press"
                  >
                    {isSigningIn ? (
                      <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    ) : (
                      <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
                        <path
                          fill="currentColor"
                          d="M21.35 11.1h-9.17v2.92h5.27c-.23 1.24-.92 2.29-1.97 2.99v2.49h3.18c1.86-1.71 2.94-4.24 2.94-7.21 0-.69-.06-1.35-.25-1.19z"
                        />
                        <path
                          fill="currentColor"
                          d="M12.18 22c2.66 0 4.89-.88 6.52-2.38l-3.18-2.49c-.88.59-2.01.95-3.34.95-2.57 0-4.74-1.73-5.52-4.07H3.38v2.56C5.01 19.8 8.34 22 12.18 22z"
                        />
                        <path
                          fill="currentColor"
                          d="M6.66 14.01a5.88 5.88 0 0 1 0-4.02V7.43H3.38a9.99 9.99 0 0 0 0 9.14l3.28-2.56z"
                        />
                        <path
                          fill="currentColor"
                          d="M12.18 5.92c1.45 0 2.75.5 3.77 1.48l2.82-2.82C17.06 2.99 14.84 2 12.18 2 8.34 2 5.01 4.2 3.38 7.43l3.28 2.56c.78-2.34 2.95-4.07 5.52-4.07z"
                        />
                      </svg>
                    )}
                    <span>
                      {isSigningIn
                        ? isRTL
                          ? 'جاري تسجيل الدخول وفحص السحابة...'
                          : 'Signing in & checking cloud...'
                        : isRTL
                        ? 'تسجيل الدخول بحساب جوجل'
                        : 'Sign in with Google'}
                    </span>
                  </button>

                  <button
                    type="button"
                    data-testid="auth-gate-guest-btn"
                    disabled={isSigningIn}
                    onClick={enterGuestMode}
                    className="w-full py-3 px-4 rounded-xl bg-[var(--color-bg)] border border-[var(--color-line)] hover:border-[var(--color-accent)] hover:bg-[var(--color-surface)] text-[var(--color-ink)] font-semibold text-xs flex items-center justify-center gap-2 min-h-[48px] text-center leading-snug disabled:opacity-50 raseedi-press"
                  >
                    <UserRound className="w-4 h-4 text-[var(--color-muted)] shrink-0" />
                    <span>
                      {isRTL ? 'الدخول كزائر' : 'Continue as Guest'}
                    </span>
                  </button>
                </div>

                <p className="text-xs text-center text-[var(--color-muted)] leading-relaxed">
                  {isRTL
                    ? 'في وضع الزائر تُحفظ بياناتك محلياً فقط على هذا المتصفح، ويمكنك ربط حساب جوجل لاحقاً في أي وقت.'
                    : 'In Guest Mode, data stays locally on this browser. You can link a Google account anytime later.'}
                </p>

                <DirectPWAInstallButton variant="auth" />
              </section>

              {/* Code-Built Product Preview (Pass 6 & 8) */}
              <section
                aria-label={isRTL ? 'معاينة تفاعلية لتطبيق رصيدي' : 'Raseedi App Preview'}
                className="lg:col-span-7 w-full rounded-2xl bg-[var(--color-hero-bg)] border border-[var(--color-gold)]/35 p-5 sm:p-6 space-y-4 text-[#FFFDF8] raseedi-gold-sheen raseedi-hero-surface raseedi-stagger-1"
              >
                <div className="relative flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-9 h-9 rounded-xl bg-[var(--color-gold)]/20 border border-[var(--color-gold)]/35 text-[var(--color-gold)] flex items-center justify-center font-title font-bold text-base shrink-0">
                      ر
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-bold truncate">{isRTL ? 'رَصِيدِي — نظرة عامة' : 'Raseedi — Live Overview'}</div>
                      <div className="text-xs text-white/80 truncate">{isRTL ? 'إدارة الميزانية والمحافظ والسيولة' : 'Budget, Wallets & Liquidity'}</div>
                    </div>
                  </div>
                  <span className="text-xs px-2.5 py-1 rounded-lg raseedi-gold-badge text-[#F5D680] font-bold shrink-0" dir="ltr">
                    PRO
                  </span>
                </div>

                {/* Hero Balance Card Preview */}
                <div className="relative p-4 rounded-xl bg-[var(--color-surface)] border border-[var(--color-line)] text-[var(--color-ink)] shadow-[var(--shadow-rest)] space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[var(--color-muted)] flex-wrap">
                    <span>{isRTL ? 'إجمالي الرصيد والسيولة' : 'Total Balance & Liquidity'}</span>
                    <bdi dir="ltr" className="num-tabular font-bold text-[var(--color-accent)]">24,850 EGP</bdi>
                  </div>
                  <div className="text-2xl sm:text-3xl font-bold num-tabular text-[var(--color-ink)] leading-tight">
                    <bdi dir="ltr">24,850.00 EGP</bdi>
                  </div>
                  <div className="h-px w-8 bg-[var(--color-gold)]/70 mt-1" aria-hidden="true" />
                  <div className="flex items-center gap-4 text-xs pt-1 flex-wrap">
                    <bdi dir="ltr" className="text-[var(--color-income)] font-bold num-tabular">+12,400</bdi>
                    <bdi dir="ltr" className="text-[var(--color-expense)] font-bold num-tabular">−4,200</bdi>
                  </div>
                </div>

                {/* WalletCard styled preview with gold chip & NFC */}
                <div className="relative p-4 rounded-xl bg-gradient-to-br from-[#0F2625] to-[#0E5E58] border border-white/15 text-white space-y-3 shadow-[inset_0_1px_0_rgba(255,253,248,0.14),0_6px_16px_-8px_rgba(2,12,11,0.45)] overflow-hidden">
                  <div aria-hidden="true" className="pointer-events-none absolute inset-0 pattern-wallet-lines opacity-40" />
                  <div className="relative flex items-center justify-between">
                    <div className="w-9 h-7 rounded-lg bg-[var(--color-gold)]/35 border border-[var(--color-gold)]/60 flex items-center justify-center shadow-[inset_0_1px_0_rgba(255,248,220,0.3)]">
                      <div className="w-5 h-3.5 border border-[var(--color-gold)]/85 rounded-xs grid grid-cols-2 gap-0.5 p-0.5">
                        <div className="bg-[var(--color-gold)]/45 rounded-2xs" />
                        <div className="bg-[var(--color-gold)]/45 rounded-2xs" />
                      </div>
                    </div>
                    <svg className="w-5 h-5 text-[var(--color-gold)] opacity-85" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                      <path d="M5 12.55a11 11 0 0 1 14.08 0" />
                      <path d="M8.5 16a6 6 0 0 1 7 0" />
                      <circle cx="12" cy="19" r="1" fill="currentColor" />
                    </svg>
                  </div>
                  <div className="relative flex items-end justify-between gap-2 pt-1 flex-wrap">
                    <div className="min-w-0">
                      <div className="text-xs text-white/80">{isRTL ? 'محفظة البنك الرئيسي' : 'Primary Bank Wallet'}</div>
                      <div className="text-sm font-bold font-mono num-tabular" dir="ltr">•••• 8421</div>
                    </div>
                    <div className="text-end min-w-0">
                      <div className="text-xs text-white/80">{isRTL ? 'المتبقي' : 'Available'}</div>
                      <div className="text-sm sm:text-base font-bold num-tabular" dir="ltr">
                        <bdi dir="ltr">18,500.00 EGP</bdi>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Two transaction rows with plausible data */}
                <div className="relative space-y-2 pt-1">
                  <div className="p-3 rounded-lg bg-[var(--color-surface)] border border-[var(--color-line)] text-[var(--color-ink)] flex items-center justify-between gap-2 text-xs shadow-[var(--shadow-rest)]">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-2 h-2 rounded-full bg-[var(--color-income)] shrink-0" aria-hidden="true" />
                      <span className="font-semibold truncate">{isRTL ? 'راتب شهر ديسمبر' : 'Monthly Salary'}</span>
                    </div>
                    <bdi className="font-bold text-[var(--color-income)] num-tabular shrink-0" dir="ltr">+8,000.00 EGP</bdi>
                  </div>

                  <div className="p-3 rounded-lg bg-[var(--color-surface)] border border-[var(--color-line)] text-[var(--color-ink)] flex items-center justify-between gap-2 text-xs shadow-[var(--shadow-rest)]">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-2 h-2 rounded-full bg-[var(--color-expense)] shrink-0" aria-hidden="true" />
                      <span className="font-semibold truncate">{isRTL ? 'بنزين وقود السيارة' : 'Car Fuel / Petrol'}</span>
                    </div>
                    <bdi className="font-bold text-[var(--color-expense)] num-tabular shrink-0" dir="ltr">−200.00 EGP</bdi>
                  </div>
                </div>
              </section>
            </div>

            {/* What is Raseedi Summary Section (SEO Step 1) */}
            <section
              aria-labelledby="raseedi-summary-heading"
              data-testid="raseedi-summary-section"
              className="w-full rounded-2xl raseedi-surface-rest raseedi-stagger-2 p-5 sm:p-6 space-y-3"
            >
              <h2
                id="raseedi-summary-heading"
                className="font-title text-lg sm:text-xl font-bold text-[var(--color-ink)] flex items-center gap-2"
              >
                <Sparkles className="w-4 h-4 text-[var(--color-accent)] shrink-0" />
                <span>ما هو رصيدي؟</span>
              </h2>
              <p className="text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed">
                رَصِيدِي هو تطبيقك المالي المتكامل لتتبع المصروفات والدخل بدقة، وإدارة الميزانية الشهرية بسهولة تامة، والمسح الذكي للإيصالات عبر كاميرا الهاتف. يساعدك التطبيق على تنظيم أموالك الشخصية والشركات، وتتبع المحافظ والديون، والوصول إلى تقارير مالية دقيقة تساعدك على الادخار وتحقيق أهدافك المالية دون الحاجة للاتصال الدائم بالإنترنت.
              </p>
            </section>

            {/* About Raseedi & Core Financial Pillars */}
            <section
              aria-labelledby="auth-about-heading"
              data-testid="auth-gate-overview-section"
              className="w-full rounded-2xl raseedi-surface-rest raseedi-stagger-3 p-5 sm:p-6 space-y-5"
            >
                <div className="space-y-2">
                  <h2
                    id="auth-about-heading"
                    className="font-title text-lg sm:text-xl font-bold text-[var(--color-ink)] flex items-center gap-2"
                  >
                    <BookOpen className="w-4 h-4 text-[var(--color-accent)] shrink-0" />
                    <span>{isRTL ? 'عن رَصِيدِي' : 'About Raseedi'}</span>
                  </h2>
                  <p className="text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed">
                    {isRTL
                      ? '«رَصِيدِي» منصة مالية عربية تساعد الأفراد ورواد الأعمال على تتبع المصروفات والدخل، وفصل السيولة النقدية عن الأصول والمحافظ المستثناة، وضبط الميزانيات الشهرية حسب يوم الراتب، وتنظيم الجمعيات والديون، وإدارة حسابات المؤسسات بخصوصية وحفظ محلي أو سحابي والعمل دون اتصال بالإنترنت.'
                      : 'Raseedi is a personal and business finance platform built to track income and expenses accurately, separate spendable liquidity from owned assets and excluded custody accounts, align monthly budgets with your payday cycle, organize rotating money circles and debts, and run offline-first team workspaces with clear data isolation.'}
                  </p>
                </div>

                {/* 6 Core Capabilities Grid */}
                <div className="space-y-2">
                  <h3 className="text-xs font-bold text-[var(--color-ink)]">
                    {isRTL ? 'ركائز النظام وأدواته الأساسية' : 'Core Capabilities & Tools'}
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {KEY_FEATURES.map((feat) => {
                      const Icon = feat.icon;
                      return (
                        <div
                          key={feat.titleEn}
                          className="p-3 rounded-xl bg-[var(--color-bg)] border border-[var(--color-line)] flex items-start gap-3 min-w-0"
                        >
                          <div className="w-8 h-8 rounded-lg bg-[var(--color-accent)]/10 text-[var(--color-accent)] flex items-center justify-center shrink-0">
                            <Icon className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-[var(--color-ink)] leading-snug">
                              {isRTL ? feat.titleAr : feat.titleEn}
                            </div>
                            <p className="text-xs text-[var(--color-muted)] leading-relaxed mt-0.5">
                              {isRTL ? feat.descAr : feat.descEn}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Detailed Functional Walkthroughs */}
                <div className="space-y-3 pt-2 border-t border-[var(--color-line)]">
                  <h3 className="text-xs sm:text-sm font-bold text-[var(--color-ink)]">
                    {isRTL
                      ? 'كيف ينظّم رَصِيدِي أموالك خطوة بخطوة؟'
                      : 'How Raseedi Organizes Your Finances Step by Step'}
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {PUBLISHER_CAPABILITY_GUIDES.map((guide) => (
                      <article
                        key={guide.id}
                        className="p-4 rounded-xl bg-[var(--color-bg)] border border-[var(--color-line)] space-y-2"
                      >
                        <h4 className="text-xs font-bold text-[var(--color-ink)] leading-snug">
                          {isRTL ? guide.titleAr : guide.titleEn}
                        </h4>
                        <p className="text-xs text-[var(--color-muted)] leading-relaxed">
                          {isRTL ? guide.summaryAr : guide.summaryEn}
                        </p>
                        <ul className="space-y-1.5 pt-1 border-t border-[var(--color-line)]/70">
                          {(isRTL ? guide.detailsAr : guide.detailsEn).map((point) => (
                            <li
                              key={point}
                              className="text-xs text-[var(--color-ink)]/90 leading-relaxed flex items-start gap-1.5"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5 text-[var(--color-accent)] shrink-0 mt-0.5" />
                              <span>{point}</span>
                            </li>
                          ))}
                        </ul>
                      </article>
                    ))}
                  </div>
                </div>
              </section>

            {/* Financial Planning Guide & Practical Tips Section (Rich Publisher Content) */}
            <section
              aria-labelledby="auth-tips-heading"
              data-testid="auth-gate-tips-section"
              className="w-full rounded-2xl bg-[var(--color-surface)] border border-[var(--color-line)] p-5 sm:p-6 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-xs font-bold text-[var(--color-gold-text)]">
                    <Lightbulb className="w-4 h-4 shrink-0" />
                    <span>{isRTL ? 'محتوى معرفي وإرشادي' : 'Practical Finance Library'}</span>
                  </div>
                  <h2
                    id="auth-tips-heading"
                    className="font-title text-base sm:text-lg font-bold text-[var(--color-ink)]"
                  >
                    {isRTL ? 'دليل التخطيط المالي' : 'Financial Planning Guide'}
                  </h2>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {FINANCIAL_PLANNING_TIPS.map((tip) => (
                  <article
                    key={tip.id}
                    className="p-4 rounded-xl bg-[var(--color-bg)] border border-[var(--color-line)] space-y-2 flex flex-col justify-between"
                  >
                    <div className="space-y-2">
                      <div className="inline-block px-2 py-0.5 rounded-lg bg-[var(--color-accent)]/10 text-[var(--color-accent)] text-xs font-semibold">
                        {isRTL ? tip.tagAr : tip.tagEn}
                      </div>
                      <h3 className="text-xs sm:text-sm font-bold text-[var(--color-ink)] leading-snug">
                        {isRTL ? tip.titleAr : tip.titleEn}
                      </h3>
                      <p className="text-xs text-[var(--color-muted)] leading-relaxed">
                        {isRTL ? tip.bodyAr : tip.bodyEn}
                      </p>
                    </div>
                    <div className="pt-2 border-t border-[var(--color-line)]/80 text-xs font-semibold text-[var(--color-accent)]">
                      {isRTL ? tip.actionHintAr : tip.actionHintEn}
                    </div>
                  </article>
                ))}
              </div>
            </section>

            {/* Concise FAQ Section */}
            <section
              aria-labelledby="auth-faq-heading"
              data-testid="auth-gate-faq-section"
              className="w-full rounded-2xl bg-[var(--color-surface)] border border-[var(--color-line)] p-5 sm:p-6 space-y-3"
            >
              <div className="flex items-center gap-2">
                <HelpCircle className="w-4 h-4 text-[var(--color-accent)] shrink-0" />
                <h2
                  id="auth-faq-heading"
                  className="font-title text-base font-bold text-[var(--color-ink)]"
                >
                  {isRTL ? 'أسئلة شائعة' : 'Frequently Asked Questions'}
                </h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {QUICK_FAQS.map((item) => {
                  const isExpanded = openFaqId === item.id;
                  return (
                    <div
                      key={item.id}
                      className="rounded-xl bg-[var(--color-bg)] border border-[var(--color-line)] overflow-hidden"
                    >
                      <button
                        type="button"
                        aria-expanded={isExpanded}
                        onClick={() => setOpenFaqId(isExpanded ? null : item.id)}
                        className="w-full px-4 py-3 flex items-center justify-between gap-2 text-start min-h-[44px] hover:bg-[var(--color-surface-subtle)]/40 transition-colors"
                      >
                        <span className="text-xs font-semibold text-[var(--color-ink)] leading-snug">
                          {isRTL ? item.questionAr : item.questionEn}
                        </span>
                        <ChevronDown
                          className={`w-4 h-4 text-[var(--color-muted)] shrink-0 transition-transform duration-150 ${
                            isExpanded ? 'rotate-180' : ''
                          }`}
                        />
                      </button>
                      <div
                        aria-hidden={!isExpanded}
                        data-testid={`auth-faq-answer-${item.id}`}
                        className={
                          isExpanded
                            ? 'px-3.5 pb-3 pt-1 text-xs text-[var(--color-muted)] leading-relaxed border-t border-[var(--color-line)]/60 raseedi-soft-enter'
                            : 'hidden'
                        }
                      >
                        {isRTL ? item.answerAr : item.answerEn}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </>
        )}

        {/* Direct Legal & Support Footer Links (Accessible Without Sign-In) */}
        <footer
          data-testid="auth-gate-legal-footer"
          className="w-full rounded-2xl bg-[var(--color-surface)] border border-[var(--color-line)] p-4 sm:p-5 space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              data-testid="auth-gate-legal-btn"
              onClick={() => setLegalModalState({ isOpen: true, tab: 'legal' })}
              className="w-full px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-line)] hover:border-[var(--color-accent)] text-xs font-semibold text-[var(--color-ink)] flex items-center justify-center gap-2 transition-colors min-h-[44px]"
            >
              <FileText className="w-3.5 h-3.5 text-[var(--color-accent)] shrink-0" />
              <span>
                {isRTL ? 'سياسة الخصوصية وشروط الاستخدام' : 'Privacy Policy & Terms'}
              </span>
            </button>

            <button
              type="button"
              data-testid="auth-gate-support-btn"
              onClick={() => setLegalModalState({ isOpen: true, tab: 'support' })}
              className="w-full px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-line)] hover:border-[var(--color-accent)] text-xs font-semibold text-[var(--color-ink)] flex items-center justify-center gap-2 transition-colors min-h-[44px]"
            >
              <Headphones className="w-3.5 h-3.5 text-[var(--color-accent)] shrink-0" />
              <span>{isRTL ? 'الدعم والتواصل' : 'Support & Contact'}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-xs text-[var(--color-muted)]">
            <a
              href="/privacy"
              onClick={(e) => {
                e.preventDefault();
                navigatePublicSection('privacy');
              }}
              className="hover:text-[var(--color-accent)] hover:underline"
            >
              {isRTL ? 'صفحة الخصوصية' : 'Privacy Page'}
            </a>
            <span aria-hidden="true">•</span>
            <a
              href="/terms"
              onClick={(e) => {
                e.preventDefault();
                navigatePublicSection('terms');
              }}
              className="hover:text-[var(--color-accent)] hover:underline"
            >
              {isRTL ? 'الشروط والأحكام' : 'Terms Page'}
            </a>
            <span aria-hidden="true">•</span>
            <a
              href="/guide"
              onClick={(e) => {
                e.preventDefault();
                navigatePublicSection('guide');
              }}
              className="hover:text-[var(--color-accent)] hover:underline"
            >
              {isRTL ? 'دليل التخطيط المالي' : 'Planning Guide'}
            </a>
            <span aria-hidden="true">•</span>
            <a
              href="/about"
              onClick={(e) => {
                e.preventDefault();
                navigatePublicSection('about');
              }}
              className="hover:text-[var(--color-accent)] hover:underline"
            >
              {isRTL ? 'عن رصيدي' : 'About'}
            </a>
            <span aria-hidden="true">•</span>
            <a
              href="/support"
              onClick={(e) => {
                e.preventDefault();
                navigatePublicSection('support');
              }}
              className="hover:text-[var(--color-accent)] hover:underline"
            >
              {isRTL ? 'الدعم' : 'Support'}
            </a>
            <span aria-hidden="true">•</span>
            <a
              href="/expense-tracker"
              onClick={(e) => {
                e.preventDefault();
                navigatePublicSection('expense-tracker');
              }}
              className="hover:text-[var(--color-accent)] hover:underline"
            >
              تطبيق تتبع المصاريف
            </a>
            <span aria-hidden="true">•</span>
            <a
              href="/expense-management"
              onClick={(e) => {
                e.preventDefault();
                navigatePublicSection('expense-management');
              }}
              className="hover:text-[var(--color-accent)] hover:underline"
            >
              إدارة المصاريف
            </a>
            <span aria-hidden="true">•</span>
            <a
              href="/monthly-budget"
              onClick={(e) => {
                e.preventDefault();
                navigatePublicSection('monthly-budget');
              }}
              className="hover:text-[var(--color-accent)] hover:underline"
            >
              الميزانية الشهرية
            </a>
            <span aria-hidden="true">•</span>
            <a
              href="/arabic-expense-app"
              onClick={(e) => {
                e.preventDefault();
                navigatePublicSection('arabic-expense-app');
              }}
              className="hover:text-[var(--color-accent)] hover:underline font-bold"
            >
              تطبيق مصاريف عربي
            </a>
            <span aria-hidden="true">•</span>
            <a
              href="/downloads"
              onClick={(e) => {
                e.preventDefault();
                navigatePublicSection('downloads');
              }}
              className="hover:text-[var(--color-accent)] hover:underline"
            >
              {isRTL ? 'تحميل تطبيق الأندرويد' : 'Download Android App'}
            </a>
            <span aria-hidden="true">•</span>
            <span>
              {isRTL ? 'للتواصل المباشر:' : 'Direct contact:'}{' '}
              <a
                href={`mailto:${SUPPORT_CONFIG.email}`}
                className="font-semibold text-[var(--color-accent)] hover:underline"
                dir="ltr"
              >
                {SUPPORT_CONFIG.email}
              </a>
            </span>
            <span aria-hidden="true">•</span>
            <span>
              {isRTL ? '© رَصِيدِي للإدارة المالية' : '© Raseedi Finance'}
            </span>
          </div>
        </footer>
      </main>

      {/* Back-to-Top Floating Button (appears after scrolling long landing/downloads pages) */}
      {showBackToTop && (
        <button
          type="button"
          onClick={handleBackToTop}
          data-testid="back-to-top-btn"
          aria-label={isRTL ? 'العودة إلى أعلى الصفحة' : 'Back to top'}
          className="fixed bottom-5 end-4 z-40 w-11 h-11 min-h-[44px] min-w-[44px] rounded-full bg-[var(--color-accent)] text-[var(--color-on-accent)] shadow-[var(--shadow-raised)] flex items-center justify-center raseedi-toast-enter raseedi-press focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-gold)]"
        >
          <ArrowUp className="w-5 h-5" aria-hidden="true" />
        </button>
      )}

      {/* Pre-Login Privacy Policy, Terms & Support Modal */}
      <SupportAndLegalModal
        isOpen={legalModalState.isOpen}
        onClose={() => setLegalModalState((prev) => ({ ...prev, isOpen: false }))}
        initialTab={legalModalState.tab}
        hideUpgradeAction={true}
      />
    </div>
  );
};
