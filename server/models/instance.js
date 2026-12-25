import mongoose from "mongoose";
import { encrypt } from "../utils/crypto.js";
const { Schema } = mongoose;

/** One document: the settings of this PlanCrest installation. */
const instanceSchema = new Schema(
  {
    _id: { type: String, default: "instance" },
    setupAt: Date,
    publicUrl: { type: String, trim: true, default: "" },
    // Who can create their own account
    join: { type: String, enum: ["invited", "domain", "anyone"], default: "invited" },
    joinDomain: { type: String, trim: true, lowercase: true, default: "" },
    disabledFeatures: [String],
    // Keys for outside services, by environment variable name, encrypted
    services: { type: Map, of: { type: String, set: encrypt }, default: {} },
  },
  { timestamps: true }
);

export default mongoose.model("Instance", instanceSchema);
