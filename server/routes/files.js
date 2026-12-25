import express from "express";
import { openFile } from "../controllers/uploads.js";
import { requireSignin, handleAuthError } from "../middlewares/index.js";

const router = express.Router();

router.get("/files/:id/:name", requireSignin, openFile, handleAuthError);

export default router;
