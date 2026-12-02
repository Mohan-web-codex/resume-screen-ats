"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { CircleCheck, CircleX, Info, X } from "lucide-react";

type ToastKind = "success" | "error" | "info";
interface ToastMessage { id: number; message: string; kind: ToastKind }
interface ToastContextValue { toast: (message: string, kind?: ToastKind) => void }

const ToastContext = createContext<ToastContextValue | null>(null);

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext);
  if (!context) throw new Error("useToast must be used within ToastProvider.");
  return context;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [messages, setMessages] = useState<ToastMessage[]>([]);
  const toast = useCallback((message: string, kind: ToastKind = "info") => {
    const id = Date.now() + Math.random();
    setMessages((current) => [...current.slice(-2), { id, message, kind }]);
    window.setTimeout(() => setMessages((current) => current.filter((item) => item.id !== id)), 4500);
  }, []);
  const value = useMemo(() => ({ toast }), [toast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div aria-live="polite" className="toast-stack">
        {messages.map((item) => {
          const Icon = item.kind === "success" ? CircleCheck : item.kind === "error" ? CircleX : Info;
          return (
            <div className={`toast toast-${item.kind}`} key={item.id} role={item.kind === "error" ? "alert" : "status"}>
              <Icon aria-hidden="true" size={18} />
              <span>{item.message}</span>
              <button aria-label="Dismiss notification" onClick={() => setMessages((current) => current.filter((entry) => entry.id !== item.id))} type="button"><X size={15} /></button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}
