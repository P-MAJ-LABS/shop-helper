import type { FieldIssue } from '../../shared/storeSchema';
import type { Faq } from '../../shared/types';
import { FieldMessages, messagesFor, TextField } from './fields';

interface FaqFieldsProps {
  faqs: Faq[];
  onChange: (faqs: Faq[]) => void;
  issues: readonly FieldIssue[];
}

/** The FAQ list: a question and its answer, per row. */
export function FaqFields({ faqs, onChange, issues }: FaqFieldsProps) {
  function update(index: number, change: Partial<Faq>) {
    onChange(faqs.map((faq, row) => (row === index ? { ...faq, ...change } : faq)));
  }

  return (
    <fieldset className="group">
      <legend className="group-title">FAQs</legend>
      {faqs.length === 0 && <p className="muted">No FAQs yet.</p>}
      {faqs.map((faq, index) => (
        <div className="row-card" key={index} role="group" aria-label={`FAQ ${index + 1}`}>
          <TextField
            field={`faqs.${index}.question`}
            label={`FAQ ${index + 1} question`}
            value={faq.question}
            onChange={(question) => update(index, { question })}
            issues={issues}
          />
          <TextField
            field={`faqs.${index}.answer`}
            label={`FAQ ${index + 1} answer`}
            value={faq.answer}
            onChange={(answer) => update(index, { answer })}
            issues={issues}
            multiline
          />
          <div className="row-actions">
            <button type="button" className="button button-quiet" onClick={() => onChange(faqs.filter((_, row) => row !== index))}>
              Remove FAQ {index + 1}
            </button>
          </div>
        </div>
      ))}
      <FieldMessages id="faqs-error" messages={messagesFor(issues, 'faqs')} />
      <button type="button" name="addFaq" className="button button-secondary" onClick={() => onChange([...faqs, { question: '', answer: '' }])}>
        Add FAQ
      </button>
    </fieldset>
  );
}
