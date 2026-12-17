export const KITCHEN_FOOD_TYPES = ["veg", "both"] as const;
export const KITCHEN_MEALS = ["lunch", "dinner", "both"] as const;
export const KITCHEN_STATUSES = ["pending", "approved", "rejected"] as const;

export type KitchenFoodType = (typeof KITCHEN_FOOD_TYPES)[number];
export type KitchenMeals = (typeof KITCHEN_MEALS)[number];
export type KitchenStatus = (typeof KITCHEN_STATUSES)[number];

export interface KitchenLocation {
    latitude: number;
    longitude: number;
    address?: string;
}

export interface Kitchen {
    id: number;
    ownerId: number;
    ownerName: string;
    mobile: string;
    location: KitchenLocation;
    fssaiNumber: string;
    certificatePhoto?: string;
    foodType: KitchenFoodType;
    meals: KitchenMeals;
    maxTiffinsPerMeal: number;
    deliveryRadiusKm: number;
    deliveryTime: string;
    vegPrice: number;
    nonVegPrice?: number;
    upiId: string;
    status: KitchenStatus;
    leaveDates: string[];
}

export const CHEF_ROLE = "Chef";
