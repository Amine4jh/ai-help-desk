import express from "express";
import { pool } from "./db/pool.js";

export const app = express();
app.use(express.json());

app.get("/health", async (req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({ status: "ok" });
  } catch (error) {
    console.error(error);
    res.status(503).json({ status: "database unavailable" });
  }
});
