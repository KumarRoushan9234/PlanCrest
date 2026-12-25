import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import multer from "multer";

// Uploads wait on disk, not in memory, so a small server can take large files
const incoming = path.join(os.tmpdir(), "plancrest-uploads");
const storage = multer.diskStorage({
  destination: (req, file, done) => fs.mkdir(incoming, { recursive: true }, (error) => done(error, incoming)),
});

const PHOTO_TYPES = ["image/jpeg", "image/png", "image/gif", "image/webp"];

const uploader = (maxSizeMB, types) =>
  multer({
    storage,
    limits: { fileSize: maxSizeMB * 1024 * 1024, files: 1 },
    fileFilter: (req, file, done) => {
      if (!types || types.includes(file.mimetype)) return done(null, true);
      return done(Object.assign(new Error("Choose a JPG, PNG, GIF or WebP image"), { status: 400 }));
    },
  });

export const photoUpload = uploader(5, PHOTO_TYPES);
export const documentUpload = uploader(25);
export const chatAttachmentUpload = uploader(50);

export const handleUploadError = (err, req, res, next) => {
  if (err?.name === "UnauthorizedError") return next(err);
  const message = err.code === "LIMIT_FILE_SIZE" ? "File is too large" : err.status === 400 ? err.message : "Upload failed";
  return res.status(400).json({ success: false, message, error: message });
};
