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
    <div className="space-y-1">
      <label
        htmlFor={htmlFor}
        className="flex items-center gap-1 text-xs font-semibold text-[#0B1E38] dark:text-slate-200"
      >
        <span>{label}</span>
        {required && (
          <span className="text-[#EF4444]" aria-hidden="true">
            *
          </span>
        )}
      </label>
      {children}
      {error ? (
        <p role="alert" className="text-xs font-medium text-[#EF4444] dark:text-red-400">
          {error}
        </p>
      ) : hint ? (
        <p className="text-[11px] text-[#64748B] dark:text-slate-400">{hint}</p>
      ) : null}
    </div>
  );
}

export function InlineHelp({ text }: { text: string }) {
  return (
    <div className="flex items-start gap-2.5 rounded-[10px] border border-[#0099E5]/25 bg-[#0099E5]/8 px-3.5 py-2.5 text-xs leading-relaxed text-[#0B1E38] dark:border-[#0099E5]/40 dark:bg-[#0099E5]/15 dark:text-slate-100">
      <HelpCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#0099E5] dark:text-[#00D2FF]" aria-hidden="true" />
      <span>{text}</span>
    </div>
  );
}

export function KeyboardHint({ keys }: { keys: string[] }) {
  return (
    <span className="inline-flex items-center gap-1 text-xs text-[#64748B] dark:text-slate-400">
      {keys.map((keyLabel) => (
        <kbd
          key={keyLabel}
          className="rounded border border-[#CBD5E1] bg-[#F1F5F9] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#0B1E38] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
        >
          {keyLabel}
        </kbd>
      ))}
    </span>
  );
}
