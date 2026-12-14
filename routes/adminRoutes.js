/**
 * ShopSphere - Admin Routes
 * Protected by both authMiddleware and adminMiddleware (role === 'admin')
 */

const express = require('express');
const router = express.Router();
const adminController = require('../controllers/adminController');
const { authMiddleware } = require('../middleware/authMiddleware');
const adminMiddleware = require('../middleware/adminMiddleware');

// Apply admin protection to all routes in this router
router.use(authMiddleware, adminMiddleware);

// Dashboard overview
router.get('/dashboard', adminController.getDashboardStats);

// Product management
router.get('/products', adminController.getAllProducts);
router.post('/products', adminController.createProduct);
router.put('/products/:id', adminController.updateProduct);
router.delete('/products/:id', adminController.deleteProduct);

// Order management
router.get('/orders', adminController.getAllOrders);
router.put('/orders/:id/status', adminController.updateOrderStatus);

// User management
router.get('/users', adminController.getAllUsers);
router.put('/users/:id/status', adminController.updateUserStatus);

module.exports = router;
