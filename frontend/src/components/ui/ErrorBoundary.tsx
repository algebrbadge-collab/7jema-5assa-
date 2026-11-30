import { Component, type ErrorInfo, type ReactNode } from 'react'
import { AlertTriangle, RefreshCcw } from 'lucide-react'

import { tx } from '../../i18n'
interface Props {
  children: ReactNode
}

interface State {
  hasError: boolean
  error: Error | null
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
  }

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error }
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught error in UI:', error, errorInfo)
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-ink-900 text-white flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-ink-800 border border-ink-600 rounded-2xl p-6 text-center space-y-4 shadow-2xl">
            <div className="w-14 h-14 bg-red-500/20 text-red-400 rounded-2xl flex items-center justify-center mx-auto border border-red-500/30">
              <AlertTriangle className="w-7 h-7" />
            </div>
            <h2 className="text-xl font-bold">{tx("حدث خطأ غير متوقع في الواجهة")}</h2>
            <p className="text-slate-400 text-xs leading-relaxed">
              {tx("تم تسجيل الخطأ بأمان. يمكنك إعادة تحميل الصفحة للعودة إلى متابعة حسابات الصالون.")}
            </p>
            {this.state.error && (
              <pre className="text-[11px] bg-slate-900 p-3 rounded-xl text-red-300 text-end overflow-x-auto border border-slate-800">
                {this.state.error.message}
              </pre>
            )}
            <button
              onClick={() => window.location.reload()}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 text-gray-950 font-bold hover:brightness-110 transition shadow-lg text-sm"
            >
              <RefreshCcw className="w-4 h-4" />
              <span>{tx("إعادة تحميل التطبيق")}</span>
            </button>
          </div>
        </div>
      )
    }

    return this.props.children
  }
}
