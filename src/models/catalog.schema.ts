import mongoose, { Schema } from "mongoose";

const catalogSchema = new Schema(
    {
        key: { type: String, required: true, unique: true },
        data: { type: Schema.Types.Mixed, required: true },
    },
    { timestamps: true, minimize: false },
);

const CatalogModel = mongoose.model("Catalog", catalogSchema);
export { catalogSchema, CatalogModel };
