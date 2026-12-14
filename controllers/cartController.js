/**
 * ShopSphere - Shopping Cart Controller
 * Manages persistent user cart in MySQL with real-time stock validation and pricing calculation.
 */

const pool = require('../config/db');

/**
 * Safely parse product image string/array
 */
function getFirstImage(images) {
  if (!images) return 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=400&q=80';
  if (Array.isArray(images)) return images[0] || '';
  try {
    const parsed = JSON.parse(images);
    return Array.isArray(parsed) ? parsed[0] : parsed;
  } catch {
    return images;
  }
}

/**
 * Helper to ensure user cart exists and return cartId
 */
async function getOrCreateCartId(userId) {
  const [rows] = await pool.query('SELECT id FROM carts WHERE user_id = ?', [userId]);
  if (rows.length > 0) {
    return rows[0].id;
  }
  const [result] = await pool.query('INSERT INTO carts (user_id) VALUES (?)', [userId]);
  return result.insertId;
}

/**
 * Helper to get full cart items and totals for a user
 */
async function fetchUserCart(userId) {
  const cartId = await getOrCreateCartId(userId);

  const query = `
    SELECT
      ci.id AS cart_item_id,
      ci.product_id,
      ci.quantity,
      p.name,
      p.slug,
      p.selling_price,
      p.original_price,
      p.discount_percentage,
      p.stock_quantity,
      p.images,
      p.is_active,
      b.name AS brand_name,
      c.name AS category_name
    FROM cart_items ci
    JOIN products p ON ci.product_id = p.id
    LEFT JOIN brands b ON p.brand_id = b.id
    LEFT JOIN categories c ON p.category_id = c.id
    WHERE ci.cart_id = ?
    ORDER BY ci.created_at DESC
  `;

  const [items] = await pool.query(query, [cartId]);

  let subtotal = 0;
  let totalOriginal = 0;
  let totalItemsCount = 0;

  const formattedItems = items.map(item => {
    const currentPrice = parseFloat(item.selling_price);
    const origPrice = parseFloat(item.original_price);
    const itemTotal = currentPrice * item.quantity;
    const isOutOfStock = item.stock_quantity < 1;
    const isStockExceeded = item.quantity > item.stock_quantity;

    subtotal += itemTotal;
    totalOriginal += origPrice * item.quantity;
    totalItemsCount += item.quantity;

    return {
      cartItemId: item.cart_item_id,
      productId: item.product_id,
      name: item.name,
      slug: item.slug,
      brand: item.brand_name,
      category: item.category_name,
      image: getFirstImage(item.images),
      price: currentPrice,
      originalPrice: origPrice,
      discountPercentage: parseFloat(item.discount_percentage),
      quantity: item.quantity,
      stockQuantity: item.stock_quantity,
      itemTotal: parseFloat(itemTotal.toFixed(2)),
      isOutOfStock,
      isStockExceeded
    };
  });

  // Business logic: Free delivery over $50, else $5 delivery charge
  const deliveryCharge = subtotal > 50 || subtotal === 0 ? 0 : 5.00;
  const discountSavings = Math.max(0, totalOriginal - subtotal);
  const totalAmount = subtotal + deliveryCharge;

  return {
    items: formattedItems,
    summary: {
      totalItemsCount,
      subtotal: parseFloat(subtotal.toFixed(2)),
      originalTotal: parseFloat(totalOriginal.toFixed(2)),
      discountSavings: parseFloat(discountSavings.toFixed(2)),
      deliveryCharge: parseFloat(deliveryCharge.toFixed(2)),
      totalAmount: parseFloat(totalAmount.toFixed(2)),
      isFreeDeliveryEligible: subtotal >= 50
    }
  };
}

/**
 * Get authenticated user's cart
 * GET /api/cart
 */
exports.getCart = async (req, res, next) => {
  try {
    const cartData = await fetchUserCart(req.user.id);
    return res.status(200).json({
      success: true,
      cart: cartData
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Add product to cart
 * POST /api/cart/items
 */
exports.addToCart = async (req, res, next) => {
  try {
    const { productId, quantity = 1 } = req.body;
    const qty = Math.max(1, parseInt(quantity, 10) || 1);

    if (!productId) {
      return res.status(400).json({ success: false, message: 'Product ID is required.' });
    }

    // Check product existence and stock
    const [products] = await pool.query(
      'SELECT id, name, stock_quantity, is_active FROM products WHERE id = ?',
      [productId]
    );

    if (products.length === 0 || !products[0].is_active) {
      return res.status(404).json({ success: false, message: 'Product is unavailable.' });
    }

    const product = products[0];
    if (product.stock_quantity < 1) {
      return res.status(400).json({ success: false, message: 'Sorry, this product is currently out of stock.' });
    }

    const cartId = await getOrCreateCartId(req.user.id);

    // Check if already in cart
    const [existing] = await pool.query(
      'SELECT id, quantity FROM cart_items WHERE cart_id = ? AND product_id = ?',
      [cartId, productId]
    );

    if (existing.length > 0) {
      const newQty = existing[0].quantity + qty;
      if (newQty > product.stock_quantity) {
        return res.status(400).json({
          success: false,
          message: `Only ${product.stock_quantity} units available in stock.`
        });
      }

      await pool.query(
        'UPDATE cart_items SET quantity = ? WHERE id = ?',
        [newQty, existing[0].id]
      );
    } else {
      if (qty > product.stock_quantity) {
        return res.status(400).json({
          success: false,
          message: `Only ${product.stock_quantity} units available in stock.`
        });
      }

      await pool.query(
        'INSERT INTO cart_items (cart_id, product_id, quantity) VALUES (?, ?, ?)',
        [cartId, productId, qty]
      );
    }

    const cartData = await fetchUserCart(req.user.id);
    return res.status(200).json({
      success: true,
      message: `${product.name} added to cart!`,
      cart: cartData
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Update item quantity in cart
 * PUT /api/cart/items/:productId
 */
exports.updateQuantity = async (req, res, next) => {
  try {
    const productId = parseInt(req.params.productId, 10);
    const { quantity } = req.body;
    const qty = parseInt(quantity, 10);

    const cartId = await getOrCreateCartId(req.user.id);

    if (qty <= 0) {
      // Remove item if quantity is zero or less
      await pool.query(
        'DELETE FROM cart_items WHERE cart_id = ? AND product_id = ?',
        [cartId, productId]
      );
    } else {
      // Validate stock
      const [products] = await pool.query(
        'SELECT stock_quantity FROM products WHERE id = ?',
        [productId]
      );

      if (products.length === 0) {
        return res.status(404).json({ success: false, message: 'Product not found.' });
      }

      if (qty > products[0].stock_quantity) {
        return res.status(400).json({
          success: false,
          message: `Cannot increase quantity. Only ${products[0].stock_quantity} units in stock.`
        });
      }

      await pool.query(
        'UPDATE cart_items SET quantity = ? WHERE cart_id = ? AND product_id = ?',
        [qty, cartId, productId]
      );
    }

    const cartData = await fetchUserCart(req.user.id);
    return res.status(200).json({
      success: true,
      message: 'Cart updated successfully.',
      cart: cartData
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Remove item from cart
 * DELETE /api/cart/items/:productId
 */
exports.removeFromCart = async (req, res, next) => {
  try {
    const productId = parseInt(req.params.productId, 10);
    const cartId = await getOrCreateCartId(req.user.id);

    await pool.query(
      'DELETE FROM cart_items WHERE cart_id = ? AND product_id = ?',
      [cartId, productId]
    );

    const cartData = await fetchUserCart(req.user.id);
    return res.status(200).json({
      success: true,
      message: 'Item removed from cart.',
      cart: cartData
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Clear entire cart
 * DELETE /api/cart
 */
exports.clearCart = async (req, res, next) => {
  try {
    const cartId = await getOrCreateCartId(req.user.id);
    await pool.query('DELETE FROM cart_items WHERE cart_id = ?', [cartId]);

    return res.status(200).json({
      success: true,
      message: 'Cart cleared.',
      cart: {
        items: [],
        summary: {
          totalItemsCount: 0,
          subtotal: 0,
          originalTotal: 0,
          discountSavings: 0,
          deliveryCharge: 0,
          totalAmount: 0,
          isFreeDeliveryEligible: false
        }
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Synchronize guest cart items (from frontend localStorage) upon login
 * POST /api/cart/sync
 */
exports.syncCart = async (req, res, next) => {
  try {
    const { items = [] } = req.body;
    if (!Array.isArray(items) || items.length === 0) {
      const cartData = await fetchUserCart(req.user.id);
      return res.status(200).json({ success: true, cart: cartData });
    }

    const cartId = await getOrCreateCartId(req.user.id);

    for (const item of items) {
      const pId = parseInt(item.productId || item.id, 10);
      const qty = parseInt(item.quantity, 10) || 1;
      if (!pId) continue;

      const [pRows] = await pool.query('SELECT stock_quantity, is_active FROM products WHERE id = ?', [pId]);
      if (pRows.length === 0 || !pRows[0].is_active) continue;

      const availableStock = pRows[0].stock_quantity;
      if (availableStock < 1) continue;

      const [existing] = await pool.query(
        'SELECT id, quantity FROM cart_items WHERE cart_id = ? AND product_id = ?',
        [cartId, pId]
      );

      if (existing.length > 0) {
        const combinedQty = Math.min(existing[0].quantity + qty, availableStock);
        await pool.query('UPDATE cart_items SET quantity = ? WHERE id = ?', [combinedQty, existing[0].id]);
      } else {
        const insertQty = Math.min(qty, availableStock);
        await pool.query('INSERT INTO cart_items (cart_id, product_id, quantity) VALUES (?, ?, ?)', [cartId, pId, insertQty]);
      }
    }

    const cartData = await fetchUserCart(req.user.id);
    return res.status(200).json({ success: true, cart: cartData });
  } catch (error) {
    next(error);
  }
};
