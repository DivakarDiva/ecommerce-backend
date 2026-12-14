/**
 * ShopSphere - Order Routes
 */

const express = require('express');
const router = express.Router();
const orderController = require('../controllers/orderController');
const { authMiddleware } = require('../middleware/authMiddleware');

router.use(authMiddleware);

// Place order (Cash on Delivery)
router.post('/', orderController.createOrder);

// Authenticated user's order history
router.get('/my-orders', orderController.getMyOrders);

// Single order details & tracking
router.get('/:identifier', orderController.getOrderDetails);

// Cancel order
router.post('/:id/cancel', orderController.cancelOrder);

module.exports = router;
