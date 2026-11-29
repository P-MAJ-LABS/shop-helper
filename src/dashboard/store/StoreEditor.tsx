import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { Store } from '../../data/storeDocument';
import { isHexColor, validateStoreProfile, type FieldIssue } from '../../shared/storeSchema';
import type { StoreProfile } from '../../shared/types';
import { reasonOf } from '../auth/services';
import { FaqFields } from './FaqFields';
import { FieldMessages, inputId, messagesFor, TextField } from './fields';
import { ProductsFields } from './ProductsFields';
import { SaveBar, type SaveStatus } from './SaveBar';

interface StoreEditorProps {
  store: Store;
  /** A question to add as a new FAQ (Insights' "Add as FAQ"), or null. */
  faqQuestion: string | null;
  /** Called once the FAQ for `faqQuestion` is in the form. */
  onFaqAdded: () => void;
  save: (profile: StoreProfile) => Promise<void>;
  onSaved: (profile: StoreProfile) => void;
  /** Told whenever the form starts or stops differing from what was last saved. */
  onDirtyChange: (dirty: boolean) => void;
  /** The owner clicked away with unsaved changes: show "Save and continue" / "Leave without saving". */
  leaving: boolean;
  /** Goes where the owner was headed. */
  onLeave: () => void;
}

function withFaq(profile: StoreProfile, question: string | null): StoreProfile {
  return question ? { ...profile, faqs: [...profile.faqs, { question, answer: '' }] } : profile;
}

/** The Store editor: every field of the store's public info, checked before anything is saved. */
export function StoreEditor({ store, faqQuestion, onFaqAdded, save, onSaved, onDirtyChange, leaving, onLeave }: StoreEditorProps) {
  const [draft, setDraft] = useState<StoreProfile>(() => withFaq(store.profile, faqQuestion));
  const [lastSaved, setLastSaved] = useState<StoreProfile>(store.profile);
  const [issues, setIssues] = useState<FieldIssue[]>([]);
  const [status, setStatus] = useState<SaveStatus>({ kind: 'idle' });
  const addedFaq = useRef(faqQuestion);
  // onFaqAdded rewrites the hash, so it runs once per question, not on every render: a later
  // render (say, while "Save and continue" navigates away) must not put the Store hash back.
  const reportedFaq = useRef<string | null>(null);
  const dirty = JSON.stringify(draft) !== JSON.stringify(lastSaved);

  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);

  useEffect(() => {
    if (faqQuestion === null || reportedFaq.current === faqQuestion) return;
    reportedFaq.current = faqQuestion;
    if (addedFaq.current !== faqQuestion) {
      addedFaq.current = faqQuestion;
      setDraft((current) => withFaq(current, faqQuestion));
    }
    onFaqAdded();
  }, [faqQuestion, onFaqAdded]);

  function change(next: Partial<StoreProfile>) {
    setDraft((current) => ({ ...current, ...next }));
    if (status.kind !== 'saving') setStatus({ kind: 'idle' });
  }

  /** Checks and saves the form as it is now; true when it was saved. */
  async function saveDraft(): Promise<boolean> {
    const saving = draft;
    const found = validateStoreProfile(saving);
    setIssues(found);
    if (found.length > 0) {
      setStatus({ kind: 'idle' });
      return false;
    }
    setStatus({ kind: 'saving' });
    try {
      await save(saving);
      setLastSaved(saving);
      setStatus({ kind: 'saved' });
      onSaved(saving);
      return true;
    } catch (error) {
      setStatus({ kind: 'failed', message: `Nothing was saved. Please try again. (${reasonOf(error)})` });
      return false;
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void saveDraft();
  }

  async function saveAndContinue() {
    if (await saveDraft()) onLeave();
  }

  const field = { issues };
  const { contact, policies } = draft;
  return (
    <form className="card panel editor" onSubmit={submit} noValidate aria-labelledby="store-title">
      <h1 id="store-title" className="page-title">
        Store info
      </h1>
      <p className="muted">Your helper answers visitors only from what you write here.</p>
      {issues.length > 0 && (
        <div className="issue-summary" role="alert">
          <p>Please fix these, then save again. Nothing was saved.</p>
          <ul>
            {issues.map((issue) => (
              <li key={`${issue.field}:${issue.message}`}>{issue.message}</li>
            ))}
          </ul>
        </div>
      )}

      <fieldset className="group">
        <legend className="group-title">About your store</legend>
        <TextField field="name" label="Store name" value={draft.name} onChange={(name) => change({ name })} {...field} />
        <TextField
          field="description"
          label="Short description"
          value={draft.description}
          onChange={(description) => change({ description })}
          multiline
          {...field}
        />
        <TextField field="hours" label="Hours" value={draft.hours} onChange={(hours) => change({ hours })} hint="e.g. Mon–Sat 9am–7pm" {...field} />
        <TextField field="greeting" label="Greeting" value={draft.greeting} onChange={(greeting) => change({ greeting })} hint="The first thing your helper says" {...field} />
      </fieldset>

      <fieldset className="group">
        <legend className="group-title">Contact</legend>
        <p className="hint">At least one of phone, email or address.</p>
        <FieldMessages id="contact-error" messages={messagesFor(issues, 'contact')} />
        <TextField field="contact.phone" label="Phone" type="tel" value={contact.phone} onChange={(phone) => change({ contact: { ...contact, phone } })} {...field} />
        <TextField field="contact.email" label="Email" type="email" value={contact.email} onChange={(email) => change({ contact: { ...contact, email } })} {...field} />
        <TextField field="contact.address" label="Address" value={contact.address} onChange={(address) => change({ contact: { ...contact, address } })} {...field} />
      </fieldset>

      <ProductsFields products={draft.products} onChange={(products) => change({ products })} {...field} />
      <FaqFields faqs={draft.faqs} onChange={(faqs) => change({ faqs })} {...field} />

      <fieldset className="group">
        <legend className="group-title">Policies</legend>
        <TextField field="policies.shipping" label="Shipping policy" value={policies.shipping} onChange={(shipping) => change({ policies: { ...policies, shipping } })} multiline {...field} />
        <TextField field="policies.returns" label="Returns policy" value={policies.returns} onChange={(returns) => change({ policies: { ...policies, returns } })} multiline {...field} />
        <TextField field="policies.other" label="Other policies" value={policies.other} onChange={(other) => change({ policies: { ...policies, other } })} multiline {...field} />
      </fieldset>

      <fieldset className="group">
        <legend className="group-title">Look</legend>
        <div className="accent-row">
          <TextField field="accentColor" label="Accent colour" value={draft.accentColor} onChange={(accentColor) => change({ accentColor })} hint="A hex colour such as #2E8B57" {...field} />
          <label className="swatch-label" htmlFor={`${inputId('accentColor')}-picker`}>
            Pick accent colour
            <input
              id={`${inputId('accentColor')}-picker`}
              name="accentColorPicker"
              type="color"
              className="swatch"
              value={isHexColor(draft.accentColor) ? draft.accentColor.toLowerCase() : '#2e8b57'}
              onChange={(event) => change({ accentColor: event.target.value.toUpperCase() })}
            />
          </label>
        </div>
      </fieldset>

      <SaveBar status={status} dirty={dirty} leaving={leaving} onSaveAndContinue={() => void saveAndContinue()} onLeave={onLeave} />
    </form>
  );
}
