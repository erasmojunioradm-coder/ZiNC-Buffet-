import { Check } from 'lucide-react';
import { type ReactNode } from 'react';

export interface StepperStep {
  id: string;
  title: string;
  subtitle?: string;
}

export function Stepper({
  steps,
  currentIndex,
  onSelectStep,
}: {
  steps: StepperStep[];
  currentIndex: number;
  onSelectStep?: (index: number) => void;
}) {
  return (
    <ol className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      {steps.map((step, index) => {
        const isDone = index < currentIndex;
        const isCurrent = index === currentIndex;
        return (
          <li key={step.id}>
            <button
              type="button"
              disabled={!onSelectStep}
              onClick={() => onSelectStep?.(index)}
              className={`flex w-full items-center gap-3 rounded-[10px] border p-3 text-left transition-colors ${
                isCurrent
                  ? 'border-[#0099E5] bg-[#0099E5]/8 dark:border-[#0099E5] dark:bg-[#0099E5]/15'
                  : isDone
                    ? 'border-[#10B981]/40 bg-[#10B981]/8 dark:border-emerald-900 dark:bg-emerald-950/20'
                    : 'border-[#E2E8F0] bg-white dark:border-slate-800 dark:bg-slate-900'
              }`}
            >
              <span
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold tabular-nums ${
                  isDone
                    ? 'bg-[#10B981] text-white'
                    : isCurrent
                      ? 'bg-[#0099E5] text-white'
                      : 'bg-[#F1F5F9] text-[#64748B] dark:bg-slate-800 dark:text-slate-400'
                }`}
              >
                {isDone ? <Check className="h-4 w-4" aria-hidden="true" /> : index + 1}
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-[#0B1E38] dark:text-slate-100">
                  {step.title}
                </p>
                {step.subtitle && (
                  <p className="truncate text-xs text-[#64748B] dark:text-slate-400">
                    {step.subtitle}
                  </p>
                )}
              </div>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

export interface WizardStep extends StepperStep {
  content: ReactNode;
  canProceed?: () => boolean;
}

export interface WizardProps {
  steps: WizardStep[];
  currentIndex: number;
  onStepChange: (nextIndex: number) => void;
  onFinish: () => void;
  finishLabel?: string;
}

export function Wizard({
  steps,
  currentIndex,
  onStepChange,
  onFinish,
  finishLabel = 'Concluir',
}: WizardProps) {
  const activeStep = steps[currentIndex];
  const isLast = currentIndex >= steps.length - 1;
  const canProceed = activeStep?.canProceed ? activeStep.canProceed() : true;

  return (
    <div className="space-y-4">
      <Stepper
        steps={steps}
        currentIndex={currentIndex}
        onSelectStep={(idx) => {
          if (idx <= currentIndex) {
            onStepChange(idx);
          }
        }}
      />

      <div className="rounded-[12px] border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_3px_rgba(11,30,56,0.04)] dark:border-slate-800 dark:bg-slate-900">
        {activeStep?.content}
      </div>

      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          disabled={currentIndex === 0}
          onClick={() => onStepChange(Math.max(0, currentIndex - 1))}
          className="min-h-[38px] rounded-lg border border-[#CBD5E1] bg-white px-4 py-1.5 text-sm font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] disabled:opacity-45 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
        >
          Voltar
        </button>

        {isLast ? (
          <button
            type="button"
            disabled={!canProceed}
            onClick={onFinish}
            className="min-h-[38px] rounded-lg bg-[#0099E5] px-5 py-1.5 text-sm font-semibold text-white hover:bg-[#007AB8] disabled:opacity-50"
          >
            {finishLabel}
          </button>
        ) : (
          <button
            type="button"
            disabled={!canProceed}
            onClick={() => onStepChange(Math.min(steps.length - 1, currentIndex + 1))}
            className="min-h-[38px] rounded-lg bg-[#0099E5] px-5 py-1.5 text-sm font-semibold text-white hover:bg-[#007AB8] disabled:opacity-50"
          >
            Continuar
          </button>
        )}
      </div>
    </div>
  );
}
