import { AlertCircle, CheckCircle2, Info, X, AlertTriangle } from 'lucide-react';

export type ToastVariant = 'success' | 'error' | 'info' | 'warning';

export interface ToastItem {
  id: string;
  message: string;
  variant: ToastVariant;
  actionLabel?: string;
  onAction?: () => void;
}

interface ToastProps {
  toast: ToastItem;
  onDismiss: (id: string) => void;
}

export function Toast({ toast, onDismiss }: ToastProps) {
  const styles: Record<ToastVariant, string> = {
    success: 'border-emerald-500/35 bg-[#15151F]/95 text-emerald-100',
    error: 'border-rose-500/40 bg-[#15151F]/95 text-rose-100',
    warning: 'border-amber-500/40 bg-[#15151F]/95 text-amber-100',
    info: 'border-violet-500/40 bg-[#15151F]/95 text-[#F5F5FA]',
  };

  const iconMap: Record<ToastVariant, typeof CheckCircle2> = {
    success: CheckCircle2,
    error: AlertCircle,
    warning: AlertTriangle,
    info: Info,
  };

  const iconColor: Record<ToastVariant, string> = {
    success: 'text-emerald-400',
    error: 'text-rose-400',
    warning: 'text-amber-400',
    info: 'text-violet-400',
  };

  const Icon = iconMap[toast.variant];

  return (
    <div
      role="status"
      onClick={() => {
        if (toast.onAction && !toast.actionLabel) {
          toast.onAction();
          onDismiss(toast.id);
        }
      }}
      className={`pointer-events-auto flex items-center gap-3 rounded-2xl border px-4 py-3 shadow-xl backdrop-blur-md ${styles[toast.variant]} ${
        toast.onAction && !toast.actionLabel ? 'cursor-pointer hover:brightness-110' : ''
      }`}
    >
      <Icon size={18} className={`shrink-0 ${iconColor[toast.variant]}`} aria-hidden="true" />
      <p className="flex-1 text-sm font-medium leading-snug">{toast.message}</p>
      {toast.onAction && toast.actionLabel && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            toast.onAction?.();
            onDismiss(toast.id);
          }}
          className="shrink-0 rounded-full bg-[#EC4899] px-3 py-1 text-xs font-bold text-white hover:brightness-110 cursor-pointer"
        >
          {toast.actionLabel}
        </button>
      )}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onDismiss(toast.id);
        }}
        aria-label="Dismiss notification"
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white/60 transition-colors hover:bg-white/10 hover:text-white"
      >
        <X size={15} />
      </button>
    </div>
  );
}
