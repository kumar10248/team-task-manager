const express = require('express');
const router = express.Router();
const faqController = require('../controllers/faq.controller');

// Public, read-only: only published FAQs are ever returned.
router.get('/', faqController.listPublished);

module.exports = router;
