import mongoose from "mongoose";
const { Schema } = mongoose;

/** One uploaded file, wherever it is kept. Attachments point at it by url. */
const storedFileSchema = new Schema(
  {
    name: { type: String, required: true },
    mimeType: { type: String, required: true },
    size: { type: Number, required: true },
    kind: { type: String, enum: ["avatar", "document", "chat"], required: true },
    url: { type: String, required: true, unique: true },
    provider: { type: String, enum: ["local", "cloudinary"], required: true },
    publicId: { type: String, required: true },
    resourceType: { type: String, enum: ["image", "raw", "video"], default: "raw" },
    uploadedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true }
);

export default mongoose.model("StoredFile", storedFileSchema);
