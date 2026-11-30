import { useState, useEffect } from 'react'
import {
  Share2, Copy, Check, QrCode, ExternalLink, MessageCircle,
  Scissors, Sparkles, Printer, Download, Send, Smartphone, Users
} from 'lucide-react'
import QRCode from 'qrcode'
import toast from 'react-hot-toast'
import { useAuth } from '../contexts/AuthContext'
import { useBarbers } from '../hooks/useBarbers'

import { tx, getI18nLocale } from '../i18n'
import { getLocalizedName } from '../lib/utils'
export function ShareBookingLink() {
  const { shop } = useAuth()
  const { data: barbers, isLoading: barbersLoading } = useBarbers(true)

  const [copiedLink, setCopiedLink] = useState<string | null>(null)
  const [selectedBarberId, setSelectedBarberId] = useState<string>('')
  const [qrDataUrl, setQrDataUrl] = useState<string>('')

  const shopName = getLocalizedName(shop) || 'Barber Craft'
  const baseUrl = typeof window !== 'undefined' ? window.location.origin : ''
  const generalBookingUrl = shop?.slug ? `${baseUrl}/book/${shop.slug}` : `${baseUrl}/book`

  // Current active link based on selected barber
  const activeBookingUrl = selectedBarberId
    ? `${generalBookingUrl}?barber=${selectedBarberId}`
    : generalBookingUrl

  const selectedBarber = (barbers || []).find((b) => b.id === selectedBarberId)

  // Generate QR code when link changes
  useEffect(() => {
    let isMounted = true
    QRCode.toDataURL(activeBookingUrl, {
      width: 400,
      margin: 2,
      color: {
        dark: '#ffffff',
        light: '#ffffff',
      },
    })
      .then((url) => {
        if (isMounted) setQrDataUrl(url)
      })
      .catch((err) => {
        console.error('Error generating QR code:', err)
      })
    return () => {
      isMounted = false
    }
  }, [activeBookingUrl])

  // Copy link handler
  const handleCopy = (url: string, key = 'general') => {
    navigator.clipboard.writeText(url)
    setCopiedLink(key)
    toast.success(tx("تم نسخ الرابط بنجاح!"))
    setTimeout(() => setCopiedLink(null), 2500)
  }

  // Native share handler
  const handleNativeShare = async (title: string, text: string, url: string) => {
    if (navigator.share) {
      try {
        await navigator.share({ title, text, url })
        toast.success(tx("تمت المشاركة بنجاح!"))
      } catch (err: any) {
        if (err.name !== 'AbortError') {
          handleCopy(url)
        }
      }
    } else {
      handleCopy(url)
    }
  }

  // Download QR Code image
  const handleDownloadQR = () => {
    if (!qrDataUrl) return
    const link = document.createElement('a')
    link.href = qrDataUrl
    const barberSuffix = selectedBarber ? `-${getLocalizedName(selectedBarber)}` : ''
    link.download = `QR-${shopName}${barberSuffix}.png`
    link.click()
    toast.success(tx("تم تحميل صورة رمز QR بنجاح"))
  }

  // Print Desk Standee
  const handlePrintStandee = () => {
    const printWindow = window.open('', '_blank', 'width=750,height=900')
    if (!printWindow) {
      toast.error(tx("يرجى السماح بالنوافذ المنبثقة للطباعة"))
      return
    }

    const barberNotice = selectedBarber
      ? `<div style="display:inline-block; background:#fef3c7; color:#92400e; padding:6px 14px; border-radius:12px; font-weight:bold; margin-bottom:12px; font-size:14px;">
           ${tx("مخصص للحلاقة لدى: {0}", getLocalizedName(selectedBarber))}
         </div>`
      : ''

    printWindow.document.write(`
      <!DOCTYPE html>
      <html lang="${getI18nLocale()}" dir="${document.documentElement.dir}">
        <head>
          <title>${tx("ملصق حجز المواعيد - {0}", shopName)}</title>
          <link rel="preconnect" href="https://fonts.googleapis.com">
          <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
          <link href="https://fonts.googleapis.com/css2?family=Tajawal:wght@400;700;900&display=swap" rel="stylesheet">
          <style>
            * { box-sizing: border-box; margin: 0; padding: 0; }
            body {
              font-family: 'Tajawal', sans-serif;
              background: #ffffff;
              color: #0f172a;
              display: flex;
              align-items: center;
              justify-content: center;
              min-height: 100vh;
              padding: 24px;
            }
            .standee {
              max-width: 480px;
              width: 100%;
              border: 3px solid #0f172a;
              border-radius: 28px;
              padding: 36px 28px;
              text-align: center;
              background: #ffffff;
              box-shadow: 0 10px 30px rgba(0,0,0,0.06);
            }
            .logo-icon {
              width: 56px;
              height: 56px;
              background: #f59e0b;
              color: #000;
              border-radius: 18px;
              display: flex;
              align-items: center;
              justify-content: center;
              font-size: 28px;
              margin: 0 auto 16px;
            }
            h1 { font-size: 26px; font-weight: 900; margin-bottom: 6px; color: #0f172a; }
            .subtitle { font-size: 14px; color: #64748b; margin-bottom: 20px; }
            .qr-wrapper {
              background: #f8fafc;
              border: 2px dashed #cbd5e1;
              border-radius: 20px;
              padding: 16px;
              display: inline-block;
              margin-bottom: 20px;
            }
            .qr-image { width: 220px; height: 220px; display: block; border-radius: 12px; }
            .instructions {
              background: #0f172a;
              color: #ffffff;
              padding: 12px 20px;
              border-radius: 16px;
              font-weight: 700;
              font-size: 15px;
              margin-bottom: 16px;
            }
            .steps {
              display: flex;
              justify-content: space-around;
              font-size: 11px;
              color: #475569;
              padding-top: 12px;
              border-top: 1px solid #e2e8f0;
            }
            .step-item { display: flex; flex-direction: column; align-items: center; gap: 4px; }
            .step-num {
              width: 20px;
              height: 20px;
              background: #f59e0b;
              color: #000;
              border-radius: 50%;
              font-weight: bold;
              display: flex;
              align-items: center;
              justify-content: center;
              font-size: 11px;
            }
            @media print {
              body { padding: 0; }
              .standee { border-width: 2px; }
            }
          </style>
        </head>
        <body>
          <div class="standee">
            <div class="logo-icon">${shopName.trim().charAt(0)}</div>
            <h1>${shopName}</h1>
            <p class="subtitle">${tx("احجز موعدك أونلاين وتجنب الانتظار")}</p>
            ${barberNotice}
            <div class="qr-wrapper">
              <img src="${qrDataUrl}" alt="QR Code" class="qr-image" />
            </div>
            <div class="instructions">
              ${tx("افتح كاميرا هاتفك وامسح الرمز للحجز فوراً")}
            </div>
            <div class="steps">
              <div class="step-item"><span class="step-num">1</span><span>${tx("امسح الكود")}</span></div>
              <div class="step-item"><span class="step-num">2</span><span>${tx("اختر الحلاق والخدمة")}</span></div>
              <div class="step-item"><span class="step-num">3</span><span>${tx("ثبّت الموعد")}</span></div>
            </div>
          </div>
          <script>
            window.onload = function() {
              window.print();
            }
          </script>
        </body>
      </html>
    `)
    printWindow.document.close()
  }

  // Pre-formatted messages
  const templates = [
    {
      id: 'general',
      title: tx("دعوة عامة للصالون عبر واتساب"),
      desc: tx("رسالة ودية لجميع الزبائن للتعريف بنظام الحجز الإلكتروني واختيار الحلاق المناسب."),
      text: tx("مرحباً بك في صالون {0}!\nلتوفير وقتك وتجنب الانتظار، يسعدنا إعلامك بأنه يمكنك الآن حجز موعدك مسبقاً بكل سهولة واختيار الحلاق والخدمة والتوقيت المتاح عبر هذا الرابط:\n{1}\n\nنحن في انتظار زيارتك بكل سرور!", shopName, generalBookingUrl),
    },
    {
      id: 'barber',
      title: tx("دعوة مخصصة لحلاق محدد"),
      desc: tx("رسالة خاصة لزبائن حلاق معين حتى يحجزوا معه مباشرة دون تشتت."),
      text: tx("أهلاً بك!\nإذا كنت ترغب في الحلاقة مباشرة لدى الحلاق {0} في صالون {1}، يمكنك تثبيت موعدك معه واختيار وقتك المناسب من الرابط التالي:\n{2}\n\nنراك قريباً!", getLocalizedName(selectedBarber) || 'المفضّل', shopName, activeBookingUrl),
    },
    {
      id: 'social',
      title: tx("منشور لمنصات التواصل (Instagram / Facebook)"),
      desc: tx("صيغة تسويقية لنشرها على الستوري أو صفحة الفيسبوك لحث المتابعين على الحجز."),
      text: tx("قصتك وحلاقتك في موعدها المضبوط دائماً!\nاحجز جلستك القادمة في {0} أونلاين واختر حلاقك المفضل مباشرة من هاتفك:\n {1}\n\n#حلاقة #{2} #حجز_أونلاين", shopName, generalBookingUrl, shopName.replace(/\s+/g, '_')),
    },
  ]

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12 animate-fade-in">
      {/* ── Top Header Banner ────────────────────────────────────────────── */}
      <div className="relative overflow-hidden rounded-3xl bg-amber-500/20 border border-amber-500/30 p-6 sm:p-8 shadow-xl">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-xs font-bold">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>{tx("نظام الحجز أونلاين نشط وجاهز للزبائن")}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-[#ffffff] tracking-tight">
              {tx("مشاركة رابط الحجز للزبائن")}
            </h1>
            <p className="text-slate-300 text-xs sm:text-sm max-w-2xl leading-relaxed">
              {tx("ادعُ زبائنك لحجز مواعيدهم مسبقاً عبر الهاتف. يمكن للزبون اختيار الحلاق المفضل، الخدمة المطلوبة، والوقت المناسب في أقل من دقيقة.")}
            </p>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            <a
              href={generalBookingUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-4 py-2.5 rounded-xl bg-ink-900 hover:bg-slate-900 border border-ink-600 text-slate-200 text-xs font-bold transition-all flex items-center gap-2 shadow-md hover:text-white"
            >
              <span>{tx("معاينة صفحة الزبون")}</span>
              <ExternalLink className="w-4 h-4 text-amber-400" />
            </a>
            <button
              onClick={() => handleCopy(generalBookingUrl, 'top')}
              className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#ffffff] text-xs font-extrabold transition-all flex items-center gap-2 shadow-lg active:scale-95"
            >
              {copiedLink === 'top' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              <span>{copiedLink === 'top' ? tx("تم نسخ الرابط!") : tx("نسخ الرابط العام")}</span>
            </button>
          </div>
        </div>
      </div>

      {/* ── Primary Link Sharing Card ────────────────────────────────────── */}
      <div className="bg-ink-800 rounded-3xl border border-ink-600 p-5 sm:p-7 shadow-xl space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400">
              <Share2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-white">{tx("رابط الحجز الرئيسي للحانوت")}</h2>
              <p className="text-xs text-slate-400">{tx("الرابط المباشر الذي يمكن نشره على وسائل التواصل وبطاقات العمل")}</p>
            </div>
          </div>
          <span className="text-xs font-mono text-amber-400 bg-amber-500/10 px-2.5 py-1 rounded-lg border border-amber-500/20">
            {shop?.slug || 'salon'}
          </span>
        </div>

        {/* Input & Quick Buttons Bar */}
        <div className="flex flex-col sm:flex-row items-stretch gap-2.5 pt-2">
          <div className="flex-1 relative flex items-center">
            <input
              type="text"
              readOnly
              value={generalBookingUrl}
              className="w-full bg-ink-900 border border-ink-600 rounded-2xl px-4 py-3 text-xs sm:text-sm font-mono text-amber-300 focus:outline-none select-all"
              dir="ltr"
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => handleCopy(generalBookingUrl, 'main')}
              className="flex-1 sm:flex-none px-4 py-3 rounded-2xl bg-ink-950 hover:bg-slate-900 border border-ink-600 text-[#ffffff] text-xs font-bold transition-all flex items-center justify-center gap-2 hover:border-amber-500"
            >
              {copiedLink === 'main' ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4 text-amber-400" />}
              <span>{copiedLink === 'main' ? tx("تم النسخ") : tx("نسخ")}</span>
            </button>

            <a
              href={`https://wa.me/?text=${encodeURIComponent(templates[0].text)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 sm:flex-none px-4 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-[#ffffff] text-xs font-bold transition-all flex items-center justify-center gap-2 shadow-lg"
            >
              <MessageCircle className="w-4 h-4" />
              <span>{tx("مشاركة واتساب")}</span>
            </a>

            <button
              onClick={() => handleNativeShare(tx("حجز موعد في {0}", shopName), templates[0].text, generalBookingUrl)}
              className="p-3 rounded-2xl bg-ink-950 hover:bg-slate-900 border border-ink-600 text-slate-300 hover:text-white transition-all"
              title={tx("مشاركة عبر التطبيقات الأخرى")}
            >
              <Share2 className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* ── Section: Per-Barber Booking Links ("روابط الحلاقين المباشرة") ─── */}
      <div className="bg-ink-800 rounded-3xl border border-ink-600 p-5 sm:p-7 shadow-xl space-y-6">
        <div className="flex items-start justify-between flex-wrap gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Users className="w-5 h-5 text-amber-400" />
              <h2 className="text-base sm:text-lg font-bold text-white">
                {tx("روابط الحجز المخصصة لكل حلاق (اختر الحلاق)")}
              </h2>
            </div>
            <p className="text-xs text-slate-400 mt-1 max-w-xl">
              {tx("يمكنك إرسال رابط مخصص لكل حلاق في فريقك؛ عندما يفتح الزبون هذا الرابط، يكون الحلاق محدداً تلقائياً دون الحاجة للبحث عنه.")}
            </p>
          </div>

          {selectedBarberId && (
            <button
              onClick={() => setSelectedBarberId('')}
              className="text-xs text-slate-400 hover:text-amber-400 underline underline-offset-4 transition"
            >
              {tx("إلغاء التحديد وعرض الرابط العام")}
            </button>
          )}
        </div>

        {barbersLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-32 bg-ink-900 rounded-2xl animate-pulse" />
            ))}
          </div>
        ) : (barbers || []).length === 0 ? (
          <div className="py-8 text-center bg-ink-900 rounded-2xl border border-dashed border-ink-600">
            <Scissors className="w-10 h-10 text-slate-600 mx-auto mb-2" />
            <p className="text-sm text-slate-400">{tx("لا يوجد حلاقين مسجلين بعد في الحانوت")}</p>
            <p className="text-xs text-slate-500 mt-1">{tx("أضف حلاقين من صفحة الحلاقين لإنشاء روابط مخصصة لهم")}</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {(barbers || []).map((b) => {
              const barberUrl = `${generalBookingUrl}?barber=${b.id}`
              const isSelected = selectedBarberId === b.id
              const barberName = getLocalizedName(b)

              return (
                <div
                  key={b.id}
                  className={`relative p-5 rounded-2xl border transition-all duration-300 flex flex-col justify-between ${
                    isSelected
                      ? 'bg-amber-500/10 border-amber-500 shadow-lg'
                      : 'bg-ink-900 border-ink-600 hover:border-slate-500'
                  }`}
                >
                  <div>
                    {/* Header: Barber avatar & info */}
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-3">
                        <div className="w-11 h-11 rounded-2xl bg-amber-500 flex items-center justify-center text-[#ffffff] font-extrabold text-sm shadow-md">
                          {barberName.charAt(0)}
                        </div>
                        <div>
                          <h3 className="font-bold text-white text-sm leading-tight">{barberName}</h3>
                          <span className="text-[11px] text-slate-400 flex items-center gap-1 mt-0.5">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                            <span>{tx("حلاق نشط")}</span>
                          </span>
                        </div>
                      </div>

                      <button
                        onClick={() => setSelectedBarberId(isSelected ? '' : b.id)}
                        className={`px-2.5 py-1 rounded-xl text-[11px] font-bold border transition-all ${
                          isSelected
                            ? 'bg-amber-500 text-[#ffffff] border-amber-500'
                            : 'bg-ink-800 text-slate-300 border-ink-600 hover:text-white'
                        }`}
                      >
                        {isSelected ? tx("محدد للـ QR") : tx("توليد QR")}
                      </button>
                    </div>

                    {/* Barber Unique Link */}
                    <div className="bg-ink-950 border border-ink-800 rounded-xl px-2.5 py-1.5 text-[11px] font-mono text-slate-300 truncate mb-3" dir="ltr">
                      {barberUrl}
                    </div>
                  </div>

                  {/* Actions for this barber */}
                  <div className="flex items-center gap-2 pt-2 border-t border-ink-800">
                    <button
                      onClick={() => handleCopy(barberUrl, `b-${b.id}`)}
                      className="flex-1 py-2 rounded-xl bg-ink-800 hover:bg-slate-800 text-slate-200 text-xs font-semibold transition-all flex items-center justify-center gap-1.5"
                    >
                      {copiedLink === `b-${b.id}` ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-amber-400" />}
                      <span>{copiedLink === `b-${b.id}` ? tx("تم النسخ") : tx("نسخ الرابط")}</span>
                    </button>

                    <a
                      href={`https://wa.me/?text=${encodeURIComponent(
                        tx("مرحباً بك! يمكنك حجز موعدك مباشرة مع الحلاق {0} في صالون {1} عبر هذا الرابط:\n{2}", barberName, shopName, barberUrl)
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-2 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-400 border border-emerald-500/30 transition-all"
                      title={tx("إرسال رابط الحلاق عبر واتساب")}
                    >
                      <MessageCircle className="w-4 h-4" />
                    </a>

                    <a
                      href={barberUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-2 rounded-xl bg-ink-800 hover:bg-slate-800 text-slate-400 hover:text-white transition-all"
                      title={tx("معاينة رابط الحلاق كزبون")}
                    >
                      <ExternalLink className="w-4 h-4" />
                    </a>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* ── Section: QR Code Studio & Printable Standee ──────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* QR Code Card */}
        <div className="lg:col-span-5 bg-ink-800 rounded-3xl border border-ink-600 p-6 shadow-xl flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <QrCode className="w-5 h-5 text-amber-400" />
                <h2 className="text-base font-bold text-white">{tx("استوديو رمز QR")}</h2>
              </div>
              <span className="text-[11px] bg-slate-800 text-slate-400 px-2 py-0.5 rounded-full font-mono">
                {tx("جاهز للمسح والطباعة")}
              </span>
            </div>

            <p className="text-xs text-slate-400 mb-4">
              {selectedBarber
                ? tx("رمز QR مخصص للحلاق: {0}", getLocalizedName(selectedBarber))
                : tx("رمز QR العام لصالونك (الزبون يختار الحلاق أو أي حلاق متاح)")}
            </p>

            {/* QR Preview Frame */}
            <div className="bg-ink-900 rounded-2xl border-2 border-dashed border-ink-600 p-6 flex flex-col items-center justify-center text-center my-2">
              {qrDataUrl ? (
                <div className="bg-[#ffffff] p-3 rounded-2xl shadow-2xl inline-block transition-transform duration-300">
                  <img src={qrDataUrl} alt="Booking QR Code" className="w-44 h-44 sm:w-52 sm:h-52 rounded-xl object-contain" />
                </div>
              ) : (
                <div className="w-48 h-48 flex items-center justify-center">
                  <div className="w-8 h-8 border-4 border-amber-500/20 border-t-amber-500 rounded-full animate-spin" />
                </div>
              )}

              <p className="text-[11px] text-slate-400 mt-4 font-medium flex items-center gap-1.5">
                <Smartphone className="w-3.5 h-3.5 text-amber-400" />
                <span>{tx("امسح الكاميرا لتجربة الحجز الفوري")}</span>
              </p>
            </div>
          </div>

          {/* QR Actions */}
          <div className="grid grid-cols-2 gap-3 mt-4">
            <button
              onClick={handleDownloadQR}
              className="py-2.5 px-3 rounded-xl bg-ink-900 hover:bg-slate-900 border border-ink-600 text-[#ffffff] text-xs font-bold transition-all flex items-center justify-center gap-1.5"
            >
              <Download className="w-4 h-4 text-amber-400" />
              <span>{tx("تحميل PNG")}</span>
            </button>
            <button
              onClick={handlePrintStandee}
              className="py-2.5 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#ffffff] text-xs font-extrabold transition-all flex items-center justify-center gap-1.5 shadow-lg"
            >
              <Printer className="w-4 h-4" />
              <span>{tx("طباعة ملصق الطاولة")}</span>
            </button>
          </div>
        </div>

        {/* Templates & Customer Journey */}
        <div className="lg:col-span-7 space-y-6">
          {/* Ready-made Text Templates */}
          <div className="bg-ink-800 rounded-3xl border border-ink-600 p-6 shadow-xl space-y-4">
            <div className="flex items-center gap-2">
              <MessageCircle className="w-5 h-5 text-emerald-400" />
              <h2 className="text-base font-bold text-white">{tx("نماذج رسائل جاهزة للدعوة والواتساب")}</h2>
            </div>
            <p className="text-xs text-slate-400">
              {tx("انسخ هذه الرسائل المكتوبة مسبقاً أو أرسلها مباشرة لزبائنك عبر واتساب دون الحاجة لكتابة نص جديد.")}
            </p>

            <div className="space-y-3">
              {templates.map((tpl) => (
                <div
                  key={tpl.id}
                  className="bg-ink-900 border border-ink-600 rounded-2xl p-4 transition-all hover:border-slate-500 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-xs text-white">{tpl.title}</span>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleCopy(tpl.text, `t-${tpl.id}`)}
                        className="p-1.5 rounded-lg bg-ink-800 hover:bg-slate-800 text-slate-300 hover:text-white text-[11px] font-semibold transition flex items-center gap-1"
                        title={tx("نسخ نص الرسالة")}
                      >
                        {copiedLink === `t-${tpl.id}` ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-amber-400" />}
                        <span>{copiedLink === `t-${tpl.id}` ? tx("تم النسخ") : tx("نسخ النص")}</span>
                      </button>

                      <a
                        href={`https://wa.me/?text=${encodeURIComponent(tpl.text)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-400 border border-emerald-500/30 transition flex items-center gap-1 text-[11px] font-semibold"
                        title={tx("إرسال فوري إلى واتساب")}
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>{tx("إرسال واتساب")}</span>
                      </a>
                    </div>
                  </div>

                  <p className="text-slate-300 text-xs font-normal whitespace-pre-line leading-relaxed bg-ink-950 p-3 rounded-xl border border-ink-800">
                    {tpl.text}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* How Customer Experience Works */}
          <div className="bg-ink-800 rounded-3xl border border-ink-600 p-6 shadow-xl">
            <h3 className="font-bold text-sm text-white mb-3 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-400" />
              <span>{tx("كيف تتم تجربة الحجز من طرف الزبون؟")}</span>
            </h3>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
              <div className="p-3 bg-ink-950 rounded-2xl border border-ink-800">
                <div className="w-8 h-8 rounded-xl bg-amber-500/10 text-amber-400 font-black text-xs flex items-center justify-center mx-auto mb-2">
                  1
                </div>
                <h4 className="font-bold text-xs text-white">{tx("فتح الرابط")}</h4>
                <p className="text-[11px] text-slate-500 mt-1">{tx("من الهاتف بكاميرا QR أو عبر واتساب")}</p>
              </div>

              <div className="p-3 bg-ink-950 rounded-2xl border border-ink-800">
                <div className="w-8 h-8 rounded-xl bg-blue-500/10 text-blue-400 font-black text-xs flex items-center justify-center mx-auto mb-2">
                  2
                </div>
                <h4 className="font-bold text-xs text-white">{tx("اختيار الحلاق")}</h4>
                <p className="text-[11px] text-slate-500 mt-1">{tx("تحديد الحلاق والخدمات والأسعار بدقة")}</p>
              </div>

              <div className="p-3 bg-ink-950 rounded-2xl border border-ink-800">
                <div className="w-8 h-8 rounded-xl bg-purple-500/10 text-purple-400 font-black text-xs flex items-center justify-center mx-auto mb-2">
                  3
                </div>
                <h4 className="font-bold text-xs text-white">{tx("تحديد الموعد")}</h4>
                <p className="text-[11px] text-slate-500 mt-1">{tx("رؤية الخانات المتاحة والتأكيد فوري")}</p>
              </div>

              <div className="p-3 bg-ink-950 rounded-2xl border border-ink-800">
                <div className="w-8 h-8 rounded-xl bg-emerald-500/10 text-emerald-400 font-black text-xs flex items-center justify-center mx-auto mb-2">
                  4
                </div>
                <h4 className="font-bold text-xs text-white">{tx("إشعار فوري")}</h4>
                <p className="text-[11px] text-slate-500 mt-1">{tx("يظهر الحجز فوراً في لوحة التحكم للحانوت")}</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
export default ShareBookingLink
