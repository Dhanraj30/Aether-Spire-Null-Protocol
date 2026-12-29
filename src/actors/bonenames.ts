export type Part = 'hips' | 'spine' | 'neck' | 'head' | 'clav' | 'arm' | 'fore' | 'hand' | 'thigh' | 'shin' | 'foot' | 'toe';
const NAMES: [Part, RegExp][] = [
  ['hips', /^(hips?|pelvis)$/], ['spine', /^(spine\d*|chest|upperchest|waist|torso)$/], ['neck', /^neck(twist)?0?1?$/], ['head', /^head$/],
  ['clav', /^(shoulder|clavicle|collar(bone)?)$/], ['arm', /^(upperarm|arm)$/], ['fore', /^(forearm|lowerarm)$/], ['hand', /^(hand|wrist)$/],
  ['thigh', /^(upleg|upperleg|thigh|hip)$/], ['shin', /^(leg|lowerleg|calf|shin|knee)$/], ['foot', /^(foot|ankle)$/], ['toe', /^(toe|toes|toebase|ball)$/],
];
const SIDED = new Set<Part>(['clav', 'arm', 'fore', 'hand', 'thigh', 'shin', 'foot', 'toe']);
/** Recognises Mixamo, VRM, Blender, 3ds Max and the common generator naming schemes. */
export function boneSlot(name: string): { part: Part; side: 0 | 1 | -1 } | null {
  let n = name.replace(/^.*:/, '').replace(/^mixamorig\d*_?/i, '').replace(/^(J_Bip_|Bip\d+[ _]?|CC_Base_|DEF-|ORG-)/i, '').replace(/^C_/, ''), side: 0 | 1 | -1 = 0;
  const m = /^(right|left)|^([rl])[_\-. ]|(right|left)$|[_\-. ]([rl])$/i.exec(n);
  if (m) { side = (m[1] ?? m[2] ?? m[3] ?? m[4])[0].toLowerCase() === 'r' ? 1 : -1; n = n.replace(m[0], ''); }
  n = n.toLowerCase().replace(/[^a-z0-9]/g, '');
  for (const [part, re] of NAMES) if (SIDED.has(part) === (side !== 0) && re.test(n)) return { part, side };
  return null;
}
