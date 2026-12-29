/**
 * Ground height under a point, for everything that is drawn. The simulation itself is flat: it only knows x and z.
 * Each floor sets its own function while it is loaded.
 */
type Height = (x: number, z: number) => number;
const flat: Height = () => 0;
let now: Height = flat;
export const groundAt: Height = (x, z) => now(x, z);
export function setGround(h?: Height): void { now = h ?? flat; }
