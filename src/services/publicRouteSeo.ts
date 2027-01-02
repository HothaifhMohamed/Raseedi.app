import type { PublicRouteSection } from './publicRoutes.ts';

export const SITE_BASE_URL = 'https://raseedi-app-steel.vercel.app';
export const PUBLIC_SEO_LASTMOD = '2026-12-30';

export interface RouteSeoMetadata {
  title: string;
  description: string;
  canonical: string;
}

export const ROUTE_SEO_MAP: Record<PublicRouteSection, RouteSeoMetadata> = {
  overview: {
    title: 'رصيدي | تطبيق تتبع المصاريف وإدارة الميزانية الشهرية',
    description:
      'تطبيق رَصِيدِي للإدارة المالية المتكاملة للأفراد والشركات: تتبع المصاريف، الميزانيات، الجمعيات المالية، حسابات المؤسسات، الضرائب، وسندات القبض والصرف دون اتصال.',
    canonical: `${SITE_BASE_URL}/`,
  },
  about: {
    title: 'عن رصيدي | قصة المنصة ومنهجية إدارة المال دون اتصال',
    description:
      'تعرف على منصة رَصِيدِي، كيفية عمل التخزين المحلي أولاً والمزامنة السحابية الاختيارية، فصل السيولة عن الأصول، وخطط الاستخدام المجاني وباقة PRO.',
    canonical: `${SITE_BASE_URL}/about`,
  },
  guide: {
    title: 'دليل الاستخدام والتخطيط المالي العملي | رصيدي',
    description:
      'دليل شامل لبدء استخدام رَصِيدِي: ضبط المحافظ وبداية الشهر المالي، توزيع الراتب، تنظيم الجمعيات والديون، والوصول لجميع الشروحات المالية.',
    canonical: `${SITE_BASE_URL}/guide`,
  },
  privacy: {
    title: 'سياسة الخصوصية وحماية البيانات المالية | رصيدي',
    description:
      'تفاصيل تخزين بياناتك محلياً في المتصفح ومزامنة Firebase السحابية المعزولة، وضوابط ملفات تعريف الارتباط والإعلانات وحذف الحساب في رَصِيدِي.',
    canonical: `${SITE_BASE_URL}/privacy`,
  },
  terms: {
    title: 'شروط الاستخدام ومسؤولية السجلات والاشتراكات | رصيدي',
    description:
      'الأحكام المنظمة لاستخدام تطبيق رَصِيدِي، مسؤولية مراجعة القيود وأسعار الصرف، قواعد النسخ الاحتياطي، وشروط باقات PRO ومساحات عمل الشركات.',
    canonical: `${SITE_BASE_URL}/terms`,
  },
  support: {
    title: 'الدعم الفني والتواصل الرسمي واستعادة النسخ | رصيدي',
    description:
      'قنوات التواصل الرسمية مع فريق رَصِيدِي عبر البريد الإلكتروني وواتساب لحل مشكلات النسخ الاحتياطي، استعادة البيانات، الاشتراكات، ومساحات العمل.',
    canonical: `${SITE_BASE_URL}/support`,
  },
  downloads: {
    title: 'تحميل تطبيق رصيدي للأندرويد بصيغة APK وبصمة SHA-256 | رصيدي',
    description:
      'صفحة التحميل الرسمية لتطبيق رَصِيدِي على أندرويد مع عرض رقم الإصدار، إرشادات التثبيت الآمن، وبصمة شهادة التوقيع SHA-256 للتحقق.',
    canonical: `${SITE_BASE_URL}/downloads`,
  },
  'expense-tracker': {
    title: 'تطبيق تتبع المصاريف اليومية وتصنيف الأولويات | رصيدي',
    description:
      'دليل عملي لاستخدام تطبيق تتبع المصاريف من رَصِيدِي: تسجيل الإنفاق النقدي والبنكي، تصنيف الأولويات، العمل بـ 146 عملة دون إنترنت، ومثال رقمي توضيحي.',
    canonical: `${SITE_BASE_URL}/expense-tracker`,
  },
  'expense-management': {
    title: 'برنامج إدارة المصاريف وفصل السيولة عن الأصول | رصيدي',
    description:
      'كيف تستخدم برنامج إدارة المصاريف في رَصِيدِي لعزل العهد والمدخرات عن سيولة الصرف اليومي، تشغيل مساحات عمل الشركات، ومراجعة صافي التدفق النقدي.',
    canonical: `${SITE_BASE_URL}/expense-management`,
  },
  'monthly-budget': {
    title: 'برنامج إدارة الميزانية الشهرية وضبط سقف الصرف | رصيدي',
    description:
      'إعداد برنامج إدارة الميزانية الشهرية حسب يوم الراتب مع ترحيل الفائض Rollover، تنبيهات الاقتراب من 80%، ومؤشر المتاح للصرف الآمن يومياً.',
    canonical: `${SITE_BASE_URL}/monthly-budget`,
  },
  'arabic-expense-app': {
    title: 'تطبيق مصاريف عربي متكامل للأفراد والعائلات والشركات | رصيدي',
    description:
      'مركز المعرفة لتطبيق مصاريف عربي يدعم RTL والأرقام العربية الواضحة، العمل دون إنترنت، الجمعيات والديون، والفصل بين الحساب الشخصي وحسابات العمل.',
    canonical: `${SITE_BASE_URL}/arabic-expense-app`,
  },
  'monthly-budget-guide': {
    title: 'كيفية تنظيم ميزانية شهرية عملية خطوة بخطوة | رصيدي',
    description:
      'شرح تفصيلي لكيفية تنظيم ميزانية شهرية مرنة باستخدام قاعدة 50/30/20، ضبط بداية الدورة المالية، التعامل مع المصاريف الموسمية، ومثال رقمي افتراضي.',
    canonical: `${SITE_BASE_URL}/arabic-expense-app/monthly-budget-guide`,
  },
  'best-expense-app-egypt': {
    title: 'تطبيق للمصاريف في مصر: معايير الاختيار والتجربة العملية | رصيدي',
    description:
      'المعايير العملية لاختيار تطبيق للمصاريف في مصر: دعم الجنيه والمحافظ الإلكترونية، العمل دون إنترنت، حساب الجمعيات والأقساط، ومقارنة واقعية مع رَصِيدِي.',
    canonical: `${SITE_BASE_URL}/arabic-expense-app/best-expense-app-egypt`,
  },
  'debt-management': {
    title: 'تطبيق إدارة الديون والأقساط والجمعيات بوضوح | رصيدي',
    description:
      'دليل عملي لاستخدام تطبيق إدارة الديون في رَصِيدِي لتوثيق السلف المستحقة لك وعليك، ربط السداد الجزئي والكلي بالمحافظ، وتجنب تراكم الأقساط.',
    canonical: `${SITE_BASE_URL}/arabic-expense-app/debt-management`,
  },
  'receipts-vouchers': {
    title: 'برنامج سندات قبض وصرف وأرشفة الفواتير بالهاتف | رصيدي',
    description:
      'تنظيم سندات القبض والصرف ومسح الإيصالات بكاميرا الهاتف في باقة PRO ومكاتب العمل: تقليل الأخطاء اليدوية وحفظ مرفقات الفواتير في دفاتر منظمة.',
    canonical: `${SITE_BASE_URL}/arabic-expense-app/receipts-vouchers`,
  },
  'money-circles-guide': {
    title: 'دليل الجمعيات المالية: التخطيط واختيار الدور وحماية الميزانية | رصيدي',
    description:
      'دليل متكامل عن الجمعيات المالية في مصر: متى تدخل جمعية، نسبة القسط الآمنة من الراتب، مقارنة الدور الأول بالأخير، مثال رقمي افتراضي، وأخطاء شائعة.',
    canonical: `${SITE_BASE_URL}/arabic-expense-app/money-circles-guide`,
  },
  'emergency-fund-guide': {
    title: 'دليل صندوق الطوارئ: حساب الهدف وبناؤه وعزله عن الصرف | رصيدي',
    description:
      'كيف تحسب حجم صندوق الطوارئ المناسب من مصاريفك الأساسية، ترتيب الأولوية مع الديون، أين تحفظه ليبقى سائلاً، ومثال رقمي افتراضي للوصول للهدف.',
    canonical: `${SITE_BASE_URL}/arabic-expense-app/emergency-fund-guide`,
  },
  'salary-budget-guide': {
    title: 'دليل ميزانية يوم الراتب: توزيع الدخل في أول ساعة | رصيدي',
    description:
      'خطة عملية ليوم الراتب تمنع تبخر الدخل في الأسبوع الأول: حجز الثوابت، استقطاع الادخار أولاً، توزيع المصروف الأسبوعي، ومثال افتراضي متكامل.',
    canonical: `${SITE_BASE_URL}/arabic-expense-app/salary-budget-guide`,
  },
};

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeHtmlText(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function replaceOrInsertMeta(
  html: string,
  attrName: 'name' | 'property',
  attrValue: string,
  content: string
): string {
  const escapedContent = escapeHtmlAttr(content);
  const tagRegex = new RegExp(
    `<meta\\s+[^>]*${attrName}=["']${attrValue}["'][^>]*>`,
    'i'
  );
  const replacement = `<meta ${attrName}="${attrValue}" content="${escapedContent}" />`;
  if (tagRegex.test(html)) {
    return html.replace(tagRegex, replacement);
  }
  return html.replace(/<\/head>/i, `    ${replacement}\n  </head>`);
}

export function applyRouteSeo(html: string, section: PublicRouteSection | string): string {
  const info = ROUTE_SEO_MAP[section as PublicRouteSection];
  if (!info) return html;

  let updated = html.replace(
    /<title>[\s\S]*?<\/title>/i,
    `<title>${escapeHtmlText(info.title)}</title>`
  );

  if (/<link\s+rel=["']canonical["'][^>]*>/i.test(updated)) {
    updated = updated.replace(
      /<link\s+rel=["']canonical["'][^>]*>/i,
      `<link rel="canonical" href="${escapeHtmlAttr(info.canonical)}" />`
    );
  } else {
    updated = updated.replace(
      /<\/head>/i,
      `    <link rel="canonical" href="${escapeHtmlAttr(info.canonical)}" />\n  </head>`
    );
  }

  updated = replaceOrInsertMeta(updated, 'name', 'description', info.description);
  updated = replaceOrInsertMeta(updated, 'property', 'og:title', info.title);
  updated = replaceOrInsertMeta(updated, 'property', 'og:description', info.description);
  updated = replaceOrInsertMeta(updated, 'property', 'og:url', info.canonical);
  updated = replaceOrInsertMeta(updated, 'name', 'twitter:title', info.title);
  updated = replaceOrInsertMeta(updated, 'name', 'twitter:description', info.description);

  return updated;
}
