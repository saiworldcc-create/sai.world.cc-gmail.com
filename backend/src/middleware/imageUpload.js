// Shared upload rules for photos (products, proof of delivery, media library).
// Only real JPEG / PNG / WebP / GIF images up to 10 MB. SVG is refused (it can carry scripts).
const multer = require('multer');

const ALLOWED = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

// Check the file's first bytes too, so a renamed .exe or .html can't pass as a photo
function looksLikeImage(buf) {
  if (!buf || buf.length < 12) return false;
  const hex = buf.slice(0, 12).toString('hex');
  return hex.startsWith('ffd8ff')                                   // JPEG
    || hex.startsWith('89504e470d0a1a0a')                            // PNG
    || hex.startsWith('474946383')                                   // GIF
    || (hex.startsWith('52494646') && buf.slice(8, 12).toString() === 'WEBP'); // WebP
}

const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => {
    if (ALLOWED.includes(file.mimetype)) return cb(null, true);
    const err = new Error('Please upload a photo (JPG, PNG, WebP or GIF).');
    err.status = 400;
    return cb(err);
  },
});

// Use after imageUpload.single(...): rejects files whose content is not really an image
function requireRealImage(req, res, next) {
  if (req.file && !looksLikeImage(req.file.buffer)) {
    return res.status(400).json({ success: false, message: 'That file is not a valid photo. Please upload a JPG, PNG, WebP or GIF.' });
  }
  return next();
}

// Turns multer errors (wrong type, too big) into a clear 400 instead of a server error
function handleUploadErrors(fieldName) {
  return (req, res, next) => imageUpload.single(fieldName)(req, res, (err) => {
    if (!err) return requireRealImage(req, res, next);
    const tooBig = err.code === 'LIMIT_FILE_SIZE';
    return res.status(400).json({ success: false, message: tooBig ? 'The photo is too large (10 MB max).' : err.message });
  });
}

module.exports = { imageUpload, requireRealImage, handleUploadErrors, looksLikeImage };
