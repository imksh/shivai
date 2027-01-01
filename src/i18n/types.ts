import type { en } from "./en";

type RecursiveKeyOf<TObj extends object> = {
  [TKey in keyof TObj & (string | number)]: TObj[TKey] extends object
    ? `${TKey}.${RecursiveKeyOf<TObj[TKey]>}`
    : `${TKey}`;
}[keyof TObj & (string | number)];

export type TxKeyPath = RecursiveKeyOf<typeof en>;

export type TranslationParams = Record<
  string,
  string | number | boolean | null | undefined
>;

export type AppLanguage = "en" | "hi";
