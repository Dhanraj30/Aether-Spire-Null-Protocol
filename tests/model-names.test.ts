import { describe, expect, it } from 'vitest';
import { boneSlot } from '../src/actors/bonenames';

const cases: Record<string, [string, string, number][]> = {
  mixamo: [['mixamorig:Hips', 'hips', 0], ['mixamorigSpine2', 'spine', 0], ['mixamorig:RightShoulder', 'clav', 1], ['mixamorig:LeftArm', 'arm', -1], ['mixamorig1:RightForeArm', 'fore', 1], ['mixamorig:RightHand', 'hand', 1], ['mixamorig:LeftUpLeg', 'thigh', -1], ['mixamorig:LeftLeg', 'shin', -1], ['mixamorig:LeftToeBase', 'toe', -1]],
  vrm: [['J_Bip_C_Hips', 'hips', 0], ['J_Bip_C_UpperChest', 'spine', 0], ['J_Bip_R_UpperArm', 'arm', 1], ['J_Bip_L_LowerArm', 'fore', -1], ['J_Bip_R_UpperLeg', 'thigh', 1], ['J_Bip_L_LowerLeg', 'shin', -1], ['J_Bip_R_ToeBase', 'toe', 1]],
  blender: [['spine.001', 'spine', 0], ['upper_arm.R', 'arm', 1], ['forearm.L', 'fore', -1], ['thigh.R', 'thigh', 1], ['shin.L', 'shin', -1], ['foot.R', 'foot', 1], ['DEF-hand.L', 'hand', -1]],
  max: [['Bip001 Pelvis', 'hips', 0], ['Bip001 R UpperArm', 'arm', 1], ['Bip001 L Forearm', 'fore', -1], ['Bip001 R Calf', 'shin', 1]],
  generators: [['Hip', 'hips', 0], ['Waist', 'spine', 0], ['L_Clavicle', 'clav', -1], ['R_Upperarm', 'arm', 1], ['R_Calf', 'shin', 1], ['NeckTwist01', 'neck', 0]],
};
describe('bone names', () => {
  for (const [kind, list] of Object.entries(cases)) it(kind, () => { for (const [n, part, side] of list) expect([n, boneSlot(n)]).toEqual([n, { part, side }]); });
  it('ignores fingers, twists and tips', () => { for (const n of ['mixamorig:RightHandThumb1', 'mixamorig:HeadTop_End', 'R_ForearmTwist01', 'J_Sec_Hair1_01', 'Armature', 'Root']) expect([n, boneSlot(n)]).toEqual([n, null]); });
});
