// Turnip QR codes hold a link to the app: https://<app>/scan/<code>.
// Scanned in the app, the code is read from the link; opened from the phone's
// own camera app, the browser lands on /scan/<code> and the app starts there.

const scanPath = /^\/scan\/([A-Za-z0-9_-]{16,64})\/?$/

/** The spot code from a path like "/scan/<code>", or null. */
export function spotCodeFromPath(pathname: string): string | null {
  return pathname.match(scanPath)?.[1] ?? null
}

/** The spot code from the text of a scanned QR code, or null if it isn't a Turnip link. */
export function spotCodeFromQr(text: string): string | null {
  try {
    return spotCodeFromPath(new URL(text.trim()).pathname)
  } catch {
    return null
  }
}
