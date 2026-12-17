import express from "express";
import { connectDB } from "./config/database.js";
import {router} from "./routes/index.js";
import cookieParser from "cookie-parser";
import {commonErrorHandler} from "./middleware/error.middleware.js";
import cors from 'cors';

const app= express();
const port = Number(process.env.PORT) || 3000;
connectDB().catch((error: unknown) => {
  console.error("MongoDB connection failed", error);
  process.exit(1);
});
// The web admin runs on :4200. The mobile app is a native client and needs no CORS.
// Set CORS_ORIGIN (comma-separated) in production, e.g. your deployed admin URL.
const allowedOrigins = (process.env.CORS_ORIGIN ?? "http://localhost:4200")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);
app.use(cors({
  origin: allowedOrigins,
  credentials: true,
}));
app.use(express.json())
app.use(cookieParser())
app.use(router);
app.use(commonErrorHandler)



app.listen(port, "0.0.0.0", () => {
  console.log(`Nutriveda server is running on port ${port}`);
});
