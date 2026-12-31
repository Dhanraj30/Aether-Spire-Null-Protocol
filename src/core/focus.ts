import { Vector3 } from '@babylonjs/core';
import type { Camera } from '@babylonjs/core';

const at = new Vector3(); let held = false;
/** The far lens of the diorama view sees the place around the player, not the place it hangs over. */
export function holdFocus(on: boolean, x = 0, y = 0, z = 0): void { held = on; if (on) at.set(x, y, z); }
/** Where the viewer is, for everything that comes and goes with distance: grass, detail, places, their light. Billboards need the true camera. */
export const focusOf = (cam: Camera): Vector3 => (held ? at : cam.globalPosition);
