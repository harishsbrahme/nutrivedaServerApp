import express from "express";
import { connectDB } from "./config/database.js";
import {router} from "./routes/index.js";
import cookieParser from "cookie-parser";
import {commonErrorHandler} from "./middleware/error.middleware.js";
import { UPLOAD_DIR } from "./middleware/upload.middleware.js";
import cors from 'cors';

const app= express();
const port = Number(process.env.PORT) || 3000;
connectDB().catch((error: unknown) => {
  console.error("MongoDB connection failed", error);
  process.exit(1);
});
// The web admin runs on :4200. The mobile app is a native client and needs no CORS.
app.use(cors({
  origin: 'http://localhost:4200',
  credentials: true,
}));
app.use(express.json())
app.use(cookieParser())
app.use("/uploads", express.static(UPLOAD_DIR));
app.use(router);
app.use(commonErrorHandler)



app.listen(port, "0.0.0.0", () => {
  console.log(`Nutriveda server is running on port ${port}`);
});
