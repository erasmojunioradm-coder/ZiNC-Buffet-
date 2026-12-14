import { formatBRL } from '@zinc/shared';

export interface MoneyInputProps {
  id?: string;
  valueCents: number;
  onChangeCents: (cents: number) => void;
  disabled?: boolean;
  placeholder?: string;
  ariaLabel?: string;
}

export function MoneyInput({
  id,
  valueCents,
  onChangeCents,
  disabled,
  placeholder = 'R$ 0,00',
  ariaLabel,
}: MoneyInputProps) {
  const handleChange = (raw: string) => {
    const digitsOnly = raw.replace(/\D/g, '');
    if (!digitsOnly) {
      onChangeCents(0);
      return;
    }
    const nextCents = Number.parseInt(digitsOnly, 10);
    if (!Number.isSafeInteger(nextCents) || nextCents > 999_999_999) {
      return;
    }
    onChangeCents(nextCents);
  };

  return (
    <input
      id={id}
      type="text"
      inputMode="numeric"
      aria-label={ariaLabel}
      disabled={disabled}
      placeholder={placeholder}
      value={formatBRL(valueCents)}
      onChange={(e) => handleChange(e.target.value)}
      className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm font-medium tabular-nums text-[#0B1E38] transition-colors focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
    />
  );
}

export interface DatePickerProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  min?: string;
  max?: string;
  disabled?: boolean;
  ariaLabel?: string;
}

export function DatePicker({
  id,
  value,
  onChange,
  min,
  max,
  disabled,
  ariaLabel,
}: DatePickerProps) {
  return (
    <input
      id={id}
      type="date"
      value={value}
      min={min}
      max={max}
      disabled={disabled}
      aria-label={ariaLabel}
      onChange={(e) => onChange(e.target.value)}
      className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm tabular-nums text-[#0B1E38] transition-colors focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
    />
  );
}

export interface RangePickerProps {
  startDate: string;
  endDate: string;
  onChange: (range: { startDate: string; endDate: string }) => void;
  startLabel?: string;
  endLabel?: string;
}

export function RangePicker({
  startDate,
  endDate,
  onChange,
  startLabel = 'Data inicial',
  endLabel = 'Data final',
}: RangePickerProps) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <div className="space-y-1">
        <span className="block text-xs font-medium text-[#64748B] dark:text-slate-400">
          {startLabel}
        </span>
        <DatePicker
          ariaLabel={startLabel}
          value={startDate}
          max={endDate || undefined}
          onChange={(nextStart) => onChange({ startDate: nextStart, endDate })}
        />
      </div>
      <div className="space-y-1">
        <span className="block text-xs font-medium text-[#64748B] dark:text-slate-400">
          {endLabel}
        </span>
        <DatePicker
          ariaLabel={endLabel}
          value={endDate}
          min={startDate || undefined}
          onChange={(nextEnd) => onChange({ startDate, endDate: nextEnd })}
        />
      </div>
    </div>
  );
}
