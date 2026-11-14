import fs from 'node:fs';
import path from 'node:path';

const DATA_DIR = path.join(process.cwd(), 'data');

export type FeedbackItem = {
  id: string;
  category: string;
  content: string;
  status: 'new' | 'resolved';
  createdAt: string;
  shots?: string[];
};

export type SupportMessage = {
  id: string;
  role: 'user' | 'admin';
  text: string;
  createdAt: string;
  read: boolean;
};

export type ComplaintItem = {
  id: string;
  target: string;
  reason: string;
  status: 'new' | 'resolved';
  createdAt: string;
};

export type Account = {
  id: string;
  name: string;
  email: string;
  password: string;
  avatar: string;
  credits: number;
  plan: string;
  isAdmin: boolean;
  createdAt: string;
};

/**
 * Process-local store for the write-side endpoints.
 *
 * The replica has no database (the original's schema is server-side and was not
 * observable), so the mutable endpoints keep their state in memory for the life
 * of the server process and seed themselves from the captured fixtures. Reads of
 * the captured account still come from data/session.json.
 */
export type ApiKeyRecord = {
  id: string;
  name: string;
  masked: string;
  status: 'active' | 'revoked';
  createdAt: string;
  lastUsed: string;
  todayUses: number;
};

type Store = {
  accounts: Map<string, Account>;
  codes: Map<string, string>;
  magicLinks: Map<string, string>;
  feedback: FeedbackItem[];
  support: SupportMessage[];
  complaints: ComplaintItem[];
  readKeys: string[];
  /** keys created through the 接入 page form (the shipped ones stay in the page capture) */
  apiKeys: ApiKeyRecord[];
};

declare global {
   
  var __wangpaiStore: Store | undefined;
}

function seed(): Store {
  let session: { user?: Partial<Account> } = {};
  try {
    session = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'session.json'), 'utf8'));
  } catch {
    /* ignore */
  }
  const u = session.user ?? {};
  const accounts = new Map<string, Account>();
  if (u.email) {
    accounts.set(String(u.email), {
      id: String(u.id ?? 'cmq1wz9g40047ioyvv9nuuinv'),
      name: String(u.name ?? 'Aa4453287'),
      email: String(u.email),
      // any password is accepted by the stub; the value below matches the
      // shipped demo credential so the sign-in form has a working example
      password: 'wangpai-demo',
      avatar: String(u.avatar ?? '/avatars/defaults/2.png'),
      credits: Number(u.credits ?? 5626),
      plan: String(u.plan ?? 'free'),
      isAdmin: Boolean(u.isAdmin),
      createdAt: String(u.createdAt ?? new Date().toISOString()),
    });
  }
  return {
    accounts,
    codes: new Map(),
    magicLinks: new Map(),
    feedback: [],
    support: [],
    complaints: [],
    readKeys: [],
    apiKeys: [],
  };
}

export function store(): Store {
  if (!globalThis.__wangpaiStore) globalThis.__wangpaiStore = seed();
  return globalThis.__wangpaiStore;
}

export function makeId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;
}
