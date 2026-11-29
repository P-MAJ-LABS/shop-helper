import type { Faq, Product, StoreProfile } from './types';

/** One thing wrong with what the owner entered. */
export interface FieldIssue {
  /** Where it is: `name`, `contact`, `contact.phone`, `products.2.price`, `accentColor`. */
  field: string;
  /** A sentence for the owner that names the field. */
  message: string;
}

/**
 * The most each field may hold: characters for text (a string's `length`, the
 * way an input's `maxlength` counts), entries for lists. The whole store goes
 * into every prompt, so the limits are what keeps an ordinary store readable
 * by a small on-device model. A FAQ question may be as long as a visitor's
 * question (500), so one added from Insights can always be saved as it is.
 */
export const STORE_LIMITS = {
  name: 60,
  description: 300,
  hours: 200,
  phone: 30,
  email: 100,
  address: 200,
  products: 30,
  productName: 60,
  productPrice: 30,
  productDescription: 200,
  faqs: 30,
  faqQuestion: 500,
  faqAnswer: 400,
  policy: 600,
  greeting: 150,
} as const;

/** The dashboard's green; a store's accent until its owner picks another. */
export const DEFAULT_ACCENT_COLOR = '#2E8B57';

/** A store's monthly cloud budget is a whole number from 0 to this; 0 turns cloud answers off. */
export const MAX_MONTHLY_CLOUD_BUDGET = 100_000;

/** `#RRGGBB`, the form a colour picker gives. */
export function isHexColor(value: string): boolean {
  return /^#[0-9a-f]{6}$/i.test(value);
}

/** The profile a store has before its owner fills anything in. It does not pass validation: it has no name and no contact method yet. */
export function emptyStoreProfile(): StoreProfile {
  return {
    name: '',
    description: '',
    hours: '',
    contact: { phone: '', email: '', address: '' },
    products: [],
    faqs: [],
    policies: { shipping: '', returns: '', other: '' },
    accentColor: DEFAULT_ACCENT_COLOR,
    greeting: '',
  };
}

function tooLong(field: string, label: string, value: string, max: number): FieldIssue[] {
  if (value.length <= max) return [];
  return [{ field, message: `${label} is too long: ${value.length} characters, and the limit is ${max}.` }];
}

function tooMany(field: string, label: string, count: number, max: number): FieldIssue[] {
  if (count <= max) return [];
  return [{ field, message: `${label}: there are ${count}, and the limit is ${max}.` }];
}

function productIssues(products: readonly Product[]): FieldIssue[] {
  return [
    ...tooMany('products', 'Products', products.length, STORE_LIMITS.products),
    ...products.flatMap((product, index) => [
      ...tooLong(`products.${index}.name`, `Product ${index + 1} name`, product.name, STORE_LIMITS.productName),
      ...tooLong(`products.${index}.price`, `Product ${index + 1} price`, product.price, STORE_LIMITS.productPrice),
      ...tooLong(
        `products.${index}.description`,
        `Product ${index + 1} description`,
        product.description,
        STORE_LIMITS.productDescription,
      ),
    ]),
  ];
}

function faqIssues(faqs: readonly Faq[]): FieldIssue[] {
  return [
    ...tooMany('faqs', 'FAQs', faqs.length, STORE_LIMITS.faqs),
    ...faqs.flatMap((faq, index) => [
      ...tooLong(`faqs.${index}.question`, `FAQ ${index + 1} question`, faq.question, STORE_LIMITS.faqQuestion),
      ...tooLong(`faqs.${index}.answer`, `FAQ ${index + 1} answer`, faq.answer, STORE_LIMITS.faqAnswer),
    ]),
  ];
}

/**
 * Everything wrong with a store profile, in the order the editor shows the
 * fields; an empty list means it may be saved. A store needs a name and at
 * least one contact method; every text has a limit; the accent is `#RRGGBB`.
 * Rows left blank in a list (a product without a name, a FAQ without an
 * answer) are allowed: the helper skips them.
 */
export function validateStoreProfile(profile: StoreProfile): FieldIssue[] {
  const { contact, policies } = profile;
  const hasContact = [contact.phone, contact.email, contact.address].some((value) => value.trim() !== '');
  return [
    ...(profile.name.trim() === '' ? [{ field: 'name', message: 'Store name is required.' }] : []),
    ...tooLong('name', 'Store name', profile.name, STORE_LIMITS.name),
    ...tooLong('description', 'Short description', profile.description, STORE_LIMITS.description),
    ...tooLong('hours', 'Hours', profile.hours, STORE_LIMITS.hours),
    ...(hasContact
      ? []
      : [{ field: 'contact', message: 'Contact needs at least one of phone, email or address.' }]),
    ...tooLong('contact.phone', 'Phone', contact.phone, STORE_LIMITS.phone),
    ...tooLong('contact.email', 'Email', contact.email, STORE_LIMITS.email),
    ...tooLong('contact.address', 'Address', contact.address, STORE_LIMITS.address),
    ...productIssues(profile.products),
    ...faqIssues(profile.faqs),
    ...tooLong('policies.shipping', 'Shipping policy', policies.shipping, STORE_LIMITS.policy),
    ...tooLong('policies.returns', 'Returns policy', policies.returns, STORE_LIMITS.policy),
    ...tooLong('policies.other', 'Other policies', policies.other, STORE_LIMITS.policy),
    ...(isHexColor(profile.accentColor)
      ? []
      : [{ field: 'accentColor', message: `Accent colour must be a hex colour such as ${DEFAULT_ACCENT_COLOR}.` }]),
    ...tooLong('greeting', 'Greeting', profile.greeting, STORE_LIMITS.greeting),
  ];
}

/** What is wrong with a monthly cloud budget, or an empty list. */
export function validateMonthlyBudget(budget: number): FieldIssue[] {
  if (Number.isInteger(budget) && budget >= 0 && budget <= MAX_MONTHLY_CLOUD_BUDGET) return [];
  return [
    {
      field: 'monthlyCloudBudget',
      message: `Monthly cloud budget must be a whole number from 0 to ${MAX_MONTHLY_CLOUD_BUDGET}.`,
    },
  ];
}
