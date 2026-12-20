const express = require('express');
const multer = require('multer');
const authMiddleware = require('../middleware/auth.middleware');
const adminMiddleware = require('../middleware/admin.middleware');
const { createMulterStorage, saveImage } = require('../storage');

const imageTypes = new Map([
  ['image/jpeg', '.jpg'],
  ['image/png', '.png'],
  ['image/webp', '.webp'],
  ['image/gif', '.gif']
]);

const upload = multer({
  storage: createMulterStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) => {
    if (!imageTypes.has(file.mimetype)) {
      return callback(new Error('Only JPEG, PNG, WebP, or GIF images are allowed'));
    }
    return callback(null, true);
  }
});

const router = express.Router();

router.post('/', authMiddleware, adminMiddleware, (req, res, next) => {
  upload.single('image')(req, res, (err) => {
    if (!err) return next();
    const status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    return res.status(status).json({ success: false, message: err.message });
  });
}, async (req, res, next) => {
  if (!req.file) {
    return res.status(400).json({ success: false, message: 'Image file is required' });
  }

  const apiOrigin = (process.env.PUBLIC_API_URL || `${req.protocol}://${req.get('host')}`).replace(/\/+$/, '');
  try {
    const url = await saveImage(req.file, apiOrigin);
    return res.status(201).json({ success: true, url });
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
