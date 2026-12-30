import { diagnosticsMessages } from "./diagnostics";
import { coreMessages } from "./core";
import { orderMessages } from "./orders";
import { operationsMessages } from "./operations";
import { catalogMessages } from "./catalog";
import { legalMessages } from "./legal";
import { homeMessages } from "./home";
import { overviewMessages } from "./overview";
import { systemMessages } from "./system";
import { authMessages } from "./auth";
import { nativeLibraryMessages } from "./native-library";
import { behaviorMessages } from "./behavior";
import { bindingMessages } from "./binding";
import { bindingDetailMessages } from "./binding-detail";
import { localizedContentMessages } from "./localized-content";
import { parseLocale } from "../locales";
export const adminMessages = {
  ...coreMessages,
  ...localizedContentMessages,
  ...diagnosticsMessages,
  ...orderMessages,
  ...operationsMessages,
  ...catalogMessages,
  ...homeMessages,
  ...legalMessages,
  ...overviewMessages,
  ...systemMessages,
  ...authMessages,
  ...nativeLibraryMessages,
  ...behaviorMessages,
  ...bindingMessages,
  ...bindingDetailMessages,
};
export type AdminKey = keyof typeof adminMessages;
export function createAdminT(locale: string) {
  const index = { "zh-CN": 0, "zh-TW": 1, en: 2, ar: 3 }[parseLocale(locale)];
  return (key: AdminKey, params?: Readonly<Record<string, string | number>>): string => {
    const value = adminMessages[key][index];
    return params
      ? value.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, name: string) =>
          Object.hasOwn(params, name) ? String(params[name]) : match,
        )
      : value;
  };
}
