import dotenv from "dotenv";

dotenv.config({ path: ".env.test", quiet: true });

// Safety check
const url = process.env.DATABASE_URL;
if (!url || !new URL(url).pathname.endsWith("_test")) {
  throw new Error("Tests require a database whose name ends with _test.");
}
