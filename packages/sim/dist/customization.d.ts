export interface HatDef {
    id: string;
    name: string;
    icon: string;
}
export declare const HATS: HatDef[];
export declare const COLORS: string[];
export declare function sanitizeHat(id: unknown): string;
export declare function sanitizeColor(c: unknown, slot?: number): string;
