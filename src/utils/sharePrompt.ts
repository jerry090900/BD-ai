import { openStoreListing, ratingStore } from './ratingStore';

// Star button (Settings) points at the mobile repo specifically.
const GITHUB_URL = 'https://github.com/jerry090900/BD-ai';
// Community links (Settings "Stay in the loop" card + About screen). Single source of truth.
const FOLLOW_X_URL = 'https://x.com/jerry090900';

/**
 * Open the review page of the store that installed the app (see ratingStore): a rating only counts
 * on that store. Only ever runs from the person's own tap - BD asks for no rating on its own.
 */
export async function rateOnStore(): Promise<void> {
  await openStoreListing(await ratingStore());
}

export { GITHUB_URL, FOLLOW_X_URL };

export type ShareVariant = 'text' | 'image';

/** Kept for callers and tests; nothing is asked any more. */
export function resetSharePromptSession(): void {}

/** A turn that did not work: kept so callers need no change; nothing is asked any more. */
export function noteTurnNotGood(): void {}

/**
 * A reply or image that worked.
 *
 * The in-app rating ask was removed: BD never shows a Play Store rating pop-up. This stays a no-op
 * (instead of being deleted) so every generation path keeps its call, and nothing is ever emitted.
 */
export function maybeScheduleSharePrompt(_opts: {
  variant: ShareVariant;
  hasEngaged: boolean;
  delayMs: number;
}): void {}
type SharePromptListener = (variant: ShareVariant) => void;

const listeners = new Set<SharePromptListener>();

export function subscribeSharePrompt(
  listener: SharePromptListener,
): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function emitSharePrompt(variant: ShareVariant): void {
  listeners.forEach(l => l(variant));
}
