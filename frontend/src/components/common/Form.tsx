import { thumb } from '@/lib/thumb';
import {
  cloneElement,
  forwardRef,
  isValidElement,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { CalendarDays, ChevronDown, ImagePlus, Search, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/cn';
import { WIDE_SIDE, prepareImage } from '@/lib/image';
import { validateImageFile } from '@/lib/common';

const CONTROL =
  'w-full rounded-control border bg-[var(--bg-surface)] text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors focus:outline-none disabled:cursor-not-allowed disabled:bg-[var(--bg-subtle)] disabled:text-[var(--text-muted)]';

export function controlClass(invalid?: boolean): string {
  return cn(
    CONTROL,
    invalid
      ? 'border-[var(--danger)] focus:border-[var(--danger)] focus:ring-[3px] focus:ring-[color-mix(in_srgb,var(--danger)_18%,transparent)]'
      : // Viền ~3:1 so với nền ô (chuẩn tương phản cho viền ô nhập); đang gõ thì viền chàm + quầng nhạt.
        'border-[color-mix(in_srgb,var(--text-muted)_70%,var(--bg-surface))] hover:border-[color-mix(in_srgb,var(--accent)_60%,transparent)] focus:border-[var(--accent)] focus:ring-[3px] focus:ring-[color-mix(in_srgb,var(--accent)_18%,transparent)]',
  );
}

export interface FieldProps {
  label: string;
  htmlFor?: string;
  required?: boolean;
  error?: string;
  hint?: ReactNode;
  className?: string;
  children: ReactNode;
}

/** Dòng báo lỗi dưới ô trong bảng / hộp thoại; id để ô nhập trỏ tới bằng aria-describedby. */
export function RowError({ id, text, className }: { id?: string; text?: string; className?: string }) {
  return text ? <p id={id} role="alert" className={cn('mt-1 text-[12px] text-[var(--danger)]', className)}>{text}</p> : null;
}

export function Field({ label, htmlFor, required, error, hint, className, children }: FieldProps) {
  // Gắn dòng lỗi / gợi ý vào ô nhập (aria-describedby) để trình đọc màn hình đọc kèm khi vào ô (WCAG 1.3.1, 3.3.2).
  const descId = htmlFor && (error || hint) ? `${htmlFor}-desc` : undefined;
  const control =
    descId && isValidElement<{ 'aria-describedby'?: string }>(children) && !children.props['aria-describedby']
      ? cloneElement(children, { 'aria-describedby': descId })
      : children;
  return (
    <div className={cn('min-w-0', className)}>
      <label
        htmlFor={htmlFor}
        className="mb-1.5 block text-[13px] font-semibold text-[var(--text-primary)]"
      >
        {label}
        {required ? <span className="ml-0.5 text-[var(--danger)]">*</span> : null}
      </label>
      {control}
      {error ? (
        <p id={descId} role="alert" className="mt-1 text-[12px] font-medium text-[var(--danger)]">
          {error}
        </p>
      ) : hint ? (
        <p id={descId} className="mt-1 text-[12px] text-[var(--text-muted)]">{hint}</p>
      ) : null}
    </div>
  );
}

export interface TextInputProps extends InputHTMLAttributes<HTMLInputElement> {
  invalid?: boolean;
}

export const TextInput = forwardRef<HTMLInputElement, TextInputProps>(function TextInput(
  { invalid, className, ...rest },
  ref,
) {
  if (rest.type === 'date') return <DateInput ref={ref} invalid={invalid} className={className} {...rest} />;
  if (rest.type === 'time') return <TimeInput ref={ref} invalid={invalid} className={className} {...rest} />;
  return (
    <input
      ref={ref}
      aria-invalid={invalid || undefined}
      className={cn(controlClass(invalid), 'h-10 px-3', className)}
      {...rest}
    />
  );
});

/* ------------------------------------------------------------------ Ô ngày dd/mm/yyyy (#16) */

const isoToVi = (iso: string) => (/^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '');

/** "dd/mm/yyyy" → "yyyy-mm-dd" nếu là ngày có thật, ngược lại null. */
function viToIso(text: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text);
  if (!m) return null;
  const [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(y, mo - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null;
  return `${m[3]}-${m[2]}-${m[1]}`;
}

/** Gõ số → tự chèn dấu "/" sau ngày và tháng. */
function maskVi(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

/**
 * Ô ngày luôn hiện kiểu Việt Nam dd/mm/yyyy (ô type="date" gốc hiện theo ngôn ngữ trình duyệt — thường là mm/dd/yyyy).
 * Giá trị vào / ra vẫn là "yyyy-mm-dd" như ô gốc: onChange nhận e.target.value, nên chỗ dùng TextInput type="date"
 * không phải sửa. Nút lịch mở bộ chọn ngày gốc của trình duyệt.
 */
const DateInput = forwardRef<HTMLInputElement, TextInputProps>(function DateInput(
  { invalid, className, value, onChange, min, max, disabled, placeholder, type: _type, onBlur, ...rest },
  ref,
) {
  const iso = typeof value === 'string' ? value : '';
  const [text, setText] = useState(isoToVi(iso));
  const picker = useRef<HTMLInputElement>(null);
  // Giá trị đổi từ ngoài (chọn trên lịch, nút "Hôm nay", xóa lọc…) → hiện lại.
  useEffect(() => setText(isoToVi(iso)), [iso]);

  const emit = (next: string) => {
    if (next === iso) return;
    onChange?.({ target: { value: next }, currentTarget: { value: next } } as unknown as ChangeEvent<HTMLInputElement>);
  };
  const inRange = (v: string) => (!min || v >= String(min)) && (!max || v <= String(max));

  return (
    <div className={cn('relative', className)}>
      <input
        ref={ref}
        {...rest}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        maxLength={10}
        disabled={disabled}
        placeholder={placeholder ?? 'dd/mm/yyyy'}
        aria-invalid={invalid || undefined}
        className={cn(controlClass(invalid), 'h-10 pl-3 pr-10 font-mono tabular-nums')}
        value={text}
        onChange={(e) => {
          const next = maskVi(e.target.value);
          setText(next);
          if (next === '') emit('');
          const parsed = viToIso(next);
          if (parsed && inRange(parsed)) emit(parsed);
        }}
        onBlur={(e) => {
          // Gõ dở / ngày không có thật / ngoài khoảng cho phép → trả về giá trị đang dùng.
          const parsed = viToIso(text);
          if (text !== '' && (!parsed || !inRange(parsed))) setText(isoToVi(iso));
          onBlur?.(e);
        }}
      />
      <button
        type="button"
        tabIndex={-1}
        disabled={disabled}
        aria-label="Mở lịch chọn ngày"
        onClick={() => {
          const el = picker.current;
          if (!el) return;
          try {
            el.showPicker();
          } catch {
            el.focus();
          }
        }}
        className="absolute right-1 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] disabled:opacity-50"
      >
        <CalendarDays size={16} />
      </button>
      <input
        ref={picker}
        type="date"
        tabIndex={-1}
        aria-hidden
        value={iso}
        min={min}
        max={max}
        disabled={disabled}
        onChange={(e) => emit(e.target.value)}
        className="pointer-events-none absolute bottom-0 right-0 h-0 w-0 opacity-0"
      />
    </div>
  );
});

/* ------------------------------------------------------------------ Ô giờ 24h hh:mm (09/12/2026) */

/** Gõ số → tự chèn dấu ":" sau giờ. */
function maskTime(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 4);
  return digits.length <= 2 ? digits : `${digits.slice(0, 2)}:${digits.slice(2)}`;
}

/** "hh:mm" (giờ 0–23, phút 0–59) → giữ nguyên, ngược lại null. */
const validTime = (text: string) => {
  const m = /^(\d{2}):(\d{2})$/.exec(text);
  return m && Number(m[1]) < 24 && Number(m[2]) < 60 ? text : null;
};

/** Lúc rời ô: "9" → "09:00", "930" → "09:30"; làm tròn theo bước (giây) nếu có. */
function finishTime(text: string, stepSec?: number): string | null {
  const digits = text.replace(/\D/g, '');
  const padded = digits.length <= 2 ? `${digits.padStart(2, '0')}00` : digits.length === 3 ? `0${digits}` : digits;
  const t = validTime(`${padded.slice(0, 2)}:${padded.slice(2, 4)}`);
  if (!t || !stepSec || stepSec < 60) return t;
  const step = Math.round(stepSec / 60);
  const total = Math.min(Math.round((Number(t.slice(0, 2)) * 60 + Number(t.slice(3))) / step) * step, 23 * 60 + 59);
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

/**
 * Ô giờ luôn hiện 24 giờ "22:00" (ô type="time" gốc hiện theo ngôn ngữ máy — máy tiếng Anh ra "10:00 PM" và hay bị cắt chữ).
 * Giá trị vào / ra vẫn là "hh:mm" như ô gốc, nên chỗ dùng TextInput type="time" không phải sửa.
 */
const TimeInput = forwardRef<HTMLInputElement, TextInputProps>(function TimeInput(
  { invalid, className, value, onChange, step, placeholder, type: _type, onBlur, ...rest },
  ref,
) {
  const current = typeof value === 'string' ? value.slice(0, 5) : '';
  const [text, setText] = useState(current);
  useEffect(() => setText(current), [current]);
  const stepSec = step ? Number(step) : undefined;
  const emit = (next: string) => {
    if (next === current) return;
    onChange?.({ target: { value: next }, currentTarget: { value: next } } as unknown as ChangeEvent<HTMLInputElement>);
  };
  return (
    <input
      ref={ref}
      {...rest}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      maxLength={5}
      placeholder={placeholder ?? 'hh:mm'}
      aria-invalid={invalid || undefined}
      className={cn(controlClass(invalid), 'h-10 px-3 font-mono tabular-nums', className)}
      value={text}
      onChange={(e) => {
        const next = maskTime(e.target.value);
        setText(next);
        if (next === '') emit('');
        const t = validTime(next);
        if (t && finishTime(t, stepSec) === t) emit(t);
      }}
      onBlur={(e) => {
        // Gõ dở → tự điền cho đủ ("9" → 09:00); không hợp lệ → trả về giờ đang dùng.
        if (text !== '') {
          const t = finishTime(text, stepSec);
          if (t) { setText(t); emit(t); } else setText(current);
        }
        onBlur?.(e);
      }}
    />
  );
});

export interface TextAreaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  invalid?: boolean;
}

export const TextArea = forwardRef<HTMLTextAreaElement, TextAreaProps>(function TextArea(
  { invalid, className, rows = 3, ...rest },
  ref,
) {
  return (
    <textarea
      ref={ref}
      rows={rows}
      aria-invalid={invalid || undefined}
      className={cn(controlClass(invalid), 'resize-y px-3 py-2 leading-6', className)}
      {...rest}
    />
  );
});

export interface SelectInputProps extends SelectHTMLAttributes<HTMLSelectElement> {
  invalid?: boolean;
  /** `group`: các lựa chọn liền nhau cùng nhóm được gom dưới một tiêu đề (optgroup). */
  options: { value: string; label: string; disabled?: boolean; group?: string }[];
  placeholder?: string;
}

type SelectOption = SelectInputProps['options'][number];

function renderOptions(options: SelectOption[]) {
  const item = (o: SelectOption) => (
    <option key={o.value} value={o.value} disabled={o.disabled}>
      {o.label}
    </option>
  );
  if (!options.some((o) => o.group)) return options.map(item);
  const groups: { name: string; list: SelectOption[] }[] = [];
  for (const o of options) {
    const name = o.group ?? '';
    const last = groups[groups.length - 1];
    if (last && last.name === name) last.list.push(o);
    else groups.push({ name, list: [o] });
  }
  return groups.map((g, i) =>
    g.name ? (
      <optgroup key={`${g.name}-${i}`} label={g.name}>
        {g.list.map(item)}
      </optgroup>
    ) : (
      g.list.map(item)
    ),
  );
}

export const SelectInput = forwardRef<HTMLSelectElement, SelectInputProps>(function SelectInput(
  { invalid, className, options, placeholder, ...rest },
  ref,
) {
  return (
    <div className={cn('relative', className)}>
      <select
        ref={ref}
        aria-invalid={invalid || undefined}
        className={cn(controlClass(invalid), 'h-10 appearance-none pl-3 pr-9')}
        {...rest}
      >
        {placeholder !== undefined ? <option value="">{placeholder}</option> : null}
        {renderOptions(options)}
      </select>
      <ChevronDown
        size={15}
        aria-hidden
        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
      />
    </div>
  );
});

export interface SearchInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  ariaLabel?: string;
}

export function SearchInput({ value, onChange, placeholder, className, ariaLabel }: SearchInputProps) {
  return (
    <div className={cn('relative min-w-0', className)}>
      <Search
        size={15}
        aria-hidden
        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
      />
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel ?? placeholder}
        className={cn(controlClass(false), 'h-10 pl-9 pr-8')}
      />
      {value ? (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label="Xóa từ khóa"
          className="absolute right-2 top-1/2 grid h-6 w-6 -translate-y-1/2 place-items-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
        >
          <X size={13} />
        </button>
      ) : null}
    </div>
  );
}

export interface ToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  disabled?: boolean;
  id?: string;
}

/** Công tắc bật/tắt gọn, dùng chung token màu của hệ thống. */
export function Toggle({ checked, onChange, label, disabled, id }: ToggleProps) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-150 disabled:opacity-50',
        checked ? 'bg-[var(--accent)]' : 'bg-[var(--border-strong)]',
      )}
    >
      <span
        className={cn(
          'inline-block h-5 w-5 rounded-full bg-white shadow-soft transition-transform duration-150',
          checked ? 'translate-x-[22px]' : 'translate-x-0.5',
        )}
      />
    </button>
  );
}

export interface ToggleRowProps extends ToggleProps {
  title: string;
  description?: string;
}

export function ToggleRow({ title, description, ...toggle }: ToggleRowProps) {
  return (
    <div className="flex items-start justify-between gap-4 rounded-item border border-[var(--border)] px-4 py-3">
      <div className="min-w-0">
        <p className="text-[14px] font-semibold text-[var(--text-primary)]">{title}</p>
        {description ? (
          <p className="mt-0.5 text-[12.5px] leading-5 text-[var(--text-muted)]">{description}</p>
        ) : null}
      </div>
      <Toggle {...toggle} label={toggle.label ?? title} />
    </div>
  );
}

export interface ChipSelectProps {
  options: string[];
  value: string[];
  onChange: (value: string[]) => void;
  ariaLabel: string;
}

/** Chọn nhiều giá trị dạng chip (dị nguyên, thẻ AI...). */
export function ChipSelect({ options, value, onChange, ariaLabel }: ChipSelectProps) {
  return (
    <div role="group" aria-label={ariaLabel} className="flex flex-wrap gap-1.5">
      {options.map((option) => {
        const selected = value.includes(option);
        return (
          <button
            key={option}
            type="button"
            aria-pressed={selected}
            onClick={() =>
              onChange(selected ? value.filter((v) => v !== option) : [...value, option])
            }
            className={cn(
              'rounded-pill border px-3 py-1 text-[12.5px] font-medium transition-colors',
              selected
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'border-[var(--border-strong)] text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)]',
            )}
          >
            {option}
          </button>
        );
      })}
    </div>
  );
}

export interface ImageUploadProps {
  value: string | null;
  onChange: (value: string | null) => void;
  error?: string;
  onError?: (message: string) => void;
  aspect?: 'square' | 'wide';
  label?: string;
  /** Ảnh toàn khổ website: nhận file gốc tới 15 MB, thu nhỏ còn cạnh dài 2400px (vẫn ≤ 2 MB khi gửi). */
  large?: boolean;
}

/** Chọn ảnh JPG/PNG/WebP ≤ 2MB, xem trước ngay (mock upload bằng data URL). */
export function ImageUpload({
  value,
  onChange,
  error,
  onError,
  aspect = 'square',
  label = 'Chọn ảnh',
  large,
}: ImageUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    const problem = large
      ? (validateImageFile(file)?.startsWith('Chỉ') ? validateImageFile(file) : file.size > 15 * 1024 * 1024 ? 'Ảnh tối đa 15 MB' : null)
      : validateImageFile(file);
    if (problem) {
      if (onError) onError(problem);
      else toast.error(problem);
      return;
    }
    try {
      onChange(await prepareImage(file, large ? WIDE_SIDE : undefined));
    } catch {
      const message = 'Không đọc được ảnh, file có thể bị hỏng. Vui lòng chọn ảnh khác';
      if (onError) onError(message);
      else toast.error(message);
    }
  };

  return (
    <div>
      <div
        className={cn(
          'relative overflow-hidden rounded-item border border-dashed bg-[var(--bg-subtle)]',
          error ? 'border-[var(--danger)]' : 'border-[var(--border-strong)]',
          aspect === 'square' ? 'w-full max-w-[220px]' : 'w-full',
        )}
        style={{ aspectRatio: aspect === 'square' ? '1 / 1' : '16 / 9' }}
      >
        {value ? (
          <>
            <img src={thumb(value, aspect === 'square' ? 480 : 960)} alt="Ảnh xem trước" className="h-full w-full object-cover" />
            <button
              type="button"
              onClick={() => onChange(null)}
              aria-label="Gỡ ảnh"
              className="absolute right-2 top-2 grid h-8 w-8 place-items-center rounded-full bg-black/55 text-white hover:bg-black/70"
            >
              <Trash2 size={14} />
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="flex h-full w-full flex-col items-center justify-center gap-1.5 text-[var(--text-muted)] hover:text-[var(--accent)]"
          >
            <ImagePlus size={22} strokeWidth={1.6} />
            <span className="text-[12.5px] font-semibold">{label}</span>
            <span className="px-2 text-center text-[12px] leading-4">JPG, PNG, WebP · tối đa {large ? '15' : '2'} MB</span>
          </button>
        )}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => {
          void handleFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      {value ? (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="mt-2 text-[12.5px] font-semibold text-[var(--accent)] hover:underline"
        >
          Đổi ảnh khác
        </button>
      ) : null}
      {error ? <p className="mt-1 text-[12px] font-medium text-[var(--danger)]">{error}</p> : null}
    </div>
  );
}
