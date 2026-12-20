const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const { PutObjectCommand, S3Client } = require('@aws-sdk/client-s3');

const uploadDirectory = path.join(__dirname, 'uploads');
const storageDriver = process.env.STORAGE_DRIVER || 'local';
const imageTypes = new Map([
  ['image/jpeg', '.jpg'],
  ['image/png', '.png'],
  ['image/webp', '.webp'],
  ['image/gif', '.gif']
]);

let s3Client;

function validateStorageConfig() {
  if (!['local', 's3'].includes(storageDriver)) {
    throw new Error('STORAGE_DRIVER must be either "local" or "s3"');
  }

  if (storageDriver === 's3' && (!process.env.S3_BUCKET || !process.env.S3_PUBLIC_BASE_URL)) {
    throw new Error('S3_BUCKET and S3_PUBLIC_BASE_URL are required when STORAGE_DRIVER=s3');
  }
}

function createMulterStorage() {
  if (storageDriver === 's3') {
    return multer.memoryStorage();
  }

  fs.mkdirSync(uploadDirectory, { recursive: true });
  return multer.diskStorage({
    destination: uploadDirectory,
    filename: (_req, file, callback) => {
      callback(null, `${crypto.randomUUID()}${imageTypes.get(file.mimetype) || ''}`);
    }
  });
}

async function saveImage(file, apiOrigin) {
  if (storageDriver === 'local') {
    return `${apiOrigin.replace(/\/+$/, '')}/uploads/${file.filename}`;
  }

  const key = `uploads/${crypto.randomUUID()}${imageTypes.get(file.mimetype)}`;
  s3Client ||= new S3Client({
    region: process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION
  });
  await s3Client.send(new PutObjectCommand({
    Bucket: process.env.S3_BUCKET,
    Key: key,
    Body: file.buffer,
    ContentType: file.mimetype,
    CacheControl: 'public, max-age=31536000, immutable'
  }));

  return `${process.env.S3_PUBLIC_BASE_URL.replace(/\/+$/, '')}/${key}`;
}

module.exports = { createMulterStorage, saveImage, validateStorageConfig };
