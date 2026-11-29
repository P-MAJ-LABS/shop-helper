import type { StoreContact, StorePolicies, StoreProfile } from '../shared/types';

/** A store as the app uses it. */
export interface Store {
  /** The Firestore-generated ID the embed snippet carries. */
  id: string;
  /** The Firebase Auth uid of its owner. */
  ownerUid: string;
  profile: StoreProfile;
  /** Cloud answers allowed per UTC month; 0 turns cloud answers off. */
  monthlyCloudBudget: number;
}

/**
 * A store profile as Firestore holds it. Products and FAQs are one list per
 * field instead of a list of rows: `products.name[3]` is the name of the
 * fourth product. Firestore rules have no loops and refuse a request after
 * 1000 expressions, so 30 rows can never be checked one by one, while a whole
 * list of texts can be checked at once (`textList` in firestore.rules).
 */
export interface StoredProfile {
  name: string;
  description: string;
  hours: string;
  contact: StoreContact;
  products: { name: string[]; price: string[]; description: string[]; inStock: boolean[] };
  faqs: { question: string[]; answer: string[] };
  policies: StorePolicies;
  accentColor: string;
  greeting: string;
}

/** A store document as it is read back. */
export interface StoredStore extends StoredProfile {
  ownerUid: string;
  monthlyCloudBudget: number;
}

/**
 * The rules join a list on U+0001 to check it, so a text in a list can never
 * hold that character. It is an invisible control character nothing types, so
 * it is dropped rather than refused.
 */
function listText(value: string): string {
  return value.replaceAll('\u0001', '');
}

/** The profile in the shape Firestore holds, with exactly the fields the rules allow. */
export function toStoredProfile(profile: StoreProfile): StoredProfile {
  const { contact, policies, products, faqs } = profile;
  return {
    name: profile.name,
    description: profile.description,
    hours: profile.hours,
    contact: { phone: contact.phone, email: contact.email, address: contact.address },
    products: {
      name: products.map((product) => listText(product.name)),
      price: products.map((product) => listText(product.price)),
      description: products.map((product) => listText(product.description)),
      inStock: products.map((product) => product.inStock),
    },
    faqs: {
      question: faqs.map((faq) => listText(faq.question)),
      answer: faqs.map((faq) => listText(faq.answer)),
    },
    policies: { shipping: policies.shipping, returns: policies.returns, other: policies.other },
    accentColor: profile.accentColor,
    greeting: profile.greeting,
  };
}

/** A store document, read into the shape the app uses. */
export function fromStoredStore(id: string, stored: StoredStore): Store {
  const { products, faqs } = stored;
  return {
    id,
    ownerUid: stored.ownerUid,
    monthlyCloudBudget: stored.monthlyCloudBudget,
    profile: {
      name: stored.name,
      description: stored.description,
      hours: stored.hours,
      contact: stored.contact,
      products: products.name.map((name, row) => ({
        name,
        price: products.price[row],
        description: products.description[row],
        inStock: products.inStock[row],
      })),
      faqs: faqs.question.map((question, row) => ({ question, answer: faqs.answer[row] })),
      policies: stored.policies,
      accentColor: stored.accentColor,
      greeting: stored.greeting,
    },
  };
}
