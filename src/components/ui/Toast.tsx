"use client";

import { Check, CircleAlert, Info } from "lucide-react";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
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

const tones = {
  success: { icon: Check, chip: "bg-success/15 text-success-ink" },
  error: { icon: CircleAlert, chip: "bg-error/15 text-error-ink" },
  info: { icon: Info, chip: "bg-blue-light text-primary" },
};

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
        className="pointer-events-none fixed inset-x-0 top-[max(0.75rem,env(safe-area-inset-top))] z-70 flex flex-col items-center gap-2 px-4"
      >
        <AnimatePresence>
          {toasts.map((toast) => {
            const { icon: Icon, chip } = tones[toast.tone];
            return (
              <m.div
                key={toast.id}
                layout
                initial={{ opacity: 0, y: -16, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, scale: 0.94, transition: { duration: 0.18 } }}
                role={toast.tone === "error" ? "alert" : "status"}
                className="flex w-fit max-w-sm items-center gap-3 rounded-2xl border border-border bg-card py-2.5 pr-4 pl-2.5 text-sm font-semibold shadow-overlay"
              >
                <span className={`grid size-8 shrink-0 place-items-center rounded-full ${chip}`}>
                  <Icon aria-hidden className="size-4.5" strokeWidth={2.5} />
                </span>
                <span>{toast.message}</span>
                {toast.action && (
                  <button
                    type="button"
                    onClick={() => {
                      dismiss(toast.id);
                      toast.action!.run();
                    }}
                    className="pointer-events-auto -my-2 -mr-2 min-h-11 shrink-0 rounded-xl px-3 font-bold text-primary transition-colors hover:bg-blue-light"
                  >
                    {toast.action.label}
                  </button>
                )}
              </m.div>
            );
          })}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}
