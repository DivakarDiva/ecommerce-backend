/**
 * ShopSphere - Product Routes
 */

const express = require('express');
const router = express.Router();
const productController = require('../controllers/productController');

// Curated collections for homepage
router.get('/collections/curated', productController.getCuratedCollections);

// Metadata for filters
router.get('/meta/categories', productController.getCategories);
router.get('/meta/brands', productController.getBrands);

// Main paginated catalog with multi-filter and search
router.get('/', productController.getProducts);

// Related products
router.get('/:id/related', productController.getRelatedProducts);

// Single product details (by slug or ID)
router.get('/:identifier', productController.getProductByIdentifier);

module.exports = router;
