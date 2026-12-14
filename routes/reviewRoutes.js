/**
 * ShopSphere - Review Routes
 */

const express = require('express');
const router = express.Router();
const reviewController = require('../controllers/reviewController');
const { authMiddleware } = require('../middleware/authMiddleware');

// Public route to view product reviews
router.get('/product/:productId', reviewController.getProductReviews);

// Protected route to write/update a review
router.post('/', authMiddleware, reviewController.createReview);

module.exports = router;
