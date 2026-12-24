import React from 'react';
import { BookOpen, ArrowLeft, ArrowRight, CheckCircle2, Sparkles, Home, Layers, FileText } from 'lucide-react';
import type { PublicRouteSection } from '../../services/publicRoutes';
import { DownloadsCard } from '../downloads/DownloadsCard';

interface PublicSEOContentProps {
  section: PublicRouteSection;
  onNavigate: (section: PublicRouteSection) => void;
  isRTL: boolean;
}

const LONG_GUIDES: Record<string,{title:string;paras:string[]}> = {
  "money-circles-guide": {
    "title": "دليل الجمعيات المالية: إزاي تدخل جمعية من غير ما تخنق ميزانيتك",
    "paras": [
      "الجمعية عند أغلب الأسر المصرية مش رفاهية، دي طريقة ادخار إجبارية: مبلغ ثابت كل شهر، ودور قبض معروف، والتزام اجتماعي بيخليك تكمل حتى لو الشهر ضيق. المشكلة مش في الجمعية نفسها، المشكلة لما تدخلها من غير حساب: قسط أكبر من طاقتك، أو دور قبض متأخر وانت محتاج المبلغ بدري، أو جمعيتين في نفس الوقت ياكلوا نص الراتب.",
      "قبل ما توافق على أي جمعية، احسب قسطها كنسبة من صافي دخلك. قاعدة عملية: مجموع أقساط الجمعيات والأقساط الثابتة ما يعديش ربع دخلك الشهري لو عندك إيجار والتزامات عائلية، وممكن يوصل لتلت الدخل لو سكنك مستقر ومصاريفك الأساسية قليلة. لو القسط هيخليك تستلف آخر الشهر، فالجمعية بقت عبء مش ادخار، لأنك هتدفع فوايد أو هتتأخر عن ناس واثقة فيك.",
      "اختيار الدور أهم من مبلغ القسط نفسه. الدور الأول أو التاني مناسب لو عندك هدف قريب: مصاريف مدارس، جهاز، أو سداد دين غالي. لكن افتكر إن القبض بدري معناه إنك بعدها ملتزم تدفع لباقي الشهور من غير ما تستنى حاجة، فهو عمليًا قرض بدون فوايد من المجموعة. الدور الأخير عكسه تمامًا: ادخار صافي، بتقبض مبلغ كبير مرة واحدة في الآخر، وينفع لهدف بعيد زي مقدم شقة أو مشروع. الدور اللي في النص حل وسط لو مش متأكد.",
      "اكتب كل حاجة من أول يوم: أسماء الأعضاء، ترتيب الأدوار، يوم الدفع، وطريقة الدفع. الاتفاق الشفهي هو أول طريق الخلاف، خصوصًا لما حد يتأخر أو يطلب يبدل دوره. في رصيدي تقدر تسجل الجمعية بعدد الأعضاء والقسط ودورك المتوقع، وكل دفعة شهرية تتخصم من محفظتك وتظهر في ميزانيتك، فتشوف تأثيرها الحقيقي على الشهر بدل ما تتفاجئ بيه.",
      "عامل قسط الجمعية كأنه فاتورة ثابتة مش مصروف اختياري. أول ما الراتب ينزل، احجز القسط في محفظة منفصلة أو علّمه كمبلغ مستثنى من رصيد الصرف، لأن أخطر غلطة إنك تصرف من فلوس الجمعية على أساس إنك هتعوضها آخر الشهر. ولو شهر ضاق بيك فعلًا، كلم منظم الجمعية بدري واتفق على تأجيل أو تبديل دور، التأخير المفاجئ بيهز ثقة المجموعة كلها وبيقفل عليك باب جمعيات جاية.",
      "لما ييجي دورك وتقبض، حدد مصير المبلغ قبل ما يوصلك. المبلغ الكبير مرة واحدة بيغري بالصرف، وناس كتير بتقبض الجمعية وتصرفها في أسبوعين على حاجات كانت هتستنى. اكتب الهدف الأصلي اللي دخلت الجمعية عشانه، وحول المبلغ فورًا لمحفظة الهدف أو ادفع بيه الالتزام المخطط، وسيب جزء صغير بس للاحتفال لو حابب.",
      "أخيرًا، ما تدخلش جمعية مع ناس ما تعرفهمش كويس أو منظم سمعته مش واضحة، مهما كان الدور مغري. الجمعية قائمة على الثقة، ولو عضو وقف دفع في النص، الخسارة بتتوزع على الكل أو بتضيع. اسأل عن جمعيات سابقة للمنظم، وابدأ بمبلغ صغير مع مجموعة جديدة لحد ما تتأكد من الالتزام."
    ]
  },
  "emergency-fund-guide": {
    "title": "صندوق الطوارئ: كام تحتاج وإزاي تبنيه من غير ما تحس",
    "paras": [
      "صندوق الطوارئ هو الفرق بين أزمة تعدي وأزمة تدخلك في دوامة ديون. عطل عربية، عملية مفاجئة، شهر من غير شغل — الحاجات دي مش احتمالات بعيدة، دي أحداث بتحصل لكل الناس، والسؤال الوحيد هو هتدفعها من مدخراتك ولا من استلاف غالي.",
      "الهدف الشائع هو تغطية ٣ ل ٦ شهور من مصاريفك الأساسية، مش من دخلك الكامل. احسب مصاريفك اللي ما تقدرش تستغنى عنها: سكن، أكل أساسي، مواصلات، فواتير، أقساط ثابتة. لو الرقم ده ٨٠٠٠ جنيه مثلًا، فهدفك الأول ٢٤٠٠٠ جنيه. الرقم يبان كبير، بس بناءه بيبدأ بمبلغ صغير ثابت: حتى ٥٪ من دخلك شهريًا بيوصلك لهدف أولي محترم في سنة أو اتنين.",
      "رتب أولوياتك صح: لو عندك ديون بفوايد عالية، سددها بالتوازي مع بناء مبلغ طوارئ صغير الأول (شهر واحد مثلًا)، لأن مفيش معنى تدخر بعائد بسيط وانت بتدفع فوايد أكبر. وبعد ما الديون الغالية تخلص، كبر الصندوق لهدفه الكامل.",
      "افصل الصندوق عن فلوس الصرف فصلًا كاملًا. محفظة أو حساب منفصل، وعلّمه في رصيدي كأصل أو استثنيه من رصيدك المتاح، عشان ما يظهرش قدامك كأنه فلوس فاضية للصرف. القاعدة الذهبية: الصندوق للطوارئ الحقيقية بس، مش لعروض التسوق ولا لرحلة مفاجئة. عرّف لنفسك من دلوقتي إيه اللي يستاهل السحب منه: فقدان دخل، علاج ضروري، إصلاح أساسي في البيت أو العربية. أي حاجة تانية ليها هدف ادخار منفصل.",
      "خلي الصندوق سائل وقريب: حساب توفير أو محفظة تقدر توصلها في يوم أو اتنين، مش شهادة مقفولة سنين ولا دهب هتخسر في بيعه بسرعة. الهدف مش الربح، الهدف إن الفلوس تكون موجودة وقت الحاجة من غير خسارة.",
      "ولو اضطريت تسحب منه، عامل إعادة بنائه كأولوية أول ما الأزمة تعدي، بنفس القسط الشهري اللي كنت ماشي بيه. الصندوق مش مشروع بيخلص، دي عادة مالية دائمة بتحمي كل خططك التانية."
    ]
  },
  "salary-budget-guide": {
    "title": "ميزانية يوم الراتب: وزع دخلك في أول ساعة",
    "paras": [
      "أغلب الميزانيات بتفشل لأنها بتتعمل في نص الشهر بعد ما الفلوس اتصرفت. الميزانية الصح بتتعمل يوم الراتب، في أول ساعة، قبل أي صرف: كل جنيه ياخد وظيفة وهو لسه في إيدك.",
      "ابدأ بالثوابت اللي ما فيهاش تفاوض: إيجار، أقساط، قسط جمعية، فواتير أساسية، مواصلات الشغل. احجزها فورًا في محافظ منفصلة أو علّمها كمبالغ محجوزة، لأن أكبر وهم مالي هو إن رصيدك بعد الراتب كله متاح للصرف، وهو في الحقيقة أغلبه ملتزم بيه أصلًا.",
      "بعد الثوابت، حوّل الادخار قبل ما تصرف مليم. ترتيب «اصرف اللي يفضل بعد الادخار» بينجح، وترتيب «ادخر اللي يفضل بعد الصرف» بيفشل دايمًا لأن اللي بيفضل بيكون صفر. حتى لو المبلغ صغير، الثبات أهم من الحجم في أول شهور.",
      "اللي فاضل بعد الثوابت والادخار هو ميزانية الصرف الحقيقية للشهر: أكل، خروج، تسوق، وكل المرن. اقسمه على عدد أسابيع الشهر، وراجع نفسك أسبوعيًا بدل ما تكتشف في آخر أسبوع إن الفلوس خلصت. في رصيدي اضبط بداية شهرك المالي على يوم راتبك، فتتحسب الميزانية ومؤشر الصرف الآمن اليومي على دورتك الحقيقية مش على أول الشهر التقويمي.",
      "خصص بند صغير للمفاجآت والمصاريف غير المتوقعة جوه الميزانية نفسها، لأن الشهر اللي مفيهوش مفاجآت هو الاستثناء مش القاعدة. بند احتياطي ٥٪ بيمنع أي طارئ صغير إنه يبوظ الخطة كلها ويخليك تستسلم.",
      "وفي آخر الشهر، قبل الراتب الجديد، اعمل مراجعة خمس دقايق: إيه أكبر ٣ بنود صرف؟ إيه اللي اتصرف ومش فاكر سببه؟ وإيه تعديل واحد بس للشهر الجاي؟ تعديل واحد صغير كل شهر بيبني نظام مالي قوي في سنة، من غير حرمان ولا تعقيد."
    ]
  }
};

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
      <button type="button" onClick={() => onNavigate('money-circles-guide')} className="px-3 py-1.5 rounded-lg bg-[var(--color-surface-subtle)] text-[var(--color-ink)]">دليل الجمعيات المالية</button>
      <button type="button" onClick={() => onNavigate('emergency-fund-guide')} className="px-3 py-1.5 rounded-lg bg-[var(--color-surface-subtle)] text-[var(--color-ink)]">دليل صندوق الطوارئ</button>
      <button type="button" onClick={() => onNavigate('salary-budget-guide')} className="px-3 py-1.5 rounded-lg bg-[var(--color-surface-subtle)] text-[var(--color-ink)]">ميزانية يوم الراتب</button>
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

  if (LONG_GUIDES[section]) {
    const g = LONG_GUIDES[section];
    return (
      <article className="w-full rounded-2xl bg-[var(--color-surface)] border border-[var(--color-line)] p-6 sm:p-8 space-y-6 text-[var(--color-ink)]">
        <header className="space-y-3">
          <div className="text-xs font-bold text-[var(--color-accent)]">دليل مالي عملي من رصيدي</div>
          <h1 className="font-title text-2xl sm:text-3xl font-bold leading-tight">{g.title}</h1>
        </header>
        <section className="space-y-4 text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed">
          {g.paras.map((para, i) => <p key={i}>{para}</p>)}
        </section>
        {renderInternalNav()}
      </article>
    );
  }
  if (section === 'downloads') {
    return <DownloadsCard onBackHome={() => onNavigate('overview')} isRTL={isRTL} />;
  }

  return null;
};
