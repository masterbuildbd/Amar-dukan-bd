import React, { useEffect } from 'react';
import { LogOut, RefreshCw, X } from 'lucide-react';

interface LogoutConfirmModalProps {
  open: boolean;
  language: 'en' | 'bn';
  actorName?: string;
  actorRole?: string;
  actorUsername?: string;
  contextLabel?: string;
  showSwitchGoogle?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  onSwitchGoogle?: () => void;
}

export const LogoutConfirmModal: React.FC<LogoutConfirmModalProps> = ({
  open,
  language,
  actorName,
  actorRole,
  actorUsername,
  contextLabel,
  showSwitchGoogle = false,
  onCancel,
  onConfirm,
  onSwitchGoogle,
}) => {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onCancel]);

  if (!open) return null;

  const isBn = language === 'bn';
  const displayName = actorName || contextLabel || (isBn ? 'আপনার অ্যাকাউন্ট' : 'your account');
  const initials = (actorName || contextLabel || 'U').slice(0, 1).toUpperCase();

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45 backdrop-blur-xs no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="logout-confirm-title"
      onClick={onCancel}
    >
      <div
        className="relative w-full max-w-sm rounded-2xl bg-white border border-slate-200 shadow-2xl p-6 text-center space-y-5 animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onCancel}
          className="absolute top-3.5 right-3.5 p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
          aria-label={isBn ? 'বন্ধ করুন' : 'Close'}
        >
          <X className="w-4 h-4" />
        </button>

        <div className="mx-auto w-14 h-14 rounded-2xl bg-rose-50 border border-rose-200/80 text-rose-600 flex items-center justify-center shadow-xs">
          <LogOut className="w-6 h-6" />
        </div>

        <div className="space-y-1.5">
          <h3 id="logout-confirm-title" className="text-lg font-display font-bold text-slate-900">
            {isBn ? 'লগ আউট নিশ্চিত করুন' : 'Confirm Logout'}
          </h3>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            {isBn
              ? 'আপনি কি নিশ্চিত যে আপনার অ্যাকাউন্ট থেকে লগ আউট করতে চান? যেকোনো সময় আবার লগ ইন করতে পারবেন।'
              : 'Are you sure you want to log out of your session? You can sign back in anytime.'}
          </p>
        </div>

        {(actorName || contextLabel) && (
          <div className="flex items-center gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-left">
            <div className="w-9 h-9 rounded-xl bg-emerald-700 text-white font-display font-bold text-sm flex items-center justify-center shrink-0">
              {initials}
            </div>
            <div className="min-w-0 flex-1 space-y-0.5">
              <div className="text-sm font-semibold text-slate-900 truncate">{displayName}</div>
              {contextLabel && actorName && (
                <div className="text-[11px] font-medium text-slate-600 truncate">{contextLabel}</div>
              )}
              {(actorRole || actorUsername) && (
                <div className="text-[11px] text-slate-500">
                  {actorRole || ''}
                  {actorRole && actorUsername ? ' · ' : ''}
                  {actorUsername ? <span className="font-mono text-slate-600">{actorUsername}</span> : null}
                </div>
              )}
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 text-xs sm:text-sm font-semibold transition-colors"
          >
            {isBn ? 'বাতিল করুন' : 'Cancel'}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-semibold shadow-xs transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span>{isBn ? 'হ্যাঁ, লগ আউট' : 'Yes, Logout'}</span>
          </button>
        </div>

        {showSwitchGoogle && onSwitchGoogle && (
          <button
            type="button"
            onClick={onSwitchGoogle}
            className="inline-flex items-center justify-center gap-1.5 w-full pt-2 border-t border-slate-100 text-[11px] font-medium text-slate-500 hover:text-slate-800 transition-colors"
          >
            <RefreshCw className="w-3 h-3" />
            <span>{isBn ? 'গুগল অ্যাকাউন্ট পরিবর্তন করুন' : 'Switch Google Account'}</span>
          </button>
        )}
      </div>
    </div>
  );
};
