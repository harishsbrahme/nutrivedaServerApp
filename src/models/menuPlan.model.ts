export const PLAN_SHIFTS = ["lunch", "dinner"] as const;
export const PLAN_DIETS = ["veg", "nonVeg"] as const;
export type PlanShift = (typeof PLAN_SHIFTS)[number];
export type PlanDiet = (typeof PLAN_DIETS)[number];

/** An extra the customer can add to a meal. `ref` is "item:<id>" for a bread or "section:<id>" for a whole section. */
export interface PlanAddon {
    ref: string;
    enabled: boolean;
    qty: number;
    price: number;
}

export interface PlanSpecial {
    name: string;
    recommended: boolean;
}

/**
 * What one kitchen serves for one shift, diet and package, e.g. "Lunch · Veg · Full Meal".
 * Items are master menu ids, so renaming an item in the admin renames it everywhere.
 */
export interface MenuPlan {
    key: string;
    shift: PlanShift;
    diet: PlanDiet;
    packageId: number;
    /** Section id -> ticked item ids (tick-list sections). */
    selections: Record<string, number[]>;
    /** Item id -> pieces included in the meal (quantity sections such as breads). */
    quantities: Record<string, number>;
    price: number;
    /** Switched off by the chef: not shown to customers, but kept. */
    active?: boolean;
    addons: PlanAddon[];
    specials: PlanSpecial[];
}

export const planKey = (shift: PlanShift, diet: PlanDiet, packageId: number) => `${shift}-${diet}-${packageId}`;
