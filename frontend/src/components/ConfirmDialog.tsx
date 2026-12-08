import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, X } from 'lucide-react';

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'warning' | 'primary';
}

type ConfirmFn = (options: ConfirmOptions) => Promise<boolean>;

const ConfirmContext = createContext<ConfirmFn | undefined>(undefined);

interface PendingConfirm {
  options: ConfirmOptions;
  resolve: (confirmed: boolean) => void;
}

export const ConfirmProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [pending, setPending] = useState<PendingConfirm | null>(null);
  const cancelBtnRef = useRef<HTMLButtonElement>(null);

  const confirm = useCallback<ConfirmFn>((options) => {
    return new Promise<boolean>((resolve) => {
      setPending((prev) => {
        if (prev) {
          prev.resolve(false);
        }
        return { options, resolve };
      });
    });
  }, []);

  const handleClose = useCallback((result: boolean) => {
    setPending((current) => {
      if (current) {
        current.resolve(result);
      }
      return null;
    });
  }, []);

  useEffect(() => {
    if (!pending) return;

    cancelBtnRef.current?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        handleClose(false);
      }
    };

    document.addEventListener('keydown', handleKeyDown, true);
    return () => document.removeEventListener('keydown', handleKeyDown, true);
  }, [pending, handleClose]);

  const variant = pending?.options.variant || 'danger';
  const iconBgClass =
    variant === 'danger'
      ? 'bg-rose-50 text-rose-600 border-rose-200/70'
      : variant === 'warning'
        ? 'bg-amber-50 text-amber-600 border-amber-200/70'
        : 'bg-indigo-50 text-indigo-600 border-indigo-200/70';

  const confirmBtnClass =
    variant === 'danger'
      ? 'bg-rose-600 hover:bg-rose-700 text-white'
      : variant === 'warning'
        ? 'bg-amber-600 hover:bg-amber-700 text-white'
        : 'bg-indigo-600 hover:bg-indigo-700 text-white';

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {pending &&
        createPortal(
          <div
            className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-3 sm:p-4"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="worksphere-confirm-title"
            aria-describedby="worksphere-confirm-message"
            onClick={() => handleClose(false)}
          >
            <div
              className="w-full max-w-md rounded-2xl bg-white p-5 sm:p-6 shadow-2xl border border-slate-200 animate-in fade-in zoom-in-95 duration-150"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start gap-3.5">
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${iconBgClass}`}
                >
                  <AlertTriangle className="h-5 w-5" />
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <h3
                      id="worksphere-confirm-title"
                      className="text-base font-bold text-slate-900 leading-snug"
                    >
                      {pending.options.title}
                    </h3>
                    <button
                      type="button"
                      onClick={() => handleClose(false)}
                      aria-label="Close confirmation"
                      className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors cursor-pointer -mr-1 -mt-1"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <p
                    id="worksphere-confirm-message"
                    className="mt-1.5 text-sm text-slate-600 leading-relaxed break-words"
                  >
                    {pending.options.message}
                  </p>
                </div>
              </div>

              <div className="mt-5 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5">
                <button
                  ref={cancelBtnRef}
                  type="button"
                  onClick={() => handleClose(false)}
                  className="w-full sm:w-auto rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  {pending.options.cancelLabel || 'Cancel'}
                </button>
                <button
                  type="button"
                  onClick={() => handleClose(true)}
                  className={`w-full sm:w-auto rounded-xl px-4 py-2 text-xs font-semibold shadow-xs transition-colors cursor-pointer ${confirmBtnClass}`}
                >
                  {pending.options.confirmLabel || 'Delete'}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </ConfirmContext.Provider>
  );
};

export const useConfirm = (): ConfirmFn => {
  const ctx = useContext(ConfirmContext);
  if (!ctx) {
    throw new Error('useConfirm must be used within a ConfirmProvider');
  }
  return ctx;
};
