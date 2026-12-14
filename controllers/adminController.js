/**
 * ShopSphere - Admin Controller
 * High-performance dashboard analytics, catalog management (CRUD), order workflow management, and customer administration.
 */

const pool = require('../config/db');

/**
 * Generate slug from name
 */
function slugify(text) {
  return text
    .toString()
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^\w-]+/g, '')
    .replace(/--+/g, '-');
}

/**
 * Get comprehensive admin dashboard statistics
 * GET /api/admin/dashboard
 */
exports.getDashboardStats = async (req, res, next) => {
  try {
    // Total products
    const [prodRows] = await pool.query('SELECT COUNT(*) AS total FROM products WHERE is_active = 1');
    const totalProducts = prodRows[0].total;

    // Total customers
    const [userRows] = await pool.query("SELECT COUNT(*) AS total FROM users WHERE role = 'user'");
    const totalCustomers = userRows[0].total;

    // Total orders count and status breakdown
    const [orderStats] = await pool.query(`
      SELECT
        COUNT(*) AS total_orders,
        SUM(CASE WHEN order_status = 'Delivered' THEN 1 ELSE 0 END) AS delivered_orders,
        SUM(CASE WHEN order_status = 'Pending' THEN 1 ELSE 0 END) AS pending_orders,
        SUM(CASE WHEN order_status = 'Processing' THEN 1 ELSE 0 END) AS processing_orders,
        SUM(CASE WHEN order_status = 'Shipped' THEN 1 ELSE 0 END) AS shipped_orders,
        SUM(CASE WHEN order_status = 'Cancelled' THEN 1 ELSE 0 END) AS cancelled_orders,
        SUM(CASE WHEN order_status = 'Delivered' THEN total_amount ELSE 0 END) AS total_revenue
      FROM orders
    `);

    const stats = orderStats[0] || {};

    // Recent 5 Orders
    const [recentOrders] = await pool.query(`
      SELECT o.id, o.order_number, o.customer_name, o.customer_email, o.total_amount, o.order_status, o.created_at
      FROM orders o
      ORDER BY o.created_at DESC
      LIMIT 5
    `);

    // Low stock alerts (< 10 units)
    const [lowStock] = await pool.query(`
      SELECT id, name, stock_quantity, selling_price
      FROM products
      WHERE stock_quantity < 10 AND is_active = 1
      ORDER BY stock_quantity ASC
      LIMIT 6
    `);

    return res.status(200).json({
      success: true,
      stats: {
        totalProducts,
        totalCustomers,
        totalOrders: stats.total_orders || 0,
        deliveredOrders: stats.delivered_orders || 0,
        pendingOrders: stats.pending_orders || 0,
        processingOrders: stats.processing_orders || 0,
        shippedOrders: stats.shipped_orders || 0,
        cancelledOrders: stats.cancelled_orders || 0,
        totalRevenue: parseFloat((stats.total_revenue || 0).toFixed(2))
      },
      recentOrders,
      lowStock
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Admin: Get all products with search & pagination
 * GET /api/admin/products
 */
exports.getAllProducts = async (req, res, next) => {
  try {
    const { page = 1, limit = 15, search, category, brand } = req.query;
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 15));
    const offset = (pageNum - 1) * limitNum;

    let whereClauses = ['1=1'];
    let params = [];

    if (search && search.trim()) {
      whereClauses.push('(p.name LIKE ? OR p.slug LIKE ?)');
      params.push(`%${search.trim()}%`, `%${search.trim()}%`);
    }

    if (category) {
      whereClauses.push('p.category_id = ?');
      params.push(parseInt(category, 10));
    }

    if (brand) {
      whereClauses.push('p.brand_id = ?');
      params.push(parseInt(brand, 10));
    }

    const whereSQL = whereClauses.join(' AND ');

    const [countRows] = await pool.query(`SELECT COUNT(*) AS total FROM products p WHERE ${whereSQL}`, params);
    const totalProducts = countRows[0].total;
    const totalPages = Math.ceil(totalProducts / limitNum) || 1;

    const [products] = await pool.query(
      `SELECT
         p.*,
         c.name AS category_name,
         b.name AS brand_name
       FROM products p
       LEFT JOIN categories c ON p.category_id = c.id
       LEFT JOIN brands b ON p.brand_id = b.id
       WHERE ${whereSQL}
       ORDER BY p.id DESC
       LIMIT ? OFFSET ?`,
      [...params, limitNum, offset]
    );

    const formattedProducts = products.map(p => {
      let images = [];
      if (p.images) {
        try {
          images = typeof p.images === 'string' ? JSON.parse(p.images) : p.images;
        } catch {
          images = [p.images];
        }
      }
      return { ...p, images: Array.isArray(images) ? images : [images] };
    });

    return res.status(200).json({
      success: true,
      products: formattedProducts,
      pagination: {
        currentPage: pageNum,
        totalPages,
        totalProducts,
        limit: limitNum
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Admin: Create a new product
 * POST /api/admin/products
 */
exports.createProduct = async (req, res, next) => {
  try {
    const {
      name,
      description,
      short_description,
      original_price,
      discount_percentage = 0,
      category_id,
      brand_id,
      stock_quantity = 0,
      is_featured = 0,
      is_trending = 0,
      is_bestseller = 0,
      images = []
    } = req.body;

    if (!name || !description || !original_price || !category_id || !brand_id) {
      return res.status(400).json({
        success: false,
        message: 'Name, description, original price, category, and brand are required.'
      });
    }

    const origPrice = parseFloat(original_price);
    const discount = parseFloat(discount_percentage) || 0;
    const sellingPrice = parseFloat((origPrice * (1 - discount / 100)).toFixed(2));
    const baseSlug = slugify(name);
    const uniqueSlug = `${baseSlug}-${Date.now().toString().slice(-4)}`;

    const jsonImages = JSON.stringify(Array.isArray(images) && images.length > 0 ? images : [
      'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=800&q=80'
    ]);

    const [result] = await pool.query(
      `INSERT INTO products (
        name, slug, description, short_description, original_price, discount_percentage,
        selling_price, category_id, brand_id, stock_quantity, is_featured, is_trending,
        is_bestseller, is_active, images
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
      [
        name.trim(),
        uniqueSlug,
        description,
        short_description || null,
        origPrice,
        discount,
        sellingPrice,
        parseInt(category_id, 10),
        parseInt(brand_id, 10),
        parseInt(stock_quantity, 10) || 0,
        is_featured ? 1 : 0,
        is_trending ? 1 : 0,
        is_bestseller ? 1 : 0,
        jsonImages
      ]
    );

    return res.status(201).json({
      success: true,
      message: 'Product created successfully!',
      productId: result.insertId,
      slug: uniqueSlug
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Admin: Update an existing product
 * PUT /api/admin/products/:id
 */
exports.updateProduct = async (req, res, next) => {
  try {
    const productId = parseInt(req.params.id, 10);
    const {
      name,
      description,
      short_description,
      original_price,
      discount_percentage,
      category_id,
      brand_id,
      stock_quantity,
      is_featured,
      is_trending,
      is_bestseller,
      is_active,
      images
    } = req.body;

    const [existing] = await pool.query('SELECT * FROM products WHERE id = ?', [productId]);
    if (existing.length === 0) {
      return res.status(404).json({ success: false, message: 'Product not found.' });
    }

    const current = existing[0];
    const origPrice = original_price !== undefined ? parseFloat(original_price) : parseFloat(current.original_price);
    const discount = discount_percentage !== undefined ? parseFloat(discount_percentage) : parseFloat(current.discount_percentage);
    const sellingPrice = parseFloat((origPrice * (1 - discount / 100)).toFixed(2));

    let jsonImages = current.images;
    if (images !== undefined) {
      jsonImages = JSON.stringify(Array.isArray(images) ? images : [images]);
    }

    await pool.query(
      `UPDATE products SET
         name = COALESCE(?, name),
         description = COALESCE(?, description),
         short_description = COALESCE(?, short_description),
         original_price = ?,
         discount_percentage = ?,
         selling_price = ?,
         category_id = COALESCE(?, category_id),
         brand_id = COALESCE(?, brand_id),
         stock_quantity = COALESCE(?, stock_quantity),
         is_featured = COALESCE(?, is_featured),
         is_trending = COALESCE(?, is_trending),
         is_bestseller = COALESCE(?, is_bestseller),
         is_active = COALESCE(?, is_active),
         images = ?
       WHERE id = ?`,
      [
        name ? name.trim() : null,
        description || null,
        short_description || null,
        origPrice,
        discount,
        sellingPrice,
        category_id ? parseInt(category_id, 10) : null,
        brand_id ? parseInt(brand_id, 10) : null,
        stock_quantity !== undefined ? parseInt(stock_quantity, 10) : null,
        is_featured !== undefined ? (is_featured ? 1 : 0) : null,
        is_trending !== undefined ? (is_trending ? 1 : 0) : null,
        is_bestseller !== undefined ? (is_bestseller ? 1 : 0) : null,
        is_active !== undefined ? (is_active ? 1 : 0) : null,
        jsonImages,
        productId
      ]
    );

    return res.status(200).json({
      success: true,
      message: 'Product updated successfully!'
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Admin: Delete a product
 * DELETE /api/admin/products/:id
 */
exports.deleteProduct = async (req, res, next) => {
  try {
    const productId = parseInt(req.params.id, 10);
    // Soft delete: sets is_active = 0 to preserve foreign key constraints with orders
    const [result] = await pool.query('UPDATE products SET is_active = 0 WHERE id = ?', [productId]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: 'Product not found.' });
    }
    return res.status(200).json({ success: true, message: 'Product removed from catalog.' });
  } catch (error) {
    next(error);
  }
};

/**
 * Admin: Get all orders with status filter & pagination
 * GET /api/admin/orders
 */
exports.getAllOrders = async (req, res, next) => {
  try {
    const { page = 1, limit = 15, status, search } = req.query;
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 15));
    const offset = (pageNum - 1) * limitNum;

    let whereClauses = ['1=1'];
    let params = [];

    if (status && status !== 'all') {
      whereClauses.push('o.order_status = ?');
      params.push(status);
    }

    if (search && search.trim()) {
      whereClauses.push('(o.order_number LIKE ? OR o.customer_name LIKE ? OR o.customer_email LIKE ?)');
      params.push(`%${search.trim()}%`, `%${search.trim()}%`, `%${search.trim()}%`);
    }

    const whereSQL = whereClauses.join(' AND ');

    const [countRows] = await pool.query(`SELECT COUNT(*) AS total FROM orders o WHERE ${whereSQL}`, params);
    const totalOrders = countRows[0].total;
    const totalPages = Math.ceil(totalOrders / limitNum) || 1;

    const [orders] = await pool.query(
      `SELECT o.*
       FROM orders o
       WHERE ${whereSQL}
       ORDER BY o.created_at DESC
       LIMIT ? OFFSET ?`,
      [...params, limitNum, offset]
    );

    const populatedOrders = await Promise.all(
      orders.map(async (order) => {
        const [items] = await pool.query(
          'SELECT id, product_id, product_name, product_image, price, quantity, total_price FROM order_items WHERE order_id = ?',
          [order.id]
        );
        return { ...order, items };
      })
    );

    return res.status(200).json({
      success: true,
      orders: populatedOrders,
      pagination: {
        currentPage: pageNum,
        totalPages,
        totalOrders,
        limit: limitNum
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Admin: Update order status (with stock restoration on cancellation)
 * PUT /api/admin/orders/:id/status
 */
exports.updateOrderStatus = async (req, res, next) => {
  const connection = await pool.getConnection();
  try {
    const orderId = parseInt(req.params.id, 10);
    const { status } = req.body;

    const validStatuses = ['Pending', 'Confirmed', 'Processing', 'Shipped', 'Out for Delivery', 'Delivered', 'Cancelled'];
    if (!validStatuses.includes(status)) {
      connection.release();
      return res.status(400).json({
        success: false,
        message: `Invalid status. Must be one of: ${validStatuses.join(', ')}`
      });
    }

    const [rows] = await connection.query('SELECT id, order_status FROM orders WHERE id = ?', [orderId]);
    if (rows.length === 0) {
      connection.release();
      return res.status(404).json({ success: false, message: 'Order not found.' });
    }

    const currentStatus = rows[0].order_status;
    if (currentStatus === status) {
      connection.release();
      return res.status(200).json({ success: true, message: 'Status is already set to ' + status });
    }

    await connection.beginTransaction();

    // If order is transitioning to Cancelled, restore stock
    if (status === 'Cancelled' && currentStatus !== 'Cancelled') {
      const [items] = await connection.query('SELECT product_id, quantity FROM order_items WHERE order_id = ?', [orderId]);
      for (const item of items) {
        await connection.query('UPDATE products SET stock_quantity = stock_quantity + ? WHERE id = ?', [item.quantity, item.product_id]);
      }
    }

    // Determine payment_status
    let paymentStatusUpdate = 'pending';
    if (status === 'Delivered') {
      paymentStatusUpdate = 'paid';
    } else if (status === 'Cancelled') {
      paymentStatusUpdate = 'cancelled';
    }

    await connection.query(
      'UPDATE orders SET order_status = ?, payment_status = ? WHERE id = ?',
      [status, paymentStatusUpdate, orderId]
    );

    await connection.commit();
    connection.release();

    return res.status(200).json({
      success: true,
      message: `Order #${orderId} status updated to ${status}.`
    });
  } catch (error) {
    await connection.rollback();
    connection.release();
    next(error);
  }
};

/**
 * Admin: Get all users/customers with stats
 * GET /api/admin/users
 */
exports.getAllUsers = async (req, res, next) => {
  try {
    const { page = 1, limit = 20, search } = req.query;
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
    const offset = (pageNum - 1) * limitNum;

    let whereClause = "WHERE u.role = 'user'";
    let params = [];

    if (search && search.trim()) {
      whereClause += ' AND (u.name LIKE ? OR u.email LIKE ? OR u.phone LIKE ?)';
      params.push(`%${search.trim()}%`, `%${search.trim()}%`, `%${search.trim()}%`);
    }

    const [countRows] = await pool.query(`SELECT COUNT(*) AS total FROM users u ${whereClause}`, params);
    const totalUsers = countRows[0].total;
    const totalPages = Math.ceil(totalUsers / limitNum) || 1;

    const [users] = await pool.query(
      `SELECT
         u.id, u.name, u.email, u.role, u.avatar, u.phone, u.status, u.created_at,
         COUNT(o.id) AS total_orders,
         COALESCE(SUM(CASE WHEN o.order_status = 'Delivered' THEN o.total_amount ELSE 0 END), 0) AS total_spent
       FROM users u
       LEFT JOIN orders o ON u.id = o.user_id
       ${whereClause}
       GROUP BY u.id
       ORDER BY u.created_at DESC
       LIMIT ? OFFSET ?`,
      [...params, limitNum, offset]
    );

    return res.status(200).json({
      success: true,
      users,
      pagination: {
        currentPage: pageNum,
        totalPages,
        totalUsers,
        limit: limitNum
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Admin: Toggle user status (active / suspended)
 * PUT /api/admin/users/:id/status
 */
exports.updateUserStatus = async (req, res, next) => {
  try {
    const targetUserId = parseInt(req.params.id, 10);
    const { status } = req.body;

    if (!['active', 'suspended', 'inactive'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid status value.' });
    }

    // Prevent admin from suspending themselves
    if (targetUserId === req.user.id) {
      return res.status(400).json({ success: false, message: 'Cannot modify your own administrator account status.' });
    }

    await pool.query('UPDATE users SET status = ? WHERE id = ?', [status, targetUserId]);
    return res.status(200).json({ success: true, message: `User status changed to ${status}.` });
  } catch (error) {
    next(error);
  }
};
