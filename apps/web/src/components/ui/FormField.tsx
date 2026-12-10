import { type ReactNode } from 'react';
import { HelpCircle } from 'lucide-react';

export interface FormFieldProps {
  label: string;
  htmlFor?: string;
  required?: boolean;
  hint?: string;
  error?: string;
  children: ReactNode;
}

export function FormField({
  label,
  htmlFor,
  required,
  hint,
  error,
  children,
}: FormFieldProps) {
  return (
    <div className="space-y-1.5">
      <label
        htmlFor={htmlFor}
        className="flex items-center gap-1.5 text-sm font-medium text-stone-800 dark:text-stone-200"
      >
        <span>{label}</span>
        {required && (
          <span className="text-orange-600 dark:text-orange-400" aria-hidden="true">
            *
          </span>
        )}
      </label>
      {children}
      {error ? (
        <p role="alert" className="text-xs font-medium text-red-700 dark:text-red-400">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-stone-500 dark:text-stone-400">{hint}</p>
      ) : null}
    </div>
  );
}

export function InlineHelp({ text }: { text: string }) {
  return (
    <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs leading-relaxed text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-100">
      <HelpCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
      <span>{text}</span>
    </div>
  );
}

export function KeyboardHint({ keys }: { keys: string[] }) {
  return (
    <span className="inline-flex items-center gap-1 text-xs text-stone-500 dark:text-stone-400">
      {keys.map((keyLabel) => (
        <kbd
          key={keyLabel}
          className="rounded-md border border-stone-300 bg-stone-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-stone-700 dark:border-stone-700 dark:bg-stone-800 dark:text-stone-300"
        >
          {keyLabel}
        </kbd>
      ))}
    </span>
  );
}
