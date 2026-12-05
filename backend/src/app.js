import express from "express";
import { pool } from "./db/pool.js";
import authRoutes from "./modules/auth/auth.routes.js";
import categoryRoutes from "./modules/categories/categories.routes.js";
import userRoutes from "./modules/users/users.routes.js";
import { errorHandler } from "./middleware/errorHandler.js";

export const app = express();
app.use(express.json());

app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/categories", categoryRoutes);
app.use("/api/v1/users", userRoutes);

app.get("/health", async (req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({ status: "ok" });
  } catch (error) {
    console.error(error);
    res.status(503).json({ status: "database unavailable" });
  }
});

app.use(errorHandler);
