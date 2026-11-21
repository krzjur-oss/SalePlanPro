import React, { useEffect, useSyncExternalStore } from 'react';
import { AlertTriangle, Info, ShieldAlert } from 'lucide-react';
import { Z_INDEX_CLASSES } from '../styles/zIndex';
import {
  getConfirmDialogSnapshot,
  resolveCurrentDialog,
  subscribeConfirmDialog,
} from '../services/confirmDialog';

export const ConfirmDialogModal: React.FC = () => {
  const activeDialog = useSyncExternalStore(
    subscribeConfirmDialog,
    getConfirmDialogSnapshot,
    getConfirmDialogSnapshot
  );

  useEffect(() => {
    if (!activeDialog) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        resolveCurrentDialog(activeDialog.kind === 'alert');
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeDialog]);

  if (!activeDialog) return null;

  const toneStyles = {
    danger: {
      iconWrap: 'bg-rose-100 text-rose-600',
      confirmBtn: 'bg-rose-600 hover:bg-rose-700 text-white',
      Icon: ShieldAlert,
    },
    warning: {
      iconWrap: 'bg-amber-100 text-amber-600',
      confirmBtn: 'bg-indigo-600 hover:bg-indigo-700 text-white',
      Icon: AlertTriangle,
    },
    info: {
      iconWrap: 'bg-blue-100 text-blue-600',
      confirmBtn: 'bg-slate-900 hover:bg-slate-800 text-white',
      Icon: Info,
    },
  }[activeDialog.tone];

  const { Icon } = toneStyles;

  return (
    <div
      className={`fixed inset-0 ${Z_INDEX_CLASSES.CONFIRM_MODAL} bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4`}
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="app-confirm-dialog-title"
      aria-describedby="app-confirm-dialog-message"
      data-testid="app-confirm-dialog"
    >
      <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl max-w-md w-full overflow-hidden p-5 space-y-4">
        <div className="flex items-start gap-3.5">
          <div className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${toneStyles.iconWrap}`}>
            <Icon size={20} />
          </div>
          <div className="space-y-1.5 flex-1 min-w-0">
            <h3
              id="app-confirm-dialog-title"
              className="text-sm font-black text-slate-900 leading-snug"
            >
              {activeDialog.title}
            </h3>
            <p
              id="app-confirm-dialog-message"
              className="text-xs text-slate-600 leading-relaxed whitespace-pre-line font-medium break-words"
            >
              {activeDialog.message}
            </p>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
          {activeDialog.kind === 'confirm' && (
            <button
              type="button"
              onClick={() => resolveCurrentDialog(false)}
              className="px-3.5 py-2 border border-slate-300 text-slate-700 font-bold text-xs rounded-xl hover:bg-slate-50 transition cursor-pointer"
            >
              {activeDialog.cancelLabel}
            </button>
          )}
          <button
            type="button"
            autoFocus
            onClick={() => resolveCurrentDialog(true)}
            className={`px-4 py-2 font-bold text-xs rounded-xl shadow-xs transition cursor-pointer ${toneStyles.confirmBtn}`}
          >
            {activeDialog.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ConfirmDialogModal;
