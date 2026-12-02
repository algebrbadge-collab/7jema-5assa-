import { tx } from '../../i18n'

/**
 * Tour content. Targets refer to `data-tour="…"` attributes on the UI.
 * Steps are built lazily (functions) so tx() always uses the current language.
 * A step whose target isn't visible is shown centred, or skipped if `optional`.
 */
export type TourRole = 'owner' | 'barber' | 'customer' | 'admin' | 'guest'

export interface TourStep {
  target?: string | string[]
  title: string
  body: string
  roles?: TourRole[]
  device?: 'mobile' | 'desktop'
  optional?: boolean
}

export interface TourDef {
  id: string
  title: () => string
  steps: () => TourStep[]
}

export const APP_TOUR_ID = 'app'

const IN_APP = ['/dashboard', '/appointments', '/share', '/quick-entry', '/transactions', '/settlements', '/barbers', '/expenses', '/reports', '/invitations', '/security', '/settings']
export const isInAppPath = (path: string) => IN_APP.some((p) => path === p || path.startsWith(`${p}/`))

const STAFF: TourRole[] = ['owner', 'barber', 'admin']
const OWNER: TourRole[] = ['owner', 'admin']

// ── App-wide tour ────────────────────────────────────────────────────────────
export const getAppTour = (): TourDef => ({
  id: APP_TOUR_ID,
  title: () => tx('جولة في التطبيق'),
  steps: () => [
    {
      title: tx('مرحباً بك في Barber Craft'),
      body: tx('جولة قصيرة تعرّفك على أهم أجزاء الشاشة، زراً بزر. يمكنك تخطيها الآن وإعادتها في أي وقت من زر المساعدة.'),
    },
    {
      target: 'sidebar-nav',
      device: 'desktop',
      title: tx('القائمة الرئيسية'),
      body: tx('من هنا تنتقل بين أقسام التطبيق، والقسم المفتوح حالياً يظهر مميزاً. الحرف الصغير بجانب كل قسم اختصار من لوحة المفاتيح.'),
    },
    {
      target: 'mobile-nav',
      device: 'mobile',
      title: tx('شريط التنقل السفلي'),
      body: tx('أهم الأقسام في متناول إصبعك. الزر الأوسط الكبير هو أسرع طريق للعملية الأكثر استعمالاً.'),
    },
    {
      target: 'menu-button',
      device: 'mobile',
      title: tx('القائمة الكاملة'),
      body: tx('افتحها لرؤية كل الأقسام، وصفحة الحجز، وزر تسجيل الخروج.'),
    },
    {
      target: 'live-status',
      roles: STAFF,
      title: tx('الاتصال المباشر'),
      body: tx('عندما يظهر «مباشر» باللون الأخضر، كل حجز أو عملية جديدة تظهر عندك فوراً دون تحديث الصفحة. إذا انقطع الاتصال يعود وحده، ويمكنك الضغط عليه لإعادة المحاولة.'),
    },
    {
      target: 'live-status',
      roles: ['customer'],
      title: tx('الاتصال المباشر'),
      body: tx('حالة مواعيدك تتحدث هنا فوراً، مثلاً عندما يؤكد الصالون موعدك.'),
    },
    {
      target: 'sound-toggle',
      title: tx('التنبيهات الصوتية'),
      body: tx('شغّل أو أوقف الصوت الذي يرافق الحجوزات والعمليات الجديدة.'),
    },
    {
      target: 'share-link',
      roles: OWNER,
      optional: true,
      title: tx('رابط الحجز'),
      body: tx('اختصار لصفحة المشاركة: رابط الحجز الخاص بصالونك، ورمز QR، ورسائل واتساب جاهزة.'),
    },
    {
      target: 'refresh',
      optional: true,
      title: tx('تحديث البيانات'),
      body: tx('يعيد تحميل كل الأرقام. نادراً ما تحتاجه لأن البيانات تتحدث تلقائياً.'),
    },
    {
      target: 'language',
      title: tx('اللغة'),
      body: tx('اختر لغة الواجهة: العربية، التونسية، الإنجليزية أو الفرنسية. تتغير كل الشاشة فوراً.'),
    },
    {
      target: 'help-button',
      title: tx('زر المساعدة'),
      body: tx('اضغط هنا في أي وقت لإعادة شرح الصفحة التي أنت فيها أو لإعادة هذه الجولة كاملة.'),
    },
    {
      target: 'account',
      device: 'desktop',
      title: tx('حسابك'),
      body: tx('اسمك ودورك في الصالون، وزر تسجيل الخروج.'),
    },
    {
      title: tx('جاهز!'),
      body: tx('الآن سنشرح لك الصفحة التي أنت فيها. وفي كل صفحة جديدة تفتحها لأول مرة، يظهر شرحها تلقائياً.'),
    },
  ],
})

// ── Per-page tours ───────────────────────────────────────────────────────────
const header = (title: string, body: string): TourStep => ({ target: 'page-header', title, body })

const PAGE_TOURS: { path: string; roles: TourRole[]; def: TourDef }[] = [
  {
    path: '/dashboard',
    roles: OWNER,
    def: {
      id: 'dashboard-owner',
      title: () => tx('لوحة التحكم'),
      steps: () => [
        { target: 'page-header', title: tx('لوحة التحكم'), body: tx('ملخص كامل لنشاط الصالون: المداخيل، الأرباح، المصاريف ومستحقات الحلاقين.') },
        { target: 'period-tabs', title: tx('اختيار الفترة'), body: tx('اختر اليوم أو الأسبوع أو الشهر أو السنة، وكل الأرقام في الصفحة تتغير حسب الفترة.') },
        { target: 'booking-widget', optional: true, title: tx('رابط الحجز'), body: tx('انسخ رابط الحجز أو أرسله عبر واتساب مباشرة من هنا، ليحجز زبائنك أونلاين.') },
        { target: 'kpi-main', title: tx('الأرقام الأساسية'), body: tx('إجمالي المداخيل، عمولات الحلاقين، نصيب الحانوت، وصافي الربح بعد المصاريف.') },
        { target: 'kpi-cash', title: tx('السيولة والمستحقات'), body: tx('المال المقبوض فعلاً، والمدفوع للحلاقين، والمصاريف، وما بقي في الصندوق.') },
        { target: 'charts', title: tx('الرسوم البيانية'), body: tx('تطور المداخيل خلال الفترة، وتوزيع المصاريف حسب الفئة.') },
        { target: 'barber-performance', title: tx('أداء الحلاقين'), body: tx('عدد خدمات كل حلاق، ومداخيله، وعمولته، وما تبقى له من مستحقات.') },
      ],
    },
  },
  {
    path: '/dashboard',
    roles: ['barber'],
    def: {
      id: 'dashboard-barber',
      title: () => tx('لوحتك'),
      steps: () => [
        { target: 'barber-hero', title: tx('لوحتك الشخصية'), body: tx('هنا ترى خدماتك وعمولاتك ومواعيدك فقط.') },
        { target: 'period-tabs', title: tx('اختيار الفترة'), body: tx('اختر اليوم أو الأسبوع أو الشهر أو السنة، وكل الأرقام في الصفحة تتغير حسب الفترة.') },
        { target: 'barber-rate', optional: true, title: tx('نسبة عمولتك'), body: tx('النسبة المتفق عليها مع الصالون. تُحسب عمولتك تلقائياً مع كل خدمة.') },
        { target: 'barber-kpis', title: tx('أرقامك'), body: tx('عدد خدماتك، قيمتها، عمولتك، وما بقي لك عند الصالون.') },
        { target: 'barber-shortcuts', title: tx('اختصارات سريعة'), body: tx('سجّل خدمة، افتح جدول مواعيدك، أو راجع مستحقاتك بنقرة واحدة.') },
        { target: 'barber-today', title: tx('مواعيد اليوم'), body: tx('الزبائن الذين حجزوا معك اليوم يظهرون هنا تلقائياً.') },
        { target: 'barber-recent', title: tx('آخر خدماتك'), body: tx('آخر الخدمات المسجلة باسمك مع العمولة المحسوبة لكل واحدة.') },
      ],
    },
  },
  {
    path: '/dashboard',
    roles: ['customer'],
    def: {
      id: 'dashboard-customer',
      title: () => tx('حسابك'),
      steps: () => [
        { target: 'customer-hero', title: tx('مرحباً بك'), body: tx('من هنا تتابع مواعيدك وتحجز موعدك القادم بسرعة.') },
        { target: 'customer-book', optional: true, title: tx('حجز موعد جديد'), body: tx('اختر الخدمة والحلاق والوقت المناسب في أقل من دقيقة.') },
        { target: 'customer-edit', optional: true, title: tx('بياناتك'), body: tx('عدّل اسمك ورقم هاتفك أو كلمة المرور.') },
        { target: 'customer-upcoming', title: tx('مواعيدك القادمة'), body: tx('حالة كل موعد تتحدث هنا فوراً، ويمكنك إلغاء موعد إذا لم تعد تستطيع الحضور.') },
        { target: 'customer-history', title: tx('زياراتك السابقة'), body: tx('سجل الخدمات التي تلقيتها في الصالون.') },
        { target: 'customer-services', title: tx('خدمات الصالون'), body: tx('الأسعار والمدة التقريبية لكل خدمة، مع زر للحجز المباشر.') },
      ],
    },
  },
  {
    path: '/appointments',
    roles: ['owner', 'admin', 'barber', 'customer'],
    def: {
      id: 'appointments',
      title: () => tx('الحجوزات'),
      steps: () => [
        header(tx('الحجوزات'), tx('كل المواعيد في مكان واحد، بما فيها الحجوزات الأونلاين التي تصل فوراً.')),
        { target: 'appt-add', optional: true, title: tx('إضافة موعد'), body: tx('سجّل موعداً بنفسك لزبون اتصل هاتفياً أو جاء إلى الصالون.') },
        { target: 'appt-filters', optional: true, title: tx('التصفية'), body: tx('اعرض المواعيد حسب التاريخ أو الحالة أو الحلاق.') },
        { target: 'appt-list', title: tx('قائمة المواعيد'), body: tx('غيّر حالة الموعد من هنا: تأكيد، إتمام بعد الخدمة، أو إلغاء.') },
      ],
    },
  },
  {
    path: '/quick-entry',
    roles: STAFF,
    def: {
      id: 'quick-entry',
      title: () => tx('الإدخال السريع'),
      steps: () => [
        header(tx('الإدخال السريع'), tx('أسرع طريقة لتسجيل خدمة في وقت الذروة: ثلاث نقرات وتنتهي.')),
        { target: 'qe-barber', title: tx('1. اختر الحلاق'), body: tx('الحلاق الذي أنجز الخدمة. تظهر نسبة عمولته تحت اسمه.') },
        { target: 'qe-service', title: tx('2. اختر الخدمة'), body: tx('اضغط على الخدمة، فيظهر سعرها تلقائياً.') },
        { target: 'qe-price', title: tx('السعر'), body: tx('عدّل السعر إذا لزم الأمر، بالأزرار السريعة أو بالكتابة.') },
        { target: 'qe-summary', title: tx('3. راجع وسجّل'), body: tx('ترى عمولة الحلاق ونصيب الحانوت قبل الحفظ. اختر طريقة الدفع ثم اضغط زر التسجيل.') },
        { target: 'qe-recent', title: tx('آخر العمليات'), body: tx('العمليات المسجلة اليوم تظهر هنا فوراً.') },
      ],
    },
  },
  {
    path: '/transactions',
    roles: STAFF,
    def: {
      id: 'transactions',
      title: () => tx('المعاملات'),
      steps: () => [
        header(tx('المعاملات'), tx('سجل كل الخدمات المسجلة مع السعر والعمولة ونصيب الحانوت.')),
        { target: 'tx-add', optional: true, title: tx('تسجيل خدمة'), body: tx('سجّل خدمة بتفاصيل أكثر من الإدخال السريع: الحالة، ملاحظات، وسعر مخصص.') },
        { target: 'tx-filters', title: tx('البحث والتصفية'), body: tx('ابحث باسم الحلاق أو الخدمة، أو اعرض معاملات حلاق واحد.') },
        { target: 'tx-table', title: tx('جدول المعاملات'), body: tx('كل سطر عملية واحدة. المعاملات لا تُحذف أبداً: عند الخطأ تُلغى مع كتابة السبب، وتبقى ظاهرة للمراجعة.') },
      ],
    },
  },
  {
    path: '/barbers',
    roles: OWNER,
    def: {
      id: 'barbers',
      title: () => tx('الحلاقين'),
      steps: () => [
        header(tx('الحلاقين'), tx('فريقك ونسبة عمولة كل حلاق.')),
        { target: 'barber-add', optional: true, title: tx('إضافة حلاق'), body: tx('أضف حلاقاً بنفسك، أو أرسل له دعوة من صفحة الدعوات ليفتح حسابه بنفسه.') },
        { target: 'barber-rule', optional: true, title: tx('قاعدة مهمة'), body: tx('تغيير النسبة يُطبّق على الخدمات القادمة فقط. الخدمات القديمة تبقى بالنسبة التي سُجلت بها.') },
        { target: 'barber-grid', title: tx('بطاقات الحلاقين'), body: tx('في كل بطاقة: المداخيل والعمولة والمتبقي له، مع أزرار التعديل وسجل تغييرات النسبة.') },
      ],
    },
  },
  {
    path: '/invitations',
    roles: OWNER,
    def: {
      id: 'invitations',
      title: () => tx('دعوات الحلاقين'),
      steps: () => [
        header(tx('دعوات الحلاقين'), tx('أضف حلاقاً جديداً بدعوة: يفتح الرابط وينشئ حسابه بنفسه.')),
        { target: 'invite-create', optional: true, title: tx('إنشاء دعوة'), body: tx('اكتب اسم الحلاق ونسبة عمولته، ويظهر لك رابط ورمز QR فوراً.') },
        { target: 'invite-table', title: tx('قائمة الدعوات'), body: tx('حالة كل دعوة: في الانتظار، مقبولة أو منتهية.') },
        { target: 'invite-qr', optional: true, title: tx('رمز QR'), body: tx('اعرض الرمز للحلاق ليمسحه بكاميرا هاتفه، أو انسخ الرابط وأرسله عبر واتساب.') },
      ],
    },
  },
  {
    path: '/expenses',
    roles: OWNER,
    def: {
      id: 'expenses',
      title: () => tx('المصاريف'),
      steps: () => [
        header(tx('المصاريف'), tx('كراء، ضو، ماء، سلع… كل ما يخرج من الصالون.')),
        { target: 'exp-add', optional: true, title: tx('تسجيل مصروف'), body: tx('سجّل مصروفاً مدفوعاً الآن أو فاتورة ستدفعها لاحقاً.') },
        { target: 'exp-recurring', optional: true, title: tx('المصاريف الدورية'), body: tx('بنقرة واحدة يتم إنشاء مصاريف الشهر الثابتة مثل الكراء والإنترنت، دون تكرار.') },
        { target: 'exp-kpis', title: tx('ملخص المصاريف'), body: tx('المجموع، وما دُفع فعلاً، وما بقي غير مدفوع.') },
        { target: 'exp-filters', title: tx('التصفية'), body: tx('اعرض حسب الفئة أو حالة الدفع.') },
        { target: 'exp-table', title: tx('جدول المصاريف'), body: tx('سدّد فاتورة معلقة أو ألغِ مصروفاً مع ذكر السبب.') },
      ],
    },
  },
  {
    path: '/settlements',
    roles: STAFF,
    def: {
      id: 'settlements',
      title: () => tx('التسويات'),
      steps: () => [
        { target: 'page-header', roles: OWNER, title: tx('التسويات'), body: tx('كم تدين لكل حلاق، وكم دفعت له.') },
        { target: 'page-header', roles: ['barber'], title: tx('مستحقاتك'), body: tx('كم ربحت من عمولات، وكم قبضت، وكم بقي لك.') },
        { target: 'settle-grid', title: tx('بطاقة كل حلاق'), body: tx('الشريط يبيّن نسبة ما دُفع، والرقم الأحمر هو المبلغ الذي ما زال مستحقاً.') },
        { target: 'settle-pay', roles: OWNER, optional: true, title: tx('تسجيل دفعة'), body: tx('ادفع كل المبلغ أو جزءاً منه. لا يمكن دفع أكثر من المستحق.') },
        { target: 'settle-print', optional: true, title: tx('طباعة الوصل'), body: tx('وصل رسمي مع خانات التوقيع للحلاق وصاحب الصالون.') },
      ],
    },
  },
  {
    path: '/reports',
    roles: OWNER,
    def: {
      id: 'reports',
      title: () => tx('التقارير'),
      steps: () => [
        header(tx('التقارير المالية'), tx('تقريران منفصلان: الأرباح والخسائر، وحركة النقود الفعلية.')),
        { target: 'report-switch', title: tx('نوع التقرير'), body: tx('الأرباح والخسائر تحسب ربحك الحقيقي. حركة النقود تتبع المال الذي دخل وخرج فعلاً من الصندوق والبنك.') },
        { target: 'report-dates', title: tx('الفترة'), body: tx('اختر تاريخ البداية والنهاية.') },
        { target: 'report-export', optional: true, title: tx('تصدير'), body: tx('حمّل التقرير ملف Excel لمحاسبك.') },
        { target: 'report-print', optional: true, title: tx('طباعة'), body: tx('اطبع التقرير أو احفظه PDF.') },
      ],
    },
  },
  {
    path: '/share',
    roles: OWNER,
    def: {
      id: 'share',
      title: () => tx('مشاركة رابط الحجز'),
      steps: () => [
        { target: 'share-header', title: tx('رابط الحجز'), body: tx('زبائنك يحجزون أونلاين من هذا الرابط، والحجز يصلك فوراً مع تنبيه.') },
        { target: 'share-main', title: tx('الرابط العام'), body: tx('انسخه أو شاركه عبر واتساب. الزبون يختار الحلاق والخدمة والوقت.') },
        { target: 'share-barbers', title: tx('رابط لكل حلاق'), body: tx('رابط يختار حلاقاً محدداً مسبقاً، مفيد ليشاركه كل حلاق مع زبائنه.') },
        { target: 'share-qr', title: tx('رمز QR'), body: tx('حمّله أو اطبع ملصق الطاولة وضعه عند المرآة.') },
        { target: 'share-templates', title: tx('رسائل جاهزة'), body: tx('نصوص جاهزة لواتساب وإنستغرام وفيسبوك، انسخها أو أرسلها مباشرة.') },
      ],
    },
  },
  {
    path: '/settings',
    roles: OWNER,
    def: {
      id: 'settings',
      title: () => tx('الإعدادات'),
      steps: () => [
        header(tx('الإعدادات'), tx('خدماتك وأسعارك ومعلومات الصالون.')),
        { target: 'settings-services', title: tx('قائمة الخدمات'), body: tx('الخدمات والأسعار التي تظهر في الإدخال السريع وفي صفحة الحجز.') },
        { target: 'settings-add-service', optional: true, title: tx('إضافة خدمة'), body: tx('اسم الخدمة بالعربية والإنجليزية، السعر والمدة.') },
        { target: 'settings-shop', title: tx('معلومات الصالون'), body: tx('الاسم والعنوان والهاتف وأوقات العمل كما يراها الزبائن.') },
      ],
    },
  },
  {
    path: '/security',
    roles: OWNER,
    def: {
      id: 'security',
      title: () => tx('مركز الأمان'),
      steps: () => [
        header(tx('مركز الأمان'), tx('احمِ حسابك وأموال الصالون.')),
        { target: 'sec-pin', title: tx('رمز PIN'), body: tx('رمز سري يُطلب قبل العمليات الحساسة، حتى لو ترك أحدهم الجهاز مفتوحاً.') },
        { target: 'sec-pin-toggles', optional: true, title: tx('متى يُطلب الرمز'), body: tx('اختر العمليات المحمية: التقارير، تغيير العمولات، إلغاء المعاملات.') },
        { target: 'sec-password', title: tx('كلمة المرور'), body: tx('غيّر كلمة المرور باستمرار واستعمل كلمة قوية.') },
        { target: 'sec-sessions', title: tx('الأجهزة المتصلة'), body: tx('الأجهزة الداخلة إلى حسابك. إذا رأيت جهازاً لا تعرفه، أخرج كل الأجهزة الأخرى.') },
        { target: 'sec-log', title: tx('سجل الأمان'), body: tx('كل دخول وكل تغيير أمني مسجل هنا.') },
      ],
    },
  },
]

const BOOKING_TOUR: TourDef = {
  id: 'booking',
  title: () => tx('الحجز أونلاين'),
  steps: () => [
    { target: 'book-progress', optional: true, title: tx('احجز في 3 خطوات'), body: tx('الخدمة والحلاق، ثم التاريخ والوقت، ثم اسمك ورقم هاتفك.') },
    { target: 'book-service', title: tx('اختر الخدمة'), body: tx('السعر والمدة ظاهران تحت كل خدمة.') },
    { target: 'book-barber', title: tx('اختر الحلاق'), body: tx('اختر حلاقك المفضل، أو «أي حلاق متاح» لأقرب وقت فارغ.') },
    { target: 'book-continue', title: tx('المتابعة'), body: tx('في الخطوة التالية ترى الأوقات المتاحة فقط، وتختفي فوراً عندما يحجزها شخص آخر.') },
  ],
}

export function getPageTour(path: string, role: TourRole): TourDef | null {
  if (path === '/book' || path.startsWith('/book/')) return BOOKING_TOUR
  const entry = PAGE_TOURS.find((t) => (path === t.path || path.startsWith(`${t.path}/`)) && t.roles.includes(role))
  return entry ? entry.def : null
}
