/**
 * The bridge from the capability router to whatever frees local model memory.
 *
 * The router must not import activeModelService: that closes a dependency cycle through
 * engines → providers → activeModelService. So the release is a function the app wires once
 * at boot, and the router only calls it.
 */

type ReleaseLocalTextModel = () => Promise<void>;

let release: ReleaseLocalTextModel | null = null;

/** Register (or clear) what frees the local text model's RAM. */
export function setLocalTextModelRelease(fn: ReleaseLocalTextModel | null): void {
  release = fn;
}

/** Free the local text model, keeping its selection. A no-op when nothing is wired. */
export async function releaseLocalTextModel(): Promise<void> {
  if (!release) return;
  await release();
}

/** True when a release was wired (the app booted the bridge). */
export function hasLocalTextModelRelease(): boolean {
  return release !== null;
}
