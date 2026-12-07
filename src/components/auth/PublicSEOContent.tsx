import React from 'react';
import { BookOpen, ArrowLeft, ArrowRight, CheckCircle2, Sparkles, Home, Layers, FileText } from 'lucide-react';
import type { PublicRouteSection } from '../../services/publicRoutes';

interface PublicSEOContentProps {
  section: PublicRouteSection;
  onNavigate: (section: PublicRouteSection) => void;
  isRTL: boolean;
}

export const PublicSEOContent: React.FC<PublicSEOContentProps> = ({ section, onNavigate, isRTL }) => {
  const renderInternalNav = () => (
    <div className="flex flex-wrap items-center gap-2 pt-6 border-t border-[var(--color-line)] text-xs font-semibold">
      <button
        type="button"
        onClick={() => onNavigate('overview')}
        className="px-3 py-1.5 rounded-lg bg-[var(--color-accent)] text-[var(--color-on-accent)] flex items-center gap-1.5 hover:opacity-90 transition-opacity"
      >
        <Home className="w-3.5 h-3.5" />
        <span>الرئيسية (تسجيل الدخول / تجربة التطبيق)</span>
      </button>
      <button
        type="button"
        onClick={() => onNavigate('expense-tracker')}
        className="px-3 py-1.5 rounded-lg bg-[var(--color-surface-subtle)] text-[var(--color-ink)] hover:bg-[var(--color-line)] transition-colors"
      >
        تطبيق تتبع المصاريف
      </button>
      <button
        type="button"
        onClick={() => onNavigate('expense-management')}
        className="px-3 py-1.5 rounded-lg bg-[var(--color-surface-subtle)] text-[var(--color-ink)] hover:bg-[var(--color-line)] transition-colors"
      >
        برنامج إدارة المصاريف
      </button>
      <button
        type="button"
        onClick={() => onNavigate('monthly-budget')}
        className="px-3 py-1.5 rounded-lg bg-[var(--color-surface-subtle)] text-[var(--color-ink)] hover:bg-[var(--color-line)] transition-colors"
      >
        إدارة الميزانية الشهرية
      </button>
      <button
        type="button"
        onClick={() => onNavigate('arabic-expense-app')}
        className="px-3 py-1.5 rounded-lg bg-[var(--color-gold)]/15 text-[var(--color-gold-text)] flex items-center gap-1.5 hover:bg-[var(--color-gold)]/25 transition-colors"
      >
        <Layers className="w-3.5 h-3.5" />
        <span>دليل تطبيق مصاريف عربي</span>
      </button>
    </div>
  );

  if (section === 'expense-tracker') {
    return (
      <article className="w-full rounded-2xl bg-[var(--color-surface)] border border-[var(--color-line)] p-6 sm:p-8 space-y-6 text-[var(--color-ink)]">
        <header className="space-y-3">
          <div className="text-xs font-bold text-[var(--color-accent)]">صفحة تخصصية مالية</div>
          <h1 className="font-title text-2xl sm:text-3xl font-bold leading-tight">
            تطبيق تتبع المصاريف الأفضل لإدارة دخلك اليومي
          </h1>
          <p className="text-sm text-[var(--color-muted)] leading-relaxed">
            استخدم <strong>تطبيق تتبع المصاريف</strong> من رصيدي للسيطرة الكاملة على نفقاتك اليومية، تصنيف مصروفاتك إلى ضروريات وكماليات، ومتابعة رصيد محافظك بكل سهولة ويسر.
          </p>
        </header>

        <section className="space-y-4 text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed">
          <h2 className="text-base font-bold text-[var(--color-ink)]">لماذا تحتاج إلى تطبيق تتبع المصاريف؟</h2>
          <p>
            الكثير منا يلاحظ تناقص دخله قبل نهاية الشهر دون معرفة واضحة لمواطن الهدر. يتيح لك تطبيق تتبع المصاريف تسجيل كل معاملة فور حدوثها، سواء كنت تنفق نقداً أو عبر المحافظ الإلكترونية والحسابات البنكية، مع دعم كامل للعملات الحية وأسعار الصرف.
          </p>
          <ul className="space-y-2 pt-2">
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-[var(--color-accent)] shrink-0 mt-0.5" />
              <span>تصنيف العمليات بدقة (مطاعم، مواصلات، فواتير، تسوق، صحة).</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-[var(--color-accent)] shrink-0 mt-0.5" />
              <span>المسح الذكي للإيصالات عبر كاميرا الهاتف لتوفير الوقت.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-[var(--color-accent)] shrink-0 mt-0.5" />
              <span>إمكانية العمل دون اتصال بالإنترنت (Offline-First) مع مزامنة سحابية آمنة لاحقاً.</span>
            </li>
          </ul>
        </section>

        {renderInternalNav()}
      </article>
    );
  }

  if (section === 'expense-management') {
    return (
      <article className="w-full rounded-2xl bg-[var(--color-surface)] border border-[var(--color-line)] p-6 sm:p-8 space-y-6 text-[var(--color-ink)]">
        <header className="space-y-3">
          <div className="text-xs font-bold text-[var(--color-accent)]">برنامج متكامل للأفراد والشركات</div>
          <h1 className="font-title text-2xl sm:text-3xl font-bold leading-tight">
            برنامج إدارة المصاريف والسيولة النقدية بدقة
          </h1>
          <p className="text-sm text-[var(--color-muted)] leading-relaxed">
            من خلال <strong>برنامج إدارة المصاريف</strong> في رصيدي، يمكنك فصل الأموال المتاحة للصرف اليومي عن الأصول والمستحقات، وإدارة دفاتر المؤسسات ومراكز التكلفة بسهولة.
          </p>
        </header>

        <section className="space-y-4 text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed">
          <h2 className="text-base font-bold text-[var(--color-ink)]">خصائص برنامج إدارة المصاريف الاحترافي</h2>
          <p>
            إدارة الأموال تتجاوز مجرد كتابة الأرقام؛ فهي تتطلب نظاماً يفصل بين السيولة النقدية القابلة للصرف وبين الأصول طويلة الأجل (كالذهب والشهادات والعقارات). يوفر برنامج إدارة المصاريف تقارير شهرية وإحصائيات بيانية واضحة لكشف صافي التدفق النقدي.
          </p>
          <div className="p-4 rounded-xl bg-[var(--color-bg)] border border-[var(--color-line)] space-y-2">
            <h3 className="font-bold text-[var(--color-ink)] text-xs">مقارنة سريعة مع الأدوات التقليدية:</h3>
            <p className="text-xs text-[var(--color-muted)]">
              بينما تعتمد الجداول التقليدية على الإدخال اليدوي المعقد، يمنحك رصيدي قوالب جاهزة، تنبيهات استباقية قبل استنفاد الميزانية، وحماية تامة للبيانات عبر تشفير محلي وسحابي.
            </p>
          </div>
        </section>

        {renderInternalNav()}
      </article>
    );
  }

  if (section === 'monthly-budget') {
    return (
      <article className="w-full rounded-2xl bg-[var(--color-surface)] border border-[var(--color-line)] p-6 sm:p-8 space-y-6 text-[var(--color-ink)]">
        <header className="space-y-3">
          <div className="text-xs font-bold text-[var(--color-accent)]">التخطيط المالي السليم</div>
          <h1 className="font-title text-2xl sm:text-3xl font-bold leading-tight">
            برنامج إدارة الميزانية الشهرية وضبط سقف الصرف
          </h1>
          <p className="text-sm text-[var(--color-muted)] leading-relaxed">
            يساعدك <strong>برنامج إدارة الميزانية الشهرية</strong> على ربط سقف الإنفاق بيوم الراتب، ترحيل الفائض تلقائياً، ومتابعة مؤشر الصرف الآمن يومياً.
          </p>
        </header>

        <section className="space-y-4 text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed">
          <h2 className="text-base font-bold text-[var(--color-ink)]">كيف تنظم ميزانيتك الشهرية باحترافية؟</h2>
          <p>
            تحديد ميزانية ثابتة لكل فئة يمنع العشوائية المالية. يتيح لك التطبيق اختيار يوم بداية الشهر المالي (ليتطابق مع موعد نزول الراتب في مصر والعالم العربي)، مع تنبيهات مبكرة عند وصول الإنفاق إلى 80% من السقف المحدد.
          </p>
          <ul className="space-y-2 pt-2">
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-[var(--color-accent)] shrink-0 mt-0.5" />
              <span>ميزة ترحيل الميزانية الفائضة للشهر التالي (Rollover).</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-[var(--color-accent)] shrink-0 mt-0.5" />
              <span>حساب تلقائي للمتاح للصرف اليومي لتجنب عجز نهاية الشهر.</span>
            </li>
          </ul>
        </section>

        {renderInternalNav()}
      </article>
    );
  }

  if (section === 'arabic-expense-app') {
    return (
      <article className="w-full rounded-2xl bg-[var(--color-surface)] border border-[var(--color-line)] p-6 sm:p-8 space-y-6 text-[var(--color-ink)]">
        <header className="space-y-3">
          <div className="text-xs font-bold text-[var(--color-accent)]">دليل المحتوى المالي الشامل</div>
          <h1 className="font-title text-2xl sm:text-3xl font-bold leading-tight">
            تطبيق مصاريف عربي متكامل لإدارة الأموال والأعمال
          </h1>
          <p className="text-sm text-[var(--color-muted)] leading-relaxed">
            مرحباً بك في مركز المعرفة والدليل الشامل لأفضل الممارسات في تتبع المصاريف، تنظيم الميزانية، وإدارة الديون والجمعيات المالية باللغة العربية.
          </p>
        </header>

        <section className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
          <button
            type="button"
            onClick={() => onNavigate('monthly-budget-guide')}
            className="p-4 rounded-xl bg-[var(--color-bg)] border border-[var(--color-line)] text-start space-y-2 hover:border-[var(--color-accent)] transition-colors"
          >
            <h2 className="font-bold text-[var(--color-ink)] text-sm">كيفية تنظيم ميزانية شهرية</h2>
            <p className="text-xs text-[var(--color-muted)]">خطوات عملية لتوزيع دخلك بين الأساسيات والمدخرات.</p>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('best-expense-app-egypt')}
            className="p-4 rounded-xl bg-[var(--color-bg)] border border-[var(--color-line)] text-start space-y-2 hover:border-[var(--color-accent)] transition-colors"
          >
            <h2 className="font-bold text-[var(--color-ink)] text-sm">أفضل تطبيق للمصاريف في مصر</h2>
            <p className="text-xs text-[var(--color-muted)]">مميزات دعم الجنيه المصري والمحافظ والعملات المحلية.</p>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('debt-management')}
            className="p-4 rounded-xl bg-[var(--color-bg)] border border-[var(--color-line)] text-start space-y-2 hover:border-[var(--color-accent)] transition-colors"
          >
            <h2 className="font-bold text-[var(--color-ink)] text-sm">تطبيق إدارة الديون</h2>
            <p className="text-xs text-[var(--color-muted)]">تنظيم الأقساط والالتزامات المالية ومتابعة السداد.</p>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('receipts-vouchers')}
            className="p-4 rounded-xl bg-[var(--color-bg)] border border-[var(--color-line)] text-start space-y-2 hover:border-[var(--color-accent)] transition-colors"
          >
            <h2 className="font-bold text-[var(--color-ink)] text-sm">برنامج سندات قبض وصرف</h2>
            <p className="text-xs text-[var(--color-muted)]">المسح الضوئي للإيصالات وتوثيق المستندات المحاسبية.</p>
          </button>
        </section>

        {renderInternalNav()}
      </article>
    );
  }

  if (section === 'monthly-budget-guide') {
    return (
      <article className="w-full rounded-2xl bg-[var(--color-surface)] border border-[var(--color-line)] p-6 sm:p-8 space-y-6 text-[var(--color-ink)]">
        <header className="space-y-3">
          <div className="text-xs font-bold text-[var(--color-accent)]">مقالات دليل تطبيق مصاريف عربي</div>
          <h1 className="font-title text-2xl sm:text-3xl font-bold leading-tight">
            كيفية تنظيم ميزانية شهرية بنجاح
          </h1>
          <p className="text-sm text-[var(--color-muted)] leading-relaxed">
            دليل إرشادي شامل لمساعدتك على بناء ميزانية شهرية مرنة تتناسب مع دخلك وتضمن لك الادخار المستمر دون حرمان.
          </p>
        </header>

        <section className="space-y-4 text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed">
          <h2 className="text-base font-bold text-[var(--color-ink)]">خطوات تأسيس ميزانية ناجحة</h2>
          <p>
            تعتمد الميزانية الناجحة على قاعدة توزيع الدخل بذكاء. ابدأ بحساب صافي دخلك الشهري بعد الاستقطاعات الثابتة، ثم قسّم النفقات حسب الأولوية. يمكنك الاستعانة بـ <button type="button" onClick={() => onNavigate('monthly-budget')} className="text-[var(--color-accent)] underline font-semibold">برنامج إدارة الميزانية الشهرية</button> لأتمتة هذه العملية بالكامل.
          </p>
        </section>

        {renderInternalNav()}
      </article>
    );
  }

  if (section === 'best-expense-app-egypt') {
    return (
      <article className="w-full rounded-2xl bg-[var(--color-surface)] border border-[var(--color-line)] p-6 sm:p-8 space-y-6 text-[var(--color-ink)]">
        <header className="space-y-3">
          <div className="text-xs font-bold text-[var(--color-accent)]">مقالات دليل تطبيق مصاريف عربي</div>
          <h1 className="font-title text-2xl sm:text-3xl font-bold leading-tight">
            أفضل تطبيق للمصاريف في مصر والعالم العربي
          </h1>
          <p className="text-sm text-[var(--color-muted)] leading-relaxed">
            تعرف على المعايير الأساسية لاختيار تطبيق تتبع المصاريف المناسب للسوق المصري، ودعم العملات المحلية، وسهولة تسجيل المعاملات اليومية.
          </p>
        </header>

        <section className="space-y-4 text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed">
          <h2 className="text-base font-bold text-[var(--color-ink)]">لماذا يُعد رصيدي الخيار الأبرز؟</h2>
          <p>
            يوفر رصيدي تجربة مصممة خصيصاً للمستخدم العربي والمصري مع دعم الجنيه المصري، إدارة المحافظ البنكية والإلكترونية، والعمل دون انترنت. استكشف المزيد عبر <button type="button" onClick={() => onNavigate('expense-tracker')} className="text-[var(--color-accent)] underline font-semibold">تطبيق تتبع المصاريف</button>.
          </p>
        </section>

        {renderInternalNav()}
      </article>
    );
  }

  if (section === 'debt-management') {
    return (
      <article className="w-full rounded-2xl bg-[var(--color-surface)] border border-[var(--color-line)] p-6 sm:p-8 space-y-6 text-[var(--color-ink)]">
        <header className="space-y-3">
          <div className="text-xs font-bold text-[var(--color-accent)]">مقالات دليل تطبيق مصاريف عربي</div>
          <h1 className="font-title text-2xl sm:text-3xl font-bold leading-tight">
            تطبيق إدارة الديون والالتزامات والأقساط
          </h1>
          <p className="text-sm text-[var(--color-muted)] leading-relaxed">
            كيف تنظم ديونك وأقساطك الشهرية بوضوح تام، مع متابعة مواعيد الاستحقاق وسداد السلف دون ضغوط.
          </p>
        </header>

        <section className="space-y-4 text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed">
          <h2 className="text-base font-bold text-[var(--color-ink)]">متابعة دقيقة للأقساط</h2>
          <p>
            تتبع المبالغ المستحقة لك أو عليك يمنع تفويت أي قسط ويحافظ على سجلك المالي صافياً وخالياً من التعثرات. يتيح لك نظام رصيدي ربط السداد بالمحافظ مباشرة.
          </p>
        </section>

        {renderInternalNav()}
      </article>
    );
  }

  if (section === 'receipts-vouchers') {
    return (
      <article className="w-full rounded-2xl bg-[var(--color-surface)] border border-[var(--color-line)] p-6 sm:p-8 space-y-6 text-[var(--color-ink)]">
        <header className="space-y-3">
          <div className="text-xs font-bold text-[var(--color-accent)]">مقالات دليل تطبيق مصاريف عربي</div>
          <h1 className="font-title text-2xl sm:text-3xl font-bold leading-tight">
            برنامج سندات قبض وصرف ومسح الفواتير بالهاتف
          </h1>
          <p className="text-sm text-[var(--color-muted)] leading-relaxed">
            الاستغناء عن الأوراق والإيصالات الضائعة عبر تصوير الفواتير واستخراج بياناتها بالذكاء الاصطناعي وإرشيف المستندات.
          </p>
        </header>

        <section className="space-y-4 text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed">
          <h2 className="text-base font-bold text-[var(--color-ink)]">أرشفة رقمية سريعة</h2>
          <p>
            باستخدام كاميرا الهاتف، يمكنك توثيق الفواتير وسندات القبض والصرف لحظياً لتبقى مرجعك المحاسبي دائماً في متناول يدك.
          </p>
        </section>

        {renderInternalNav()}
      </article>
    );
  }

  return null;
};
