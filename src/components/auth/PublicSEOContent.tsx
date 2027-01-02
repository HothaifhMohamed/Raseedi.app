import React from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Calculator,
  CheckCircle2,
  Home,
  Layers,
} from 'lucide-react';
import {
  buildPublicRouteUrl,
  type PublicRouteSection,
} from '../../services/publicRoutes';
import {
  EDITORIAL_ARTICLES,
  type EditorialSectionKey,
} from '../../data/publicEditorialContent';
import { DownloadsCard } from '../downloads/DownloadsCard';

interface PublicSEOContentProps {
  section: PublicRouteSection;
  onNavigate: (section: PublicRouteSection) => void;
  isRTL: boolean;
}

const HUB_TOPICS: Array<{ section: PublicRouteSection; title: string; summary: string }> = [
  {
    section: 'monthly-budget-guide',
    title: 'كيفية تنظيم ميزانية شهرية عملياً',
    summary: 'خطوات واضحة لحصر الثوابت وتوزيع الدخل وفق 50/30/20 ومثال رقمي افتراضي.',
  },
  {
    section: 'best-expense-app-egypt',
    title: 'معايير اختيار تطبيق للمصاريف في مصر',
    summary: 'دعم الجنيه والمحافظ الإلكترونية والعمل دون إنترنت والجمعيات المالية.',
  },
  {
    section: 'debt-management',
    title: 'تطبيق إدارة الديون والأقساط',
    summary: 'تنظيم المستحقات لك وعليك وربط السداد الجزئي والكلي بالمحافظ.',
  },
  {
    section: 'receipts-vouchers',
    title: 'برنامج سندات قبض وصرف ومسح الفواتير',
    summary: 'توثيق الفواتير بكاميرا الهاتف وإدارة سندات العمل ومراكز التكلفة.',
  },
  {
    section: 'money-circles-guide',
    title: 'دليل الجمعيات المالية الشامل',
    summary: 'حساب القسط الآمن ومقارنة الدور الأول بالأخير وحماية دورة الراتب.',
  },
  {
    section: 'emergency-fund-guide',
    title: 'دليل صندوق الطوارئ وعزله عن الصرف',
    summary: 'احتساب احتياطي 3 إلى 6 أشهر من المصاريف الأساسية وعزله بأمان.',
  },
  {
    section: 'salary-budget-guide',
    title: 'دليل ميزانية يوم الراتب في أول ساعة',
    summary: 'توزيع الدخل قبل الصرف وتقسيم المصروف المرن على الأسابيع.',
  },
  {
    section: 'expense-tracker',
    title: 'تطبيق تتبع المصاريف اليومية',
    summary: 'التسجيل الفوري، تصنيف الأولويات، وتعدد العملات دون إنترنت.',
  },
];

const INTERNAL_NAV_LINKS: Array<{ section: PublicRouteSection; label: string }> = [
  { section: 'expense-tracker', label: 'تطبيق تتبع المصاريف' },
  { section: 'expense-management', label: 'برنامج إدارة المصاريف' },
  { section: 'monthly-budget', label: 'برنامج الميزانية الشهرية' },
  { section: 'arabic-expense-app', label: 'دليل تطبيق مصاريف عربي' },
  { section: 'money-circles-guide', label: 'دليل الجمعيات المالية' },
  { section: 'emergency-fund-guide', label: 'دليل صندوق الطوارئ' },
  { section: 'salary-budget-guide', label: 'دليل ميزانية يوم الراتب' },
  { section: 'debt-management', label: 'إدارة الديون والأقساط' },
  { section: 'receipts-vouchers', label: 'سندات القبض والصرف' },
  { section: 'guide', label: 'دليل الاستخدام' },
  { section: 'about', label: 'عن رَصِيدِي' },
];

export const PublicSEOContent: React.FC<PublicSEOContentProps> = ({
  section,
  onNavigate,
  isRTL,
}) => {
  if (section === 'downloads') {
    return <DownloadsCard onBackHome={() => onNavigate('overview')} isRTL={isRTL} />;
  }

  const article = EDITORIAL_ARTICLES[section as EditorialSectionKey];
  if (!article) return null;

  const LinkArrow = isRTL ? ArrowLeft : ArrowRight;

  const handleAnchorClick = (
    e: React.MouseEvent<HTMLAnchorElement>,
    target: PublicRouteSection
  ) => {
    e.preventDefault();
    onNavigate(target);
  };

  return (
    <article
      data-testid={`public-${section}-page`}
      className="w-full rounded-2xl bg-[var(--color-surface)] border border-[var(--color-line)] p-6 sm:p-8 space-y-7 text-[var(--color-ink)]"
    >
      {/* Header & Intro */}
      <header className="space-y-3 pb-5 border-b border-[var(--color-line)]">
        <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--color-accent)]">
          <BookOpen className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{article.badge}</span>
        </div>
        <h1 className="font-title text-2xl sm:text-3xl font-bold leading-snug text-[var(--color-ink)]">
          {article.h1}
        </h1>
        <p className="text-sm sm:text-base text-[var(--color-muted)] leading-relaxed">
          {article.intro}
        </p>
      </header>

      {/* Main Educational Sections */}
      <div className="space-y-6">
        {article.sections.map((block) => (
          <section key={block.heading} className="space-y-3">
            <h2 className="font-title text-base sm:text-lg font-bold text-[var(--color-ink)]">
              {block.heading}
            </h2>
            <div className="space-y-3 text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed">
              {block.paragraphs.map((para, idx) => (
                <p key={idx}>{para}</p>
              ))}
            </div>
            {block.bullets && block.bullets.length > 0 && (
              <ul className="space-y-2 pt-1 text-xs sm:text-sm text-[var(--color-ink)]/90 leading-relaxed">
                {block.bullets.map((bullet) => (
                  <li key={bullet} className="flex items-start gap-2">
                    <CheckCircle2
                      className="w-4 h-4 text-[var(--color-accent)] shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <span>{bullet}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>

      {/* Topic Hub Directory Grid for /arabic-expense-app */}
      {section === 'arabic-expense-app' && (
        <section className="space-y-3 pt-2">
          <h2 className="font-title text-base sm:text-lg font-bold text-[var(--color-ink)] flex items-center gap-2">
            <Layers className="w-4 h-4 text-[var(--color-accent)] shrink-0" aria-hidden="true" />
            <span>دليل الموضوعات والأدلة المالية المتخصصة</span>
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {HUB_TOPICS.map((item) => (
              <a
                key={item.section}
                href={buildPublicRouteUrl(item.section)}
                onClick={(e) => handleAnchorClick(e, item.section)}
                className="p-4 rounded-xl bg-[var(--color-bg)] border border-[var(--color-line)] hover:border-[var(--color-accent)] transition-colors space-y-1.5 block"
              >
                <h3 className="font-bold text-sm text-[var(--color-ink)] flex items-center justify-between gap-2">
                  <span>{item.title}</span>
                  <LinkArrow className="w-3.5 h-3.5 text-[var(--color-accent)] shrink-0" aria-hidden="true" />
                </h3>
                <p className="text-xs text-[var(--color-muted)] leading-relaxed">{item.summary}</p>
              </a>
            ))}
          </div>
        </section>
      )}

      {/* Clearly-Labelled Hypothetical Numeric Example */}
      <section className="p-4 sm:p-5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-line)] space-y-3">
        <div className="space-y-1">
          <h2 className="font-title text-sm sm:text-base font-bold text-[var(--color-ink)] flex items-center gap-2">
            <Calculator className="w-4 h-4 text-[var(--color-accent)] shrink-0" aria-hidden="true" />
            <span>{article.example.title}</span>
          </h2>
          <p className="text-xs font-semibold text-[var(--color-gold-text)] dark:text-[var(--color-gold)]">
            {article.example.disclaimer}
          </p>
        </div>

        <dl className="divide-y divide-[var(--color-line)] rounded-lg bg-[var(--color-surface)] border border-[var(--color-line)]">
          {article.example.rows.map((row) => (
            <div
              key={row.label}
              className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm"
            >
              <dt className="text-[var(--color-muted)] font-medium">{row.label}</dt>
              <dd className="font-bold num-tabular text-[var(--color-ink)]">
                <bdi dir="ltr">{row.value}</bdi>
              </dd>
            </div>
          ))}
        </dl>

        <p className="text-xs sm:text-sm text-[var(--color-ink)]/90 leading-relaxed pt-1">
          {article.example.takeaway}
        </p>
      </section>

      {/* Common Mistakes & How to Avoid Them */}
      <section className="space-y-3">
        <h2 className="font-title text-base sm:text-lg font-bold text-[var(--color-ink)] flex items-center gap-2">
          <AlertTriangle
            className="w-4 h-4 text-[var(--color-gold-text)] dark:text-[var(--color-gold)] shrink-0"
            aria-hidden="true"
          />
          <span>{article.mistakesHeading}</span>
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {article.mistakes.map((item) => (
            <div
              key={item.title}
              className="p-4 rounded-xl bg-[var(--color-bg)] border border-[var(--color-line)] space-y-1.5"
            >
              <h3 className="text-xs sm:text-sm font-bold text-[var(--color-ink)]">
                {item.title}
              </h3>
              <p className="text-xs text-[var(--color-muted)] leading-relaxed">{item.detail}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Descriptive Contextual Internal Links */}
      <section className="space-y-3 pt-2 border-t border-[var(--color-line)]">
        <h2 className="font-title text-sm sm:text-base font-bold text-[var(--color-ink)]">
          {article.relatedHeading}
        </h2>
        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {article.relatedLinks.map((link) => (
            <li key={link.section}>
              <a
                href={buildPublicRouteUrl(link.section)}
                onClick={(e) => handleAnchorClick(e, link.section)}
                className="p-3 rounded-xl bg-[var(--color-bg)] border border-[var(--color-line)] hover:border-[var(--color-accent)] transition-colors flex items-start justify-between gap-2 h-full"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="text-xs font-bold text-[var(--color-accent)] hover:underline">
                    {link.label}
                  </div>
                  <div className="text-xs text-[var(--color-muted)] leading-snug">
                    {link.context}
                  </div>
                </div>
                <LinkArrow className="w-3.5 h-3.5 text-[var(--color-muted)] shrink-0 mt-0.5" aria-hidden="true" />
              </a>
            </li>
          ))}
        </ul>
      </section>

      {/* Crawlable Cross-Site Navigation Bar */}
      <nav
        aria-label="روابط الصفحات والمقالات المالية في رصيدي"
        className="flex flex-wrap items-center gap-2 pt-5 border-t border-[var(--color-line)] text-xs font-semibold"
      >
        <a
          href="/"
          onClick={(e) => handleAnchorClick(e, 'overview')}
          className="px-3 py-1.5 rounded-lg bg-[var(--color-accent)] text-[var(--color-on-accent)] inline-flex items-center gap-1.5 hover:opacity-90 transition-opacity"
        >
          <Home className="w-3.5 h-3.5" aria-hidden="true" />
          <span>الرئيسية (تسجيل الدخول / تجربة التطبيق)</span>
        </a>
        {INTERNAL_NAV_LINKS.filter((item) => item.section !== section).map((item) => (
          <a
            key={item.section}
            href={buildPublicRouteUrl(item.section)}
            onClick={(e) => handleAnchorClick(e, item.section)}
            className="px-3 py-1.5 rounded-lg bg-[var(--color-surface-subtle)] text-[var(--color-ink)] hover:bg-[var(--color-line)] transition-colors"
          >
            {item.label}
          </a>
        ))}
      </nav>
    </article>
  );
};
