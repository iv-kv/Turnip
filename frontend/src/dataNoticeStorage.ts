// Remembers in the browser that the data notice (DataNotice.tsx) was read.
// We save one "yes" in the browser, so the notice only shows once per browser.
// No email or other personal data is saved.

const STORAGE_KEY = 'turnip.dataNotice.read'

export function hasReadDataNotice(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'yes'
  } catch {
    // The browser blocks storage (e.g. private mode), so we can't know. Show the notice.
    return false
  }
}

export function rememberDataNoticeRead(): void {
  try {
    localStorage.setItem(STORAGE_KEY, 'yes')
  } catch {
    // The browser blocks storage. The notice may show again next time, which is fine.
  }
}
