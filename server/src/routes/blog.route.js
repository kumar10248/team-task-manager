const express = require('express');
const router = express.Router();
const blogController = require('../controllers/blog.controller');

// Public, read-only: only published posts are ever returned.
router.get('/', blogController.listPublished);
router.get('/:slug', blogController.getPublishedBySlug);

module.exports = router;
