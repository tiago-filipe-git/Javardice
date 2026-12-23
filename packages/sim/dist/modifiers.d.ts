export interface ModifierEffects {
    speedMul: number;
    friction: number;
    shoveMul: number;
    dashMul: number;
    radiusMul: number;
    jumpMul: number;
    bounceRim: boolean;
}
export declare const MODIFIER_POOL: readonly ["low_gravity", "super_knockback", "ice_floor", "turbo_speed", "giant_mode", "mini_mode", "bouncy_rim", "no_dash"];
export type ModifierId = (typeof MODIFIER_POOL)[number];
export declare const MODIFIER_LABELS: Record<string, string>;
export declare function applyModifiers(ids?: string[]): ModifierEffects;
