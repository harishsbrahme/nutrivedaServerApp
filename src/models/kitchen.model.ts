import type { MenuPlan } from "./menuPlan.model.js";
export const KITCHEN_FOOD_TYPES = ["veg", "both"] as const;
export const KITCHEN_MEALS = ["lunch", "dinner", "both"] as const;
export const KITCHEN_STATUSES = ["draft", "pending", "changes", "approved", "rejected"] as const;

/** Which step of the application a review note is about. */
export const REVIEW_SECTIONS = ["personal", "kitchen", "menu"] as const;
export const CUSTOMER_ROLE = "Customer";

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
    location?: KitchenLocation;
    fssaiNumber?: string;
    certificatePhoto?: string;
    foodType: KitchenFoodType;
    meals: KitchenMeals;
    maxTiffinsPerMeal: number;
    deliveryRadiusKm: number;
    deliveryTime: string;
    vegPrice: number;
    nonVegPrice?: number;
    upiId?: string;
    status: KitchenStatus;
    leaveDates: string[];
    // Fields filled by the step-by-step onboarding flow
    firstName?: string;
    surname?: string;
    hasFssai?: boolean;
    documents?: KitchenDocuments;
    profile?: KitchenProfile;
    speciality?: string[];
    payment?: KitchenPayment;
    menuPublished?: boolean;
    submittedAt?: Date;
    // Shown on the chef dashboard
    rating?: number;
    reviewCount?: number;
    pause?: KitchenPause;
    mealPlans?: MealPlan[];
    menuPlans?: MenuPlan[];
    deliveryMembers?: DeliveryMember[];
    termsAcceptedAt?: Date;
    // Set by the admin's review: what to fix (status "changes") or why it was rejected
    reviewIssues?: ReviewIssue[];
    statusReason?: string;
    /** When the chef tapped "Go Live" after approval. */
    liveAt?: Date;
}

export interface ReviewIssue {
    title: string;
    message: string;
    section: (typeof REVIEW_SECTIONS)[number];
}

export type PauseMode = "meal" | "emergency";

/** "meal" stops new orders for one meal on one day; "emergency" stays until the chef turns it back on. */
export interface KitchenPause {
    mode: PauseMode;
    meal?: "lunch" | "dinner";
    date: string;
}

/** A thali the kitchen sells, e.g. Full Meal, Half Meal or Comfort Meal. */
export interface MealPlan {
    id: string;
    name: string;
    meals: Array<"lunch" | "dinner">;
    active: boolean;
    vegPrice: number;
    nonVegPrice?: number;
    details: string[];
}

export const DOCUMENT_SLOTS = [
    "aadhaarFront",
    "aadhaarBack",
    "selfie",
    "fssaiCertificate",
    "photo0",
    "photo1",
    "photo2",
    "cheque",
    "licence0",
    "licence1",
    "licence2",
] as const;
export type DocumentSlot = (typeof DOCUMENT_SLOTS)[number];
export type KitchenDocuments = Partial<Record<DocumentSlot, string>>;

export const PACKAGING_TYPES = ["tiffinBox", "disposable", "ecoFriendly", "foil"] as const;

/** One weekday (0 = Monday): which shifts the kitchen cooks, which packages and what kind of food. */
export interface OperatingDay {
    day: number;
    shifts: Array<"lunch" | "dinner">;
    packageIds: number[];
    diet: "veg" | "nonVeg" | "both";
}

export interface DeliveryMember {
    name: string;
    mobile: string;
    emergencyMobile: string;
}

export interface KitchenProfile {
    kitchenName: string;
    description?: string;
    foodTypes: string[];
    cookingStyles: string[];
    mealsServed: string[];
    lunchCapacity: number;
    dinnerCapacity: number;
    pricing: Record<string, number>;
    /** Master menu package ids the kitchen serves, and how many of each it can make per meal. */
    servedPackages?: number[];
    packageCapacity?: Record<string, number>;
    operatingDays?: OperatingDay[];
    packaging?: { types: string[]; note: string };
}

export interface KitchenPayment {
    pan: string;
    accountHolder: string;
    accountNumber: string;
    ifsc: string;
}

export const CHEF_ROLE = "Chef";
