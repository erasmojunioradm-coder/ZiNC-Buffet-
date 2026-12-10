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
              className={`flex w-full items-center gap-3 rounded-xl border p-3.5 text-left transition-colors ${
                isCurrent
                  ? 'border-amber-500 bg-amber-50/70 dark:border-amber-600 dark:bg-amber-950/30'
                  : isDone
                    ? 'border-emerald-300 bg-emerald-50/40 dark:border-emerald-900 dark:bg-emerald-950/20'
                    : 'border-stone-200 bg-white dark:border-stone-800 dark:bg-stone-900'
              }`}
            >
              <span
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-bold tabular-nums ${
                  isDone
                    ? 'bg-emerald-600 text-white'
                    : isCurrent
                      ? 'bg-amber-500 text-stone-950'
                      : 'bg-stone-100 text-stone-600 dark:bg-stone-800 dark:text-stone-400'
                }`}
              >
                {isDone ? <Check className="h-4 w-4" aria-hidden="true" /> : index + 1}
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-stone-900 dark:text-stone-100">
                  {step.title}
                </p>
                {step.subtitle && (
                  <p className="truncate text-xs text-stone-500 dark:text-stone-400">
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
    <div className="space-y-6">
      <Stepper
        steps={steps}
        currentIndex={currentIndex}
        onSelectStep={(idx) => {
          if (idx <= currentIndex) {
            onStepChange(idx);
          }
        }}
      />

      <div className="rounded-2xl border border-stone-200 bg-white p-6 dark:border-stone-800 dark:bg-stone-900">
        {activeStep?.content}
      </div>

      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          disabled={currentIndex === 0}
          onClick={() => onStepChange(Math.max(0, currentIndex - 1))}
          className="min-h-[44px] rounded-xl border border-stone-300 bg-white px-4 py-2 text-sm font-semibold text-stone-700 hover:bg-stone-50 disabled:opacity-45 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-200"
        >
          Voltar
        </button>

        {isLast ? (
          <button
            type="button"
            disabled={!canProceed}
            onClick={onFinish}
            className="min-h-[44px] rounded-xl bg-amber-500 px-5 py-2 text-sm font-semibold text-stone-950 hover:bg-amber-400 disabled:opacity-50"
          >
            {finishLabel}
          </button>
        ) : (
          <button
            type="button"
            disabled={!canProceed}
            onClick={() => onStepChange(Math.min(steps.length - 1, currentIndex + 1))}
            className="min-h-[44px] rounded-xl bg-amber-500 px-5 py-2 text-sm font-semibold text-stone-950 hover:bg-amber-400 disabled:opacity-50"
          >
            Continuar
          </button>
        )}
      </div>
    </div>
  );
}
