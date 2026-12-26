import { browser } from "webextension-polyfill-ts"

export const browserStorage = {
  set: (key: string, value: unknown): Promise<void> =>
    browser.storage.local.set({ [key]: value }),
  get: async <T = any>(key: string): Promise<T | undefined> =>
    (await browser.storage.local.get([key]))[key],
  remove: (key: string): Promise<void> =>
    browser.storage.local.remove([key]),
}
