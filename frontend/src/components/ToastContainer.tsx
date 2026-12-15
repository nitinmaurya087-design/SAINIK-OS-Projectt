import React from "react";
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from "lucide-react";
import { useNotifications } from "../context/NotificationContext";

export const ToastContainer: React.FC = () => {
  const { toasts, dismissToast } = useNotifications();

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-4 right-4 z-50 flex w-full max-w-sm flex-col gap-2 px-4 sm:px-0"
    >
      {toasts.map((toast) => {
        const icon =
          toast.variant === "success" ? (
            <CheckCircle2 className="h-5 w-5 shrink-0 text-[#526B45]" />
          ) : toast.variant === "error" ? (
            <XCircle className="h-5 w-5 shrink-0 text-[#C65B50]" />
          ) : toast.variant === "warning" ? (
            <AlertTriangle className="h-5 w-5 shrink-0 text-[#D5A441]" />
          ) : (
            <Info className="h-5 w-5 shrink-0 text-[#79845A]" />
          );

        return (
          <div
            key={toast.id}
            className="flex items-start gap-3 rounded-lg border border-[#344238] bg-[#202C24] p-3.5 shadow-xl"
          >
            {icon}
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-[#E7EBDD]">{toast.title}</p>
              <p className="mt-0.5 text-xs text-[#A7B09F]">{toast.message}</p>
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              className="rounded p-1 text-[#A7B09F] hover:bg-white/5 hover:text-[#E7EBDD]"
              aria-label="Dismiss notification"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
