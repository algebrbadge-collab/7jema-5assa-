import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Plus, Minus } from 'lucide-react'
import { useLocale } from '../contexts/LocaleContext'
import { BrandMark } from '../components/ui/BrandMark'
import { cn } from '../lib/utils'

import { tx } from '../i18n'
const features = () => ([
  { title: tx("عمولة لكل حلاق"), desc: tx("نسبة مستقلة لكل حلاق. تغييرها يسري على المعاملات القادمة فقط، والسجل القديم يبقى كما سُجّل.") },
  { title: tx("ربح حقيقي، لا تقديري"), desc: tx("قائمة دخل تخصم العمولات والمصاريف المستحقة، منفصلة تماماً عن حركة الصندوق الفعلية.") },
  { title: tx("حجز من رابط واحد"), desc: tx("رابط خاص بصالونك يختار منه الزبون الخدمة والحلاق والوقت، والمواعيد المحجوزة تختفي لحظياً.") },
  { title: tx("إدخال في ثانيتين"), desc: tx("شاشة سريعة لأوقات الذروة: حلاق، خدمة، تم. المبلغ والعمولة تُحسب وحدها.") },
  { title: tx("تسويات بوصل مطبوع"), desc: tx("صرف مستحقات الحلاق كلياً أو جزئياً، مع وصل جاهز للطباعة وخانات توقيع.") },
  { title: tx("رمز PIN للعمليات الحساسة"), desc: tx("التقارير والإلغاءات محمية، وكل جلسة دخول مسجلة ويمكن إنهاؤها عن بعد.") },
])

const ledger = () => ([
  { time: '09:30', service: tx("قصة + لحية"), barber: tx("يوسف"), amount: '12.000', cut: '6.000' },
  { time: '10:15', service: tx("قصة شعر"), barber: tx("أيمن"), amount: '8.000', cut: '3.600' },
  { time: '11:00', service: tx("تشكيل لحية"), barber: tx("يوسف"), amount: '5.000', cut: '2.500' },
  { time: '11:40', service: tx("قصة أطفال"), barber: tx("حمزة"), amount: '6.000', cut: '3.300' },
  { time: '12:20', service: tx("باقة العناية"), barber: tx("أيمن"), amount: '18.000', cut: '8.100' },
])

const faqs = () => ([
  { q: tx("هل يمكنني التسجيل الآن؟"), a: tx("نعم، أنشئ حساب صالون وابدأ مباشرة. لا توجد اشتراكات أو مدفوعات مفعّلة داخل التطبيق حالياً.") },
  { q: tx("ماذا يحدث إذا غيّرت عمولة حلاق؟"), a: tx("لا شيء في الماضي يتغير. كل معاملة تحفظ سعر الخدمة ونسبة العمولة كما كانت لحظة تسجيلها.") },
  { q: tx("هل يمكنني إضافة أكثر من حلاق؟"), a: tx("نعم، دون حد. ترسل لكل حلاق دعوة، ويرى هو خدماته ومستحقاته فقط.") },
  { q: tx("كيف يعمل الحجز الأونلاين؟"), a: tx("تشارك رابط صالونك أو رمز QR. يختار الزبون الخدمة والحلاق والوقت، ويظهر الحجز عندك فوراً مع تنبيه.") },
  { q: tx("هل يعمل على الهاتف؟"), a: tx("نعم، الواجهة مصممة للهاتف أولاً ويمكن تثبيتها على الشاشة الرئيسية كتطبيق.") },
])

export function Landing() {
  const [openFaq, setOpenFaq] = useState<number | null>(0)
  const [scrolled, setScrolled] = useState(false)
  const { direction, locale, options, setLocale } = useLocale()

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 12)
    handleScroll()
    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => window.removeEventListener('scroll', handleScroll)
  }, [])

  return (
    <div className="min-h-screen bg-ink-950 text-slate-200" dir={direction}>
      {/* ── Navbar ─────────────────────────────────────────────────────────── */}
      <nav
        className={cn(
          'fixed top-0 inset-x-0 z-50 transition-colors duration-200',
          scrolled ? 'bg-ink-950/95 border-b border-ink-600' : 'border-b border-transparent'
        )}
      >
        <div className="pole-stripe h-[3px]" aria-hidden="true" />
        <div className="max-w-6xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-3">
            <BrandMark />
            <span className="font-display text-lg text-white whitespace-nowrap hidden min-[420px]:inline">Barber Craft</span>
          </Link>
          <div className="flex items-center gap-1 sm:gap-2">
            <label className="sr-only" htmlFor="public-locale">Language</label>
            <select
              id="public-locale"
              value={locale}
              onChange={(event) => setLocale(event.target.value as typeof locale)}
              className="max-w-[5.5rem] bg-transparent border border-ink-600 text-slate-400 text-xs rounded-md px-2 py-1.5 focus:outline-none focus:border-amber-500"
            >
              {options.map((option) => <option key={option.value} value={option.value} className="bg-ink-900">{option.label}</option>)}
            </select>
            <Link to="/login" className="hidden sm:inline-flex text-sm text-slate-300 hover:text-white px-3 py-2">
              {tx("تسجيل الدخول")}
            </Link>
            <Link to="/register" className="btn-primary py-2 whitespace-nowrap">
              {tx("أنشئ حساباً")}
            </Link>
          </div>
        </div>
      </nav>

      {/* ── Hero ───────────────────────────────────────────────────────────── */}
      <section className="pt-36 pb-20 sm:pb-28 px-5 sm:px-8">
        <div className="max-w-6xl mx-auto grid lg:grid-cols-[1.05fr_1fr] gap-14 lg:gap-16 items-center">
          <div>
            <p className="eyebrow mb-5">{tx("دفتر حسابات صالون الحلاقة")}</p>
            <h1 className="text-[2.6rem] sm:text-6xl leading-[1.15] text-white mb-6">
              {tx("كل قصّة شعر،")}
              <br />
              <span className="text-amber-400">{tx("محسوبة بالمليم.")}</span>
            </h1>
            <p className="text-lg text-slate-400 leading-relaxed max-w-xl mb-9">
              {tx("سجّل الخدمة، والنظام يقسمها بين الحلاق والحانوت، يخصم المصاريف، ويخبرك كم ربحت فعلاً اليوم — ومن يدين لمن في نهاية الأسبوع.")}
            </p>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
              <Link to="/register" className="btn-primary text-base px-6 py-3">
                {tx("أنشئ حساب صالونك")}
                <ArrowLeft className="w-4 h-4" />
              </Link>
              <Link to="/login" className="text-sm text-slate-400 hover:text-white underline underline-offset-4 decoration-ink-500 hover:decoration-slate-400">
                {tx("لديك حساب؟ ادخل")}
              </Link>
            </div>
            <dl className="mt-12 grid grid-cols-3 max-w-md border-t border-ink-600 pt-5 text-sm">
              <div>
                <dt className="text-slate-500 text-xs mb-1">{tx("الدقة")}</dt>
                <dd className="num text-slate-200">{tx("0.001 د.ت")}</dd>
              </div>
              <div>
                <dt className="text-slate-500 text-xs mb-1">{tx("التوقيت")}</dt>
                <dd className="num text-slate-200">Africa/Tunis</dd>
              </div>
              <div>
                <dt className="text-slate-500 text-xs mb-1">{tx("اللغات")}</dt>
                <dd className="text-slate-200">{tx("ع · EN · FR")}</dd>
              </div>
            </dl>
          </div>

          {/* Product artefact: one morning in the ledger */}
          <figure className="relative">
            <div className="rounded-2xl border border-ink-600 bg-ink-900 overflow-hidden">
              <div className="flex items-center justify-between px-5 py-4 border-b border-ink-600">
                <div>
                  <p className="text-sm text-white font-medium">{tx("دفتر اليوم")}</p>
                  <p className="text-xs text-slate-500">{tx("الثلاثاء — الفترة الصباحية")}</p>
                </div>
                <span className="live-chip">
                  <span className="live-dot" />
                  {tx("مباشر")}
                </span>
              </div>
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-[11px] text-slate-500">
                    <th className="font-normal text-start px-5 pt-3 pb-2">{tx("الوقت")}</th>
                    <th className="font-normal text-start pt-3 pb-2">{tx("الخدمة")}</th>
                    <th className="font-normal text-start pt-3 pb-2 hidden sm:[display:table-cell]">{tx("الحلاق")}</th>
                    <th className="font-normal text-end pt-3 pb-2">{tx("المبلغ")}</th>
                    <th className="font-normal text-end px-5 pt-3 pb-2">{tx("العمولة")}</th>
                  </tr>
                </thead>
                <tbody>
                  {ledger().map((row, i) => (
                    <tr key={row.time} className={cn('border-t border-ink-700', i === 0 && 'bg-amber-500/[0.06]')}>
                      <td className="num text-slate-500 px-5 py-2.5">{row.time}</td>
                      <td className="text-slate-200 py-2.5">{row.service}</td>
                      <td className="text-slate-400 py-2.5 hidden sm:[display:table-cell]">{row.barber}</td>
                      <td className="num text-slate-100 text-end py-2.5">{row.amount}</td>
                      <td className="num text-slate-500 text-end px-5 py-2.5">{row.cut}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="ledger-rule mx-5 mt-2" />
              <div className="grid grid-cols-3 px-5 py-4 text-xs">
                <div>
                  <p className="text-slate-500 mb-1">{tx("الإيراد")}</p>
                  <p className="num text-base text-white">49.000</p>
                </div>
                <div>
                  <p className="text-slate-500 mb-1">{tx("للحلاقين")}</p>
                  <p className="num text-base text-slate-300">23.500</p>
                </div>
                <div>
                  <p className="text-slate-500 mb-1">{tx("للحانوت")}</p>
                  <p className="num text-base text-amber-300">25.500</p>
                </div>
              </div>
            </div>
            <figcaption className="mt-3 text-xs text-slate-500">
              {tx("مثال توضيحي. المبالغ بالدينار التونسي.")}
            </figcaption>
          </figure>
        </div>
      </section>

      {/* ── Features: an index, not a grid of icon tiles ───────────────────── */}
      <section id="features" className="py-20 sm:py-28 px-5 sm:px-8 border-t border-ink-600">
        <div className="max-w-6xl mx-auto grid lg:grid-cols-[1fr_2fr] gap-12">
          <div>
            <p className="eyebrow mb-4">{tx("ما يفعله")}</p>
            <h2 className="font-display text-3xl sm:text-4xl text-white leading-tight">
              {tx("صُمّم حول طريقة عمل الحانوت، لا حول جدول بيانات.")}
            </h2>
          </div>
          <ol className="grid sm:grid-cols-2 gap-x-10">
            {features().map(({ title, desc }, i) => (
              <li key={title} className="border-t border-ink-600 py-6">
                <span className="num text-xs text-amber-500">{String(i + 1).padStart(2, '0')}</span>
                <h3 className="text-white font-semibold mt-2 mb-2">{title}</h3>
                <p className="text-slate-400 text-sm leading-relaxed">{desc}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ── Setup steps ────────────────────────────────────────────────────── */}
      <section className="py-20 sm:py-24 px-5 sm:px-8 bg-ink-900 border-y border-ink-600">
        <div className="max-w-6xl mx-auto">
          <h2 className="font-display text-2xl sm:text-3xl text-white mb-10">{tx("جاهز قبل أول زبون صباح الغد")}</h2>
          <ol className="grid md:grid-cols-3 gap-px bg-ink-600 border border-ink-600 rounded-xl overflow-hidden">
            {[
              [tx("سجّل الصالون"), tx("الاسم، العنوان، وساعات العمل. دقيقتان.")],
              [tx("أضف الحلاقين والخدمات"), tx("ادعُ كل حلاق وحدد عمولته وأسعار خدماتك.")],
              [tx("شارك رابط الحجز"), tx("علّق رمز QR عند المرآة وابدأ التسجيل.")],
            ].map(([title, desc], i) => (
              <li key={title} className="bg-ink-900 p-6">
                <p className="num text-sm text-slate-500 mb-6">{tx("الخطوة")} {i + 1}</p>
                <h3 className="text-white font-semibold mb-1.5">{title}</h3>
                <p className="text-sm text-slate-400">{desc}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ── FAQ ────────────────────────────────────────────────────────────── */}
      <section className="py-20 sm:py-28 px-5 sm:px-8">
        <div className="max-w-6xl mx-auto grid lg:grid-cols-[1fr_2fr] gap-12">
          <h2 className="font-display text-3xl sm:text-4xl text-white">{tx("أسئلة متكررة")}</h2>
          <div className="border-t border-ink-600">
            {faqs().map((faq, i) => {
              const open = openFaq === i
              return (
                <div key={faq.q} className="border-b border-ink-600">
                  <button
                    type="button"
                    onClick={() => setOpenFaq(open ? null : i)}
                    className="w-full flex items-center justify-between gap-4 py-5 text-start"
                    aria-expanded={open}
                  >
                    <span className={cn('font-medium transition-colors', open ? 'text-amber-300' : 'text-slate-100')}>{faq.q}</span>
                    {open ? <Minus className="w-4 h-4 text-amber-400 flex-shrink-0" /> : <Plus className="w-4 h-4 text-slate-500 flex-shrink-0" />}
                  </button>
                  {open && <p className="pb-6 -mt-1 text-slate-400 text-sm leading-relaxed max-w-2xl">{faq.a}</p>}
                </div>
              )
            })}
          </div>
        </div>
      </section>

      {/* ── Closing ────────────────────────────────────────────────────────── */}
      <section className="px-5 sm:px-8 pb-24">
        <div className="max-w-6xl mx-auto rounded-2xl border border-ink-600 bg-ink-900 overflow-hidden">
          <div className="pole-stripe h-1" aria-hidden="true" />
          <div className="p-8 sm:p-12 flex flex-col md:flex-row md:items-end justify-between gap-8">
            <div>
              <h2 className="font-display text-3xl sm:text-4xl text-white mb-3">{tx("افتح دفتر صالونك.")}</h2>
              <p className="text-slate-400 max-w-lg">
                {tx("مجاني أثناء فترة التشغيل التجريبي. الفوترة والاشتراكات غير مفعّلة بعد.")}
              </p>
            </div>
            <Link to="/register" className="btn-primary text-base px-6 py-3 self-start md:self-auto">
              {tx("أنشئ حساب صالون")}
              <ArrowLeft className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* ── Footer ─────────────────────────────────────────────────────────── */}
      <footer className="border-t border-ink-600 py-8 px-5 sm:px-8">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-slate-500">
          <div className="flex items-center gap-2.5">
            <BrandMark size="sm" />
            <span className="text-slate-300">Barber Craft</span>
            <span className="text-slate-600">·</span>
            <span>{tx("صُنع في تونس")}</span>
          </div>
          <p className="num text-xs">© {new Date().getFullYear()}</p>
          <div className="flex items-center gap-5">
            <Link to="/login" className="hover:text-white">{tx("الدخول")}</Link>
            <Link to="/register" className="hover:text-white">{tx("التسجيل")}</Link>
          </div>
        </div>
      </footer>
    </div>
  )
}
