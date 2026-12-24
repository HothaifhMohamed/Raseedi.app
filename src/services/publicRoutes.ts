export type PublicRouteSection =
  | 'overview'
  | 'privacy'
  | 'terms'
  | 'about'
  | 'support'
  | 'guide'
  | 'expense-tracker'
  | 'expense-management'
  | 'monthly-budget'
  | 'arabic-expense-app'
  | 'monthly-budget-guide'
  | 'best-expense-app-egypt'
  | 'debt-management'
  | 'receipts-vouchers'
  | 'money-circles-guide'
  | 'emergency-fund-guide'
  | 'salary-budget-guide'
  | 'downloads';

export interface PublisherCapabilityGuide {
  id: string;
  titleAr: string;
  titleEn: string;
  summaryAr: string;
  summaryEn: string;
  detailsAr: string[];
  detailsEn: string[];
}

export interface FinancialPlanningTip {
  id: string;
  tagAr: string;
  tagEn: string;
  titleAr: string;
  titleEn: string;
  bodyAr: string;
  bodyEn: string;
  actionHintAr: string;
  actionHintEn: string;
}

const VALID_PUBLIC_SECTIONS = new Set<PublicRouteSection>([
  'overview',
  'privacy',
  'terms',
  'about',
  'support',
  'guide',
  'expense-tracker',
  'expense-management',
  'monthly-budget',
  'arabic-expense-app',
  'monthly-budget-guide',
  'best-expense-app-egypt',
  'debt-management',
  'receipts-vouchers',
  'money-circles-guide',
  'emergency-fund-guide',
  'salary-budget-guide',
  'downloads',
]);

function normalizePathSegment(raw: string | null | undefined): string {
  if (!raw || typeof raw !== 'string') return '';
  return raw.trim().replace(/^#/, '').replace(/^\/+/, '').replace(/\/+$/, '').toLowerCase();
}

function mapSegmentToPublicSection(segment: string): PublicRouteSection | null {
  if (!segment) return null;
  const clean = segment.replace(/^\/+/, '').replace(/\/+$/, '').toLowerCase();
  if (clean === 'privacy' || clean === 'privacy-policy') return 'privacy';
  if (clean === 'terms' || clean === 'terms-of-use' || clean === 'legal') return 'terms';
  if (clean === 'about') return 'about';
  if (clean === 'support' || clean === 'contact') return 'support';
  if (clean === 'guide' || clean === 'tips') return 'guide';
  if (clean === 'expense-tracker') return 'expense-tracker';
  if (clean === 'expense-management') return 'expense-management';
  if (clean === 'monthly-budget') return 'monthly-budget';
  if (clean === 'arabic-expense-app') return 'arabic-expense-app';
  if (clean === 'arabic-expense-app/monthly-budget-guide' || clean === 'monthly-budget-guide') return 'monthly-budget-guide';
  if (clean === 'arabic-expense-app/best-expense-app-egypt' || clean === 'best-expense-app-egypt') return 'best-expense-app-egypt';
  if (clean === 'arabic-expense-app/debt-management' || clean === 'debt-management') return 'debt-management';
  if (clean === 'arabic-expense-app/receipts-vouchers' || clean === 'receipts-vouchers') return 'receipts-vouchers';
  if (clean === 'arabic-expense-app/money-circles-guide' || clean === 'money-circles-guide') return 'money-circles-guide';
  if (clean === 'arabic-expense-app/emergency-fund-guide' || clean === 'emergency-fund-guide') return 'emergency-fund-guide';
  if (clean === 'arabic-expense-app/salary-budget-guide' || clean === 'salary-budget-guide') return 'salary-budget-guide';
  if (clean === 'downloads' || clean === 'download') return 'downloads';
  return null;
}

/**
 * Parses clean public URL paths (`/privacy`, `/terms`, `/about`, `/support`, `/guide`)
 * as well as hash equivalents (`#/privacy`, `#/terms`, etc.) so unauthenticated
 * visitors and search/AdSense crawlers can read rich content and legal disclosures directly.
 */
export function parsePublicRouteFromLocation(
  pathname?: string | null,
  hash?: string | null
): PublicRouteSection {
  const fromHash = mapSegmentToPublicSection(normalizePathSegment(hash));
  if (fromHash && VALID_PUBLIC_SECTIONS.has(fromHash)) {
    return fromHash;
  }

  const fromPath = mapSegmentToPublicSection(normalizePathSegment(pathname));
  if (fromPath && VALID_PUBLIC_SECTIONS.has(fromPath)) {
    return fromPath;
  }

  return 'overview';
}

export function isPublicLegalOrInfoRoute(
  pathname?: string | null,
  hash?: string | null
): boolean {
  return parsePublicRouteFromLocation(pathname, hash) !== 'overview';
}

export function buildPublicRouteUrl(section: PublicRouteSection): string {
  switch (section) {
    case 'privacy':
      return '/privacy';
    case 'terms':
      return '/terms';
    case 'about':
      return '/about';
    case 'support':
      return '/support';
    case 'guide':
      return '/guide';
    case 'expense-tracker':
      return '/expense-tracker';
    case 'expense-management':
      return '/expense-management';
    case 'monthly-budget':
      return '/monthly-budget';
    case 'arabic-expense-app':
      return '/arabic-expense-app';
    case 'monthly-budget-guide':
      return '/arabic-expense-app/monthly-budget-guide';
    case 'best-expense-app-egypt':
      return '/arabic-expense-app/best-expense-app-egypt';
    case 'debt-management':
      return '/arabic-expense-app/debt-management';
    case 'receipts-vouchers':
      return '/arabic-expense-app/receipts-vouchers';
    case 'money-circles-guide':
      return '/arabic-expense-app/money-circles-guide';
    case 'emergency-fund-guide':
      return '/arabic-expense-app/emergency-fund-guide';
    case 'salary-budget-guide':
      return '/arabic-expense-app/salary-budget-guide';
    case 'downloads':
      return '/downloads';
    case 'overview':
    default:
      return '/';
  }
}

export const PUBLISHER_CAPABILITY_GUIDES: PublisherCapabilityGuide[] = [
  {
    id: 'expenses-ledger',
    titleAr: 'إدارة المصاريف والدخل وتصنيف الأولويات',
    titleEn: 'Expense & Income Tracking with Priority Classification',
    summaryAr:
      'منهجية منظمة لتسجيل التدفقات اليومية وربط كل عملية بتصنيف وأولوية صرف واضحة، مع سجل دقيق لتعديلات المبالغ وتأثيرها المالي.',
    summaryEn:
      'Structured daily cashflow logging that pairs every transaction with category tracking, spending priority tiers, and transparent edit history.',
    detailsAr: [
      'تسجيل سريع للمصاريف والدخل والتحويلات بين المحافظ مع دعم العملات المتعددة وسعر الصرف وقت العملية أو السعر الحي.',
      'تقسيم المصاريف إلى ضروريات وعادات عادية وكماليات لتكوين صورة حقيقية عن مواطن الهدر والادخار.',
      'عند تعديل قيمة معاملة مسجلة مسبقاً، يظل الرصيد الفعلي مطابقاً للواقع بينما ينعكس فارق التعديل بدقة في تقارير الفترة الحالية.',
    ],
    detailsEn: [
      'Fast logging for expenses, income, and inter-wallet transfers with multi-currency conversion using either current or historical transaction rates.',
      'Priority classification across Essential, Normal, and Leisure spending to surface real savings opportunities.',
      'When editing a historical transaction amount, wallet balances reconcile cleanly while adjustment deltas map accurately into statistics.',
    ],
  },
  {
    id: 'wallets-assets',
    titleAr: 'فصل المحافظ النقدية عن الأصول والمحافظ المستثناة',
    titleEn: 'Separating Spendable Wallets, Assets & Excluded Accounts',
    summaryAr:
      'تمييز واضح بين النقود المتاحة للصرف اليومي وبين المدخرات طويلة الأجل والأصول والعهد المستثناة من الرصيد الإجمالي.',
    summaryEn:
      'Clear separation between everyday liquid cash, long-term owned assets, and custody or excluded accounts.',
    detailsAr: [
      'تخصيص نوع كل محفظة: سيولة متاحة للصرف (نقدي، بنكي، محفظة إلكترونية) أو أصول وممتلكات (ذهب، شهادات ادخار، عقار، استثمار).',
      'خيار «استثناء من الرصيد الإجمالي» لعزل العهد أو الحسابات المستبعدة عن المؤشرات اليومية والإحصائيات الرئيسية.',
      'قفل المحافظ الحساسة برمز PIN مستقل وإخفاء الأرصدة بضغطة واحدة للخصوصية أثناء التصفح.',
    ],
    detailsEn: [
      'Classify each account as spendable liquidity (cash, checking, e-wallet) or owned wealth assets (savings certificates, gold, investments).',
      'Use "Exclude from Total Balance" to isolate custody funds or earmarked reserves from your primary home net flow and statistics.',
      'Protect sensitive wallets with individual PIN locks and quick balance-masking toggles.',
    ],
  },
  {
    id: 'budgets-forecast',
    titleAr: 'الميزانيات الشهرية ومؤشر الصرف الآمن',
    titleEn: 'Monthly Budgets & Safe-to-Spend Forecasting',
    summaryAr:
      'ضبط سقف الصرف وفق بداية الشهر المالي الخاص بك (مثل يوم الراتب) مع ترحيل الفائض وتوقعات نهاية الشهر.',
    summaryEn:
      'Control spending caps aligned with your custom payday fiscal cycle, complete with optional rollover and month-end projections.',
    detailsAr: [
      'تحديد يوم بداية الشهر المالي ليتطابق مع موعد نزول الراتب أو الدورة المحاسبية الفعلية بدلاً من التقويم الثابت فقط.',
      'تنبيهات استباقية عند الاقتراب من 80% من حد الميزانية لتعديل وتيرة الصرف قبل نهاية الشهر.',
      'حساب تلقائي لمؤشر «المتاح للصرف الآمن يومياً» وتوقع إجمالي الإنفاق بنهاية الدورة المالية.',
    ],
    detailsEn: [
      'Configure your custom fiscal start day so monthly budgets match your salary schedule rather than generic calendar dates.',
      'Receive early budget threshold alerts around 80% utilization so you can rebalance discretionary spend on time.',
      'Automatic daily Safe-to-Spend guidance alongside live month-end spend forecasting.',
    ],
  },
  {
    id: 'rosca-business',
    titleAr: 'الجمعيات المالية، الديون، ومساحات عمل الشركات',
    titleEn: 'Money Circles (ROSCAs), Debts & Enterprise Workspaces',
    summaryAr:
      'إدارة الجمعيات الشهرية وجدول الاستلام والدفعات، متابعة الأقساط، وتشغيل حسابات المؤسسات بصلاحيات واعتمادات مستقلة.',
    summaryEn:
      'Organize rotating money circles, track debt installments, and operate multi-user company workspaces with isolated ledgers.',
    detailsAr: [
      'متابعة الجمعيات المالية: عدد الأعضاء، القسط الشهري، ترتيب الدور المتوقع للقبض، وتوثيق كل دفعة في المحفظة.',
      'جدول الديون والأقساط المستحقة لك أو عليك مع ربط السداد الجزئي والكلي مباشرة بالرصيد.',
      'مساحات عمل للشركات بعملتها وضرائبها ومراكز التكلفة الخاصة، مع صلاحيات فريق (مالك، مدير، محاسب، موظف) وسجل تدقيق.',
    ],
    detailsEn: [
      'Manage money circles (ROSCAs): track monthly shares, expected payout turn, and optional automatic wallet deductions.',
      'Keep clear ledgers of receivables, loans, and installments with linked partial or full repayments.',
      'Run dedicated Business Workspaces with role-based approvals, cost centers, VAT tracking, and formal audit trails.',
    ],
  },
];

export const FINANCIAL_PLANNING_TIPS: FinancialPlanningTip[] = [
  {
    id: 'tip-50-30-20',
    tagAr: 'توزيع الدخل',
    tagEn: 'Income Allocation',
    titleAr: 'طبّق قاعدة 50 / 30 / 20 بتصنيف الأولويات',
    titleEn: 'Apply the 50 / 30 / 20 Rule Using Spending Priorities',
    bodyAr:
      'وجّه 50% من دخلك الشهري للالتزامات الأساسية (السكن، الفواتير، الغذاء، المواصلات)، و30% للنفقات المرنة والترفيهية، واحجز 20% فور استلام الراتب للادخار وسداد الالتزامات. مراجعة توزيع الأولويات في شاشة الإحصائيات تكشف سريعاً ما إذا كانت الكماليات تزاحم خطتك الادخارية.',
    bodyEn:
      'Aim to allocate roughly 50% of net monthly income to Essentials (housing, utilities, groceries, transport), 30% to discretionary lifestyle choices, and 20% immediately to savings or debt reduction. Checking Raseedi’s priority breakdown highlights quickly if leisure spend is crowding out savings.',
    actionHintAr: 'استخدم وسم الأولوية (أساسي / عادي / ترفيهي) مع كل مصروف.',
    actionHintEn: 'Tag every expense as Essential, Normal, or Leisure to audit your mix.',
  },
  {
    id: 'tip-emergency-buffer',
    tagAr: 'صندوق الطوارئ',
    tagEn: 'Emergency Fund',
    titleAr: 'اعزل مدخرات الطوارئ في محفظة أصول مستثناة',
    titleEn: 'Isolate Emergency Savings in an Asset or Excluded Wallet',
    bodyAr:
      'الخلط بين مصروف الجيب اليومي ومدخرات الأزمات يؤدي غالباً لاستنزاف المدخرات دون ملاحظة. أنشئ محفظة مخصصة لصندوق الطوارئ (بهدف تغطية 3 إلى 6 أشهر من المصاريف الأساسية) وصنّفها كأصل أو فعّل استثناءها من رصيد الصرف المتاح حتى لا تظهر ضمن السيولة اليومية.',
    bodyEn:
      'Mixing daily spending cash with emergency reserves leads to silent balance erosion. Create a dedicated wallet for a 3–6 month emergency buffer, mark it as an Owned Asset or Excluded from total liquidity, and only track intentional transfers into it.',
    actionHintAr: 'فعّل «استثناء من الرصيد الإجمالي» لمحافظ الأمان والطوارئ.',
    actionHintEn: 'Enable "Exclude from total balance" on reserve and custody wallets.',
  },
  {
    id: 'tip-salary-cycle',
    tagAr: 'الدورة الشهرية',
    tagEn: 'Payday Cycle',
    titleAr: 'اضبط بداية الشهر المالي والجمعيات على يوم الراتب',
    titleEn: 'Synchronize Your Fiscal Start Day & Circles with Payday',
    bodyAr:
      'إذا كنت تستلم دخلك في يوم 25 أو 28 من الشهر، فإن حساب الميزانية من يوم 1 يعطي أرقاماً مضللة في الأسبوع الأخير. ضبط «بداية الشهر المالي» في الإعدادات ليتزامن مع يوم الراتب يضمن توزيعاً واقعياً لقسط الجمعية والأقساط الثابتة قبل بداية الصرف الحر.',
    bodyEn:
      'If your salary arrives on the 25th or 28th, calendar-month budgets skew your last week of spending. Setting your custom fiscal month start day to payday keeps money circle shares, fixed bills, and daily allowances aligned with real cash arrival.',
    actionHintAr: 'خصّص «يوم بداية الشهر» من الإعدادات ثم أنشئ ميزانية شاملة.',
    actionHintEn: 'Set your custom first day of the month in Settings before sizing budgets.',
  },
  {
    id: 'tip-weekly-audit',
    tagAr: 'المراجعة الأسبوعية',
    tagEn: 'Weekly Audit',
    titleAr: 'خصص 5 دقائق أسبوعياً لمراجعة الصرف الصغير المتكرر',
    titleEn: 'Run a 5-Minute Weekly Review of Recurring Micro-Expenses',
    bodyAr:
      'المشتريات اليومية الصغيرة والاشتراكات المنسية تمثل غالباً ما بين 12% و18% من إجمالي الإنفاق الشهري. راجع أعلى 3 تصنيفات في الإحصائيات كل نهاية أسبوع، وحوّل المدفوعات المتكررة الصحيحة إلى قوالب جاهزة حتى تظل جميع التزاماتك مرئية قبل استحقاقها.',
    bodyEn:
      'Frequent small purchases and forgotten subscriptions often consume 12%–18% of monthly income. Review your top three expense categories each week and save legitimate recurring bills as templates so fixed obligations stay visible ahead of due dates.',
    actionHintAr: 'استفد من قوالب المعاملات الجاهزة وتنبيهات الميزانية المبكرة.',
    actionHintEn: 'Turn predictable repeat bills into 1-tap templates and watch 80% alerts.',
  },
];
