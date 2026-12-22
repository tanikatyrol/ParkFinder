"use client";

import { CircleCheck, CircleAlert, Info } from "lucide-react";
import { createContext, useCallback, useContext, useRef, useState } from "react";

type Tone = "success" | "error" | "info";
export interface ToastAction {
  label: string;
  run: () => void;
}
interface Toast {
  id: number;
  message: string;
  tone: Tone;
  action?: ToastAction;
}

const ToastContext = createContext<(message: string, tone?: Tone, action?: ToastAction) => void>(() => {});

export const useToast = () => useContext(ToastContext);

const icons = { success: CircleCheck, error: CircleAlert, info: Info };

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(0);

  const dismiss = useCallback((id: number) => setToasts((list) => list.filter((t) => t.id !== id)), []);

  const show = useCallback(
    (message: string, tone: Tone = "success", action?: ToastAction) => {
      const id = ++nextId.current;
      setToasts((list) => [...list.slice(-2), { id, message, tone, action }]);
      // Longer when there's something to read carefully or tap.
      setTimeout(() => dismiss(id), action ? 8000 : tone === "error" ? 6000 : 3000);
    },
    [dismiss],
  );

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 top-[max(0.75rem,env(safe-area-inset-top))] z-50 flex flex-col items-center gap-2 px-4"
      >
        {toasts.map((toast) => {
          const Icon = icons[toast.tone];
          return (
            <div
              key={toast.id}
              role={toast.tone === "error" ? "alert" : "status"}
              className="flex max-w-sm animate-rise items-start gap-2.5 rounded-2xl border border-border bg-elevated px-4 py-3 text-sm font-medium shadow-overlay"
            >
              <Icon
                aria-hidden
                className={`mt-px size-5 shrink-0 ${toast.tone === "error" ? "text-error" : toast.tone === "info" ? "text-info" : "text-success"}`}
              />
              <span>{toast.message}</span>
              {toast.action && (
                <button
                  type="button"
                  onClick={() => {
                    dismiss(toast.id);
                    toast.action!.run();
                  }}
                  className="pointer-events-auto -my-3 -mr-2 min-h-11 shrink-0 rounded-xl px-3 font-bold text-primary transition-colors hover:bg-primary/10"
                >
                  {toast.action.label}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}
