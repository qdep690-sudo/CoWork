import path from "node:path";
import dotenv from "dotenv";

// Load cwd .env first, then backend/.env, then repo-root .env without overriding earlier values
dotenv.config();
dotenv.config({
  path: path.resolve(__dirname, "../../.env"),
  override: false,
});
dotenv.config({
  path: path.resolve(__dirname, "../../../.env"),
  override: false,
});
