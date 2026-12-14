"use client";

import { ArrowLeft, ArrowRight, Check, Loader2 } from "lucide-react";
import { Button } from "./button";
import { cn } from "@/lib/utils";

export function Stepper({ steps, step }: { steps: string[]; step: number }) {
  return <nav aria-label="Progreso del formulario" className="rounded-xl border p-4">
    <p className="mb-4 text-xs font-medium text-muted-foreground">Paso {step + 1} de {steps.length}</p>
    <ol className="grid grid-cols-2 gap-3 sm:flex sm:items-start">
      {steps.map((label, i) => <li key={label} aria-current={i === step ? "step" : undefined} className="flex min-w-0 flex-1 items-center gap-2">
        <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-full border text-xs font-medium", i <= step ? "border-primary bg-primary text-primary-foreground" : "text-muted-foreground")}>{i < step ? <Check className="size-4" aria-label="Completado" /> : i + 1}</span>
        <span className={cn("text-xs sm:text-sm", i === step ? "font-semibold" : "text-muted-foreground")}>{label}</span>
        {i < steps.length - 1 && <span className="hidden h-px flex-1 bg-border sm:block" />}
      </li>)}
    </ol>
  </nav>;
}

export function StepActions({ step, steps, back, next, pending, finalLabel, onFinish, disabled }: { step: number; steps: number; back: () => void; next: () => void; pending?: boolean; finalLabel: string; onFinish?: () => void; disabled?: boolean }) {
  return <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-5">
    <Button type="button" variant="outline" disabled={step === 0 || pending} onClick={back}><ArrowLeft /> Anterior</Button>
    {step < steps - 1 ? <Button type="button" disabled={pending || disabled} onClick={next}>Siguiente <ArrowRight /></Button> :
      <Button type={onFinish ? "button" : "submit"} disabled={pending || disabled} onClick={onFinish}>{pending && <Loader2 className="animate-spin" />}{pending ? "Procesando…" : finalLabel}</Button>}
  </div>;
}
