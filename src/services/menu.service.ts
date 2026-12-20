import {
    getWeeklyMenu as GetWeeklyMenu,
    saveWeeklyMenu as SaveWeeklyMenu,
} from "../daos/menu.dao.js";
import { updateKitchen as UpdateKitchen } from "../daos/kitchen.dao.js";
import { getOrdersInRange as GetOrdersInRange } from "../daos/order.dao.js";
import {
    DAYS_IN_WEEK,
    DELETE_SCOPES,
    DISH_TYPES,
    MEALS,
    emptyDay,
    type DayMenu,
    type DishType,
    type Meal,
    type WeeklyMenu,
} from "../models/menu.model.js";
import type { Kitchen } from "../models/kitchen.model.js";
import { addDays, getWeekStart, isDateKey } from "../utils/date.js";
import { badRequest, forbidden, notFound } from "../utils/http-error.js";
import { asBody, requireOneOf, requireStringArray } from "../utils/validators.js";

const MAX_DISHES_PER_MEAL = 12;

const parseWeekStart = (value: unknown): string => {
    if (!isDateKey(value)) {
        throw badRequest("weekStart must be a date (YYYY-MM-DD)", { field: "weekStart" });
    }
    return getWeekStart(value);
};

const parseDayIndex = (value: unknown): number => {
    const index = Number(value);
    if (!Number.isInteger(index) || index < 0 || index >= DAYS_IN_WEEK) {
        throw badRequest("Day must be between 0 (Monday) and 6 (Sunday)", { field: "dayIndex" });
    }
    return index;
};

const cloneDays = (days: DayMenu[]): DayMenu[] =>
    Array.from({ length: DAYS_IN_WEEK }, (_, index) => {
        const day = days[index] ?? emptyDay();
        return {
            lunch: { veg: [...day.lunch.veg], nonVeg: [...day.lunch.nonVeg] },
            dinner: { veg: [...day.dinner.veg], nonVeg: [...day.dinner.nonVeg] },
        };
    });

const isMealEmpty = (day: DayMenu, meal: Meal) => day[meal].veg.length === 0 && day[meal].nonVeg.length === 0;

const blankMenu = (kitchenId: number, weekStart: string): WeeklyMenu => ({
    kitchenId,
    weekStart,
    days: cloneDays([]),
    status: "draft",
    hasUnpublishedChanges: false,
});

const loadMenu = async (kitchenId: number, weekStart: string): Promise<WeeklyMenu> => {
    const menu = await GetWeeklyMenu(kitchenId, weekStart);
    return menu ? { ...menu, days: cloneDays(menu.days) } : blankMenu(kitchenId, weekStart);
};

const persist = async (menu: WeeklyMenu, days: DayMenu[]) =>
    SaveWeeklyMenu({
        kitchenId: menu.kitchenId,
        weekStart: menu.weekStart,
        days,
        status: menu.status,
        hasUnpublishedChanges: menu.status === "published",
        ...(menu.publishedAt ? { publishedAt: menu.publishedAt } : {}),
    });

const assertDishTypeAllowed = (kitchen: Kitchen, dishType: DishType) => {
    if (dishType === "nonVeg" && kitchen.foodType !== "both") {
        throw badRequest("This kitchen serves only veg food", { field: "dishType" });
    }
};

export const getWeekMenu = async (kitchen: Kitchen, weekStartInput: unknown) => {
    return loadMenu(kitchen.id, parseWeekStart(weekStartInput));
}

/** Sets the dishes of one dish type for one meal on several days at once. */
export const saveMenuSlot = async (kitchen: Kitchen, input: unknown) => {
    const body = asBody(input);
    const weekStart = parseWeekStart(body.weekStart);
    if (!Array.isArray(body.dayIndexes) || body.dayIndexes.length === 0) {
        throw badRequest("Pick at least one day", { field: "dayIndexes" });
    }
    const dayIndexes = [...new Set(body.dayIndexes.map(parseDayIndex))];
    const meal = requireOneOf(body, "meal", MEALS);
    const dishType = requireOneOf(body, "dishType", DISH_TYPES);
    assertDishTypeAllowed(kitchen, dishType);
    const dishes = [...new Set(requireStringArray(body, "dishes"))];
    if (dishes.length === 0) {
        throw badRequest("Pick at least one dish", { field: "dishes" });
    }
    if (dishes.length > MAX_DISHES_PER_MEAL) {
        throw badRequest(`A meal can have at most ${MAX_DISHES_PER_MEAL} dishes`, { field: "dishes" });
    }

    const menu = await loadMenu(kitchen.id, weekStart);
    const days = cloneDays(menu.days);
    dayIndexes.forEach((index) => {
        days[index]![meal][dishType] = [...dishes];
    });
    return persist(menu, days);
}

export const deleteMenu = async (kitchen: Kitchen, input: unknown) => {
    const body = asBody(input);
    const weekStart = parseWeekStart(body.weekStart);
    const dayIndex = parseDayIndex(body.dayIndex);
    const scope = requireOneOf(body, "scope", DELETE_SCOPES);
    const menu = await loadMenu(kitchen.id, weekStart);
    const days = cloneDays(menu.days);
    const day = days[dayIndex]!;

    if (scope === "day") {
        days[dayIndex] = emptyDay();
    } else {
        const meal = requireOneOf(body, "meal", MEALS);
        if (scope === "meal") {
            day[meal] = { veg: [], nonVeg: [] };
        } else {
            day[meal][requireOneOf(body, "dishType", DISH_TYPES)] = [];
        }
    }
    return persist(menu, days);
}

/** Replaces the whole week. Used by the app's "Undo". */
export const replaceWeekMenu = async (kitchen: Kitchen, input: unknown) => {
    const body = asBody(input);
    const weekStart = parseWeekStart(body.weekStart);
    if (!Array.isArray(body.days) || body.days.length !== DAYS_IN_WEEK) {
        throw badRequest("days must list 7 days", { field: "days" });
    }
    const days: DayMenu[] = body.days.map((rawDay: unknown) => {
        const day = asBody(rawDay);
        const parseMeal = (meal: Meal) => {
            const value = asBody(day[meal]);
            const nonVeg = requireStringArray(value, "nonVeg");
            if (nonVeg.length > 0) {
                assertDishTypeAllowed(kitchen, "nonVeg");
            }
            return { veg: requireStringArray(value, "veg"), nonVeg };
        };
        return { lunch: parseMeal("lunch"), dinner: parseMeal("dinner") };
    });
    return persist(await loadMenu(kitchen.id, weekStart), days);
}

/** Copies last week's dishes into every meal that is still empty this week. */
export const fillFromLastWeek = async (kitchen: Kitchen, input: unknown) => {
    const weekStart = parseWeekStart(asBody(input).weekStart);
    const lastWeek = await GetWeeklyMenu(kitchen.id, addDays(weekStart, -DAYS_IN_WEEK));
    if (!lastWeek) {
        throw notFound("No menu found for last week");
    }
    const previous = cloneDays(lastWeek.days);
    const menu = await loadMenu(kitchen.id, weekStart);
    const days = cloneDays(menu.days);
    let filled = 0;
    days.forEach((day, index) => {
        MEALS.forEach((meal) => {
            const source = previous[index]![meal];
            if (isMealEmpty(day, meal) && (source.veg.length > 0 || source.nonVeg.length > 0)) {
                day[meal] = {
                    veg: [...source.veg],
                    nonVeg: kitchen.foodType === "both" ? [...source.nonVeg] : [],
                };
                filled += 1;
            }
        });
    });
    return { menu: await persist(menu, days), filledMeals: filled };
}

export const publishMenu = async (kitchen: Kitchen, input: unknown) => {
    // Publishing is part of onboarding; customers only ever see approved kitchens.
    if (kitchen.status === "rejected") {
        throw forbidden("Kitchen application was rejected");
    }
    const weekStart = parseWeekStart(asBody(input).weekStart);
    const menu = await GetWeeklyMenu(kitchen.id, weekStart);
    if (!menu || menu.days.every((day) => MEALS.every((meal) => isMealEmpty(day, meal)))) {
        throw badRequest("Add a menu before publishing");
    }
    const published = await SaveWeeklyMenu({
        ...menu,
        days: cloneDays(menu.days),
        status: "published",
        hasUnpublishedChanges: false,
        publishedAt: new Date(),
    });
    await UpdateKitchen(kitchen.id, { menuPublished: true });
    const orders = await GetOrdersInRange(kitchen.id, weekStart, addDays(weekStart, DAYS_IN_WEEK - 1));
    const customersNotified = new Set(orders.map((order) => order.customerName)).size;
    return { menu: published, customersNotified };
}
