"use client";

import { ArrowLeft, ArrowRight, Check, Loader2 } from "lucide-react";
import { Button } from "./button";
import { cn } from "@/lib/utils";

export function Stepper({ steps, step }: { steps: string[]; step: number }) {
  return <nav aria-label="Progreso del formulario" className="w-full min-w-0 rounded-xl border bg-muted/15 px-4 py-3 sm:px-5">
    <p className="mb-3 text-xs font-medium text-muted-foreground">Paso {step + 1} de {steps.length}</p>
    <ol className="grid grid-cols-2 gap-3 md:flex md:items-center">
      {steps.map((label, i) => <li key={label} aria-current={i === step ? "step" : undefined} className="flex min-w-0 flex-1 items-center gap-2">
        <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-full border text-xs font-medium", i === step ? "border-primary bg-primary text-primary-foreground" : i < step ? "border-border bg-muted text-foreground" : "border-border bg-transparent text-muted-foreground")}>{i < step ? <Check className="size-4" aria-label="Completado" /> : i + 1}</span>
        <span className={cn("min-w-0 break-words text-xs sm:text-sm", i === step ? "font-semibold" : "text-muted-foreground")}>{label}</span>
        {i < steps.length - 1 && <span className={cn("hidden h-px flex-1 md:block", i < step ? "bg-muted-foreground/50" : "bg-border")} />}
      </li>)}
    </ol>
  </nav>;
}

export function StepActions({ step, steps, back, next, pending, finalLabel, onFinish, disabled }: { step: number; steps: number; back: () => void; next: () => void; pending?: boolean; finalLabel: string; onFinish?: () => void; disabled?: boolean }) {
  return <div className="flex w-full flex-wrap items-center justify-end gap-3 border-t pt-4">
    {step > 0 && <Button type="button" variant="outline" disabled={pending} onClick={back}><ArrowLeft /> Anterior</Button>}
    {step < steps - 1 ? <Button type="button" disabled={pending || disabled} onClick={next}>Siguiente <ArrowRight /></Button> :
      <Button type={onFinish ? "button" : "submit"} disabled={pending || disabled} onClick={onFinish}>{pending && <Loader2 className="animate-spin" />}{pending ? "Procesando…" : finalLabel}</Button>}
  </div>;
}
