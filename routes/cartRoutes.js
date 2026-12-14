/**
 * ShopSphere - Cart Routes
 * All cart endpoints require user authentication (guest carts are stored locally and synced via /sync)
 */

const express = require('express');
const router = express.Router();
const cartController = require('../controllers/cartController');
const { authMiddleware } = require('../middleware/authMiddleware');

router.use(authMiddleware);

router.get('/', cartController.getCart);
router.post('/items', cartController.addToCart);
router.put('/items/:productId', cartController.updateQuantity);
router.delete('/items/:productId', cartController.removeFromCart);
router.delete('/', cartController.clearCart);
router.post('/sync', cartController.syncCart);

module.exports = router;
