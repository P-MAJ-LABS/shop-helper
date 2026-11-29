/** Where an answer ran: the visitor's on-device model, cloud Gemini, or no AI at all. */
export type Engine = 'device' | 'cloud' | 'basic';

export const TOPICS = ['hours', 'shipping', 'returns', 'product', 'pricing', 'policy', 'contact', 'other'] as const;
export type Topic = (typeof TOPICS)[number];

export interface Product {
  name: string;
  /** Free text, as the owner writes it: "$39.99", "from $5". */
  price: string;
  description: string;
  inStock: boolean;
}

export interface Faq {
  question: string;
  answer: string;
}

/** Each is optional; a store needs at least one. */
export interface StoreContact {
  phone: string;
  email: string;
  address: string;
}

export interface StorePolicies {
  shipping: string;
  returns: string;
  other: string;
}

/** A store's public info: everything the helper may answer from. */
export interface StoreProfile {
  name: string;
  description: string;
  hours: string;
  contact: StoreContact;
  products: Product[];
  faqs: Faq[];
  policies: StorePolicies;
  accentColor: string;
  greeting: string;
}

/** One message of a visitor's conversation with the helper. */
export interface ChatTurn {
  role: 'visitor' | 'helper';
  text: string;
}

/** What a logged question is tagged with. */
export interface QuestionTags {
  topic: Topic;
  /** Catalog product names the question mentions. */
  products: string[];
  /** A product the visitor wanted that is not in the catalog. */
  missingProduct: string | null;
}
