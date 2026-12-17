export const MEALS = ["lunch", "dinner"] as const;
export const DISH_TYPES = ["veg", "nonVeg"] as const;
export const MENU_STATUSES = ["draft", "published"] as const;
export const DELETE_SCOPES = ["type", "meal", "day"] as const;

export type Meal = (typeof MEALS)[number];
export type DishType = (typeof DISH_TYPES)[number];
export type MenuStatus = (typeof MENU_STATUSES)[number];
export type DeleteScope = (typeof DELETE_SCOPES)[number];

export interface MealMenu {
    veg: string[];
    nonVeg: string[];
}

export interface DayMenu {
    lunch: MealMenu;
    dinner: MealMenu;
}

/** One kitchen's menu for the 7 days starting on Monday `weekStart`. */
export interface WeeklyMenu {
    kitchenId: number;
    weekStart: string;
    days: DayMenu[];
    status: MenuStatus;
    hasUnpublishedChanges: boolean;
    publishedAt?: Date;
}

export const DAYS_IN_WEEK = 7;

export const emptyDay = (): DayMenu => ({
    lunch: { veg: [], nonVeg: [] },
    dinner: { veg: [], nonVeg: [] },
});
