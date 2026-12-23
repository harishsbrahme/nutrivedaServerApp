import { KitchenModel } from "../models/kitchen.schema.js";
import type { Kitchen, KitchenStatus } from "../models/kitchen.model.js";

export const createKitchen = async (kitchenDetails: Kitchen) => {
    return KitchenModel.create(kitchenDetails);
}

export const getKitchenById = async (id: number) => {
    return KitchenModel.findOne({ id }).lean<Kitchen>();
}

export const getKitchenByOwnerId = async (ownerId: number) => {
    return KitchenModel.findOne({ ownerId }).lean<Kitchen>();
}

export const getAllKitchens = async (status?: KitchenStatus) => {
    return KitchenModel.find(status ? { status } : {}).sort({ id: 1 }).lean<Kitchen[]>();
}

export const getMaxKitchenId = async (): Promise<number> => {
    const lastKitchen = await KitchenModel.findOne().sort({ id: -1 }).select({ id: 1 }).lean();
    return lastKitchen?.id ?? 0;
}

export const updateKitchen = async (id: number, changes: Partial<Kitchen>) => {
    return KitchenModel.findOneAndUpdate({ id }, { $set: changes }, { new: true, runValidators: true }).lean<Kitchen>();
}

export const deleteKitchen = async (id: number) => {
    return KitchenModel.findOneAndDelete({ id }).lean<Kitchen>();
}

export const clearKitchenPause = async (id: number) => {
    return KitchenModel.findOneAndUpdate({ id }, { $unset: { pause: "" } }, { new: true }).lean<Kitchen>();
}
