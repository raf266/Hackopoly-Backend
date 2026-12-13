
const multer = require('multer');
const path = require('path');
const cloudinary = require('../config/cloudinary');
const { randomUUID } = require('crypto');

const allowedExtensions = [
    '.txt',
    '.pdf',
    '.png',
    '.jpg',
    '.jpeg',
    '.pcap',
    '.pcapng',
    '.log',
    '.json',
    '.csv',
    '.eml'
];

const upload = multer({
    storage: multer.memoryStorage(),

    limits: {
        fileSize: 5 * 1024 * 1024,
        files: 3
    },

    fileFilter: (req, file, cb) => {
        const extension = path.extname(
            file.originalname
        ).toLowerCase();

        if (!allowedExtensions.includes(extension)) {
            return cb(new Error('File type not allowed'));
        }

        cb(null, true);
    }
});

const uploadToCloudinary = (file) => {
    return new Promise((resolve, reject) => {

        const extension = path.extname(
            file.originalname
        ).toLowerCase();

        const stream = cloudinary.uploader.upload_stream(
            {
                resource_type: 'raw',
                public_id: `hackopoly/challenges/${randomUUID()}${extension}`,
                overwrite: false
            },
            (error, result) => {
                if (error) {
                    return reject(error);
                }

                resolve(result.secure_url);
            }
        );

        stream.end(file.buffer);
    });
};

module.exports = {
    upload,
    uploadToCloudinary
};
