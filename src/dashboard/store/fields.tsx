import type { FieldIssue } from '../../shared/storeSchema';

/** The messages for one field (`name`, `contact.phone`, `products.2.price`, …). */
export function messagesFor(issues: readonly FieldIssue[], field: string): string[] {
  return issues.filter((issue) => issue.field === field).map((issue) => issue.message);
}

/** The id of the input a field's value is typed into. */
export function inputId(field: string): string {
  return `field-${field.replaceAll('.', '-')}`;
}

/**
 * The form `name` of a field's input: its path, with contact details named plainly
 * (`contact.phone` → `phone`) so every input has one stable, unique name.
 */
export function inputName(field: string): string {
  return field.replace(/^contact\./, '');
}

/** The inline messages under a field, if any. */
export function FieldMessages({ id, messages }: { id: string; messages: string[] }) {
  if (messages.length === 0) return null;
  return (
    <p className="field-error" id={id}>
      {messages.join(' ')}
    </p>
  );
}

interface TextFieldProps {
  /** The field's path, as validation names it. */
  field: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  issues: readonly FieldIssue[];
  multiline?: boolean;
  type?: 'text' | 'email' | 'tel';
  hint?: string;
}

/** A labelled text input with its inline messages. No `maxlength`: an over-long value is named, not cut off. */
export function TextField({ field, label, value, onChange, issues, multiline, type = 'text', hint }: TextFieldProps) {
  const id = inputId(field);
  const messages = messagesFor(issues, field);
  const errorId = `${id}-error`;
  const shared = {
    id,
    name: inputName(field),
    value,
    'aria-invalid': messages.length > 0 || undefined,
    'aria-describedby': messages.length > 0 ? errorId : undefined,
    className: 'input',
  };
  return (
    <div className="field">
      <label htmlFor={id} className="label">
        {label}
      </label>
      {hint && <span className="hint">{hint}</span>}
      {multiline ? (
        <textarea {...shared} rows={3} onChange={(event) => onChange(event.target.value)} />
      ) : (
        <input {...shared} type={type} onChange={(event) => onChange(event.target.value)} />
      )}
      <FieldMessages id={errorId} messages={messages} />
    </div>
  );
}
