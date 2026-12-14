/**
 * ShopSphere - Review Controller
 * Handles user reviews and automatic aggregate rating calculation.
 */

const pool = require('../config/db');

/**
 * Add or update review for a product
 * POST /api/reviews
 */
exports.createReview = async (req, res, next) => {
  try {
    const userId = req.user.id;
    const { productId, rating, title, comment } = req.body;

    const numericRating = parseInt(rating, 10);
    if (!productId || isNaN(numericRating) || numericRating < 1 || numericRating > 5 || !comment) {
      return res.status(400).json({
        success: false,
        message: 'Product ID, valid rating (1 to 5), and a review comment are required.'
      });
    }

    // Insert or update on duplicate key (product_id, user_id)
    await pool.query(
      `INSERT INTO reviews (product_id, user_id, rating, title, comment)
       VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         rating = VALUES(rating),
         title = VALUES(title),
         comment = VALUES(comment),
         updated_at = CURRENT_TIMESTAMP`,
      [productId, userId, numericRating, title ? title.trim() : null, comment.trim()]
    );

    // Recalculate and update aggregate rating & review count on products table
    const [stats] = await pool.query(
      'SELECT COUNT(*) AS count, AVG(rating) AS avg_rating FROM reviews WHERE product_id = ?',
      [productId]
    );

    const reviewCount = stats[0].count || 0;
    const avgRating = parseFloat((stats[0].avg_rating || 0).toFixed(2));

    await pool.query(
      'UPDATE products SET rating = ?, review_count = ? WHERE id = ?',
      [avgRating, reviewCount, productId]
    );

    return res.status(201).json({
      success: true,
      message: 'Thank you! Your review has been submitted.',
      reviewStats: {
        rating: avgRating,
        reviewCount
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Get reviews for a product
 * GET /api/reviews/product/:productId
 */
exports.getProductReviews = async (req, res, next) => {
  try {
    const productId = parseInt(req.params.productId, 10);
    const [reviews] = await pool.query(
      `SELECT r.*, u.name AS user_name, u.avatar AS user_avatar
       FROM reviews r
       JOIN users u ON r.user_id = u.id
       WHERE r.product_id = ?
       ORDER BY r.created_at DESC`,
      [productId]
    );

    return res.status(200).json({
      success: true,
      reviews
    });
  } catch (error) {
    next(error);
  }
};
