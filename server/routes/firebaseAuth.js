import express from "express";
const router = express.Router();
import { firebaseAuth } from "../controllers/firebaseAuth.js";
import { authLimiter } from "../middlewares/security.js";

router.post("/firebase-auth", authLimiter, firebaseAuth);

export default router;
