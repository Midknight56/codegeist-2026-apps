// A binary of tens of megabytes is read as text a piece at a time, so it is never held twice as one long string.
import { textSignals, type TextSignals } from './signals';
import { findKits, type Kit } from './kits';

const PIECE = 4 * 1024 * 1024;
const OVERLAP = 256; // longer than any name looked for, so one that lies across two pieces is still found

export function emptySignals(): TextSignals {
  return textSignals('');
}

export function mergeSignals(a: TextSignals, b: TextSignals): TextSignals {
  const both = (x: string[], y: string[]) => [...new Set([...x, ...y])];
  return {
    signIn: a.signIn || b.signIn, thirdPartyLogin: a.thirdPartyLogin || b.thirdPartyLogin, appleLogin: a.appleLogin || b.appleLogin,
    createAccount: a.createAccount || b.createAccount, deleteAccount: a.deleteAccount || b.deleteAccount, termsLink: a.termsLink || b.termsLink,
    privacyLink: a.privacyLink || b.privacyLink, apis: both(a.apis, b.apis), permissionApis: both(a.permissionApis, b.permissionApis),
  };
}

export function mergeKits(a: Kit[], b: Kit[]): Kit[] {
  return [...a, ...b.filter((k) => !a.some((x) => x.vendor === k.vendor))];
}

export function scanBytes(bytes: Uint8Array, piece = PIECE): { signals: TextSignals; kits: Kit[] } {
  const decoder = new TextDecoder('latin1');
  let signals = emptySignals();
  let kits: Kit[] = [];
  for (let at = 0; at < bytes.length; at += piece) {
    const text = decoder.decode(bytes.subarray(Math.max(0, at - OVERLAP), at + piece));
    signals = mergeSignals(signals, textSignals(text));
    kits = mergeKits(kits, findKits(text));
  }
  return { signals, kits };
}
