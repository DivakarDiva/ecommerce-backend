/**
 * ShopSphere - Order Management Controller
 * Handles Cash on Delivery (COD) checkout, MySQL transaction-safe order placement,
 * stock reservation/restoration, order tracking, and status cancellation validations.
 */

const pool = require('../config/db');

/**
 * Generate a unique, professional Order Number
 * Format: ORD-YYYYMMDD-RANDOMHEX
 */
function generateOrderNumber() {
  const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const randomSuffix = Math.random().toString(36).substring(2, 7).toUpperCase();
  return `ORD-${dateStr}-${randomSuffix}`;
}

/**
 * Place a Cash on Delivery (COD) Order
 * POST /api/orders
 */
exports.createOrder = async (req, res, next) => {
  const connection = await pool.getConnection();
  try {
    const userId = req.user.id;
    const {
      customer_name,
      customer_email,
      customer_phone,
      shipping_address,
      city,
      state,
      pin_code,
      notes
    } = req.body;

    // 1. Validate customer checkout details
    if (!customer_name || !customer_email || !customer_phone || !shipping_address || !city || !state || !pin_code) {
      connection.release();
      return res.status(400).json({
        success: false,
        message: 'All shipping fields (Name, Phone, Email, Address, City, State, PIN code) are required.'
      });
    }

    // 2. Fetch user's active cart items
    const [cartRows] = await connection.query('SELECT id FROM carts WHERE user_id = ?', [userId]);
    if (cartRows.length === 0) {
      connection.release();
      return res.status(400).json({ success: false, message: 'Shopping cart not found.' });
    }
    const cartId = cartRows[0].id;

    const [items] = await connection.query(
      `SELECT ci.product_id, ci.quantity, p.name, p.selling_price, p.stock_quantity, p.is_active, p.images
       FROM cart_items ci
       JOIN products p ON ci.product_id = p.id
       WHERE ci.cart_id = ?`,
      [cartId]
    );

    if (items.length === 0) {
      connection.release();
      return res.status(400).json({ success: false, message: 'Your shopping cart is empty. Add items before checking out.' });
    }

    // Begin ACID MySQL Transaction
    await connection.beginTransaction();

    let subtotal = 0;
    const validatedOrderItems = [];

    // 3. Lock & validate stock for each product in the cart
    for (const item of items) {
      const [productRows] = await connection.query(
        'SELECT id, name, selling_price, stock_quantity, is_active, images FROM products WHERE id = ? FOR UPDATE',
        [item.product_id]
      );

      if (productRows.length === 0 || !productRows[0].is_active) {
        await connection.rollback();
        connection.release();
        return res.status(400).json({
          success: false,
          message: `Product "${item.name}" is no longer available.`
        });
      }

      const currentProduct = productRows[0];

      if (currentProduct.stock_quantity < item.quantity) {
        await connection.rollback();
        connection.release();
        return res.status(400).json({
          success: false,
          message: `Insufficient stock for "${currentProduct.name}". Only ${currentProduct.stock_quantity} available.`
        });
      }

      const unitPrice = parseFloat(currentProduct.selling_price);
      const lineTotal = unitPrice * item.quantity;
      subtotal += lineTotal;

      let imgUrl = '';
      if (currentProduct.images) {
        try {
          const parsed = typeof currentProduct.images === 'string' ? JSON.parse(currentProduct.images) : currentProduct.images;
          imgUrl = Array.isArray(parsed) ? parsed[0] : parsed;
        } catch {
          imgUrl = currentProduct.images;
        }
      }

      validatedOrderItems.push({
        productId: currentProduct.id,
        name: currentProduct.name,
        image: imgUrl || 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=400&q=80',
        price: unitPrice,
        quantity: item.quantity,
        totalPrice: parseFloat(lineTotal.toFixed(2))
      });
    }

    // 4. Calculate final totals (Free shipping over $50)
    const deliveryCharge = subtotal >= 50 ? 0.00 : 5.00;
    const discountAmount = 0.00;
    const totalAmount = parseFloat((subtotal + deliveryCharge - discountAmount).toFixed(2));
    const orderNumber = generateOrderNumber();

    // 5. Insert Order Record
    const [orderInsert] = await connection.query(
      `INSERT INTO orders (
        order_number, user_id, customer_name, customer_email, customer_phone,
        shipping_address, city, state, pin_code, subtotal, delivery_charge,
        discount_amount, total_amount, payment_method, payment_status, order_status, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Cash on Delivery', 'pending', 'Pending', ?)`,
      [
        orderNumber,
        userId,
        customer_name.trim(),
        customer_email.trim().toLowerCase(),
        customer_phone.trim(),
        shipping_address.trim(),
        city.trim(),
        state.trim(),
        pin_code.trim(),
        subtotal.toFixed(2),
        deliveryCharge.toFixed(2),
        discountAmount.toFixed(2),
        totalAmount.toFixed(2),
        notes ? notes.trim() : null
      ]
    );

    const orderId = orderInsert.insertId;

    // 6. Insert Order Items & Decrement Inventory Stock
    for (const item of validatedOrderItems) {
      await connection.query(
        `INSERT INTO order_items (order_id, product_id, product_name, product_image, price, quantity, total_price)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [orderId, item.productId, item.name, item.image, item.price, item.quantity, item.totalPrice]
      );

      // Decrement product inventory
      await connection.query(
        'UPDATE products SET stock_quantity = stock_quantity - ? WHERE id = ?',
        [item.quantity, item.productId]
      );
    }

    // 7. Clear user's shopping cart
    await connection.query('DELETE FROM cart_items WHERE cart_id = ?', [cartId]);

    // Commit Transaction
    await connection.commit();
    connection.release();

    return res.status(201).json({
      success: true,
      message: 'Order placed successfully with Cash on Delivery (COD)!',
      order: {
        id: orderId,
        orderNumber,
        totalAmount,
        paymentMethod: 'Cash on Delivery',
        paymentStatus: 'pending',
        orderStatus: 'Pending',
        itemsCount: validatedOrderItems.length,
        items: validatedOrderItems
      }
    });
  } catch (error) {
    await connection.rollback();
    connection.release();
    next(error);
  }
};

/**
 * Get authenticated user's order history
 * GET /api/orders/my-orders
 */
exports.getMyOrders = async (req, res, next) => {
  try {
    const userId = req.user.id;
    const { page = 1, limit = 10 } = req.query;
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 10));
    const offset = (pageNum - 1) * limitNum;

    const [countRows] = await pool.query('SELECT COUNT(*) AS total FROM orders WHERE user_id = ?', [userId]);
    const totalOrders = countRows[0].total;
    const totalPages = Math.ceil(totalOrders / limitNum) || 1;

    const [orders] = await pool.query(
      `SELECT * FROM orders
       WHERE user_id = ?
       ORDER BY created_at DESC
       LIMIT ? OFFSET ?`,
      [userId, limitNum, offset]
    );

    // Fetch items for each order
    const populatedOrders = await Promise.all(
      orders.map(async (order) => {
        const [items] = await pool.query(
          `SELECT id, product_id, product_name, product_image, price, quantity, total_price
           FROM order_items
           WHERE order_id = ?`,
          [order.id]
        );
        return {
          ...order,
          items
        };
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
 * Get single order details by ID or order_number
 * GET /api/orders/:identifier
 */
exports.getOrderDetails = async (req, res, next) => {
  try {
    const { identifier } = req.params;
    const isId = !isNaN(identifier);

    let query = 'SELECT * FROM orders WHERE ';
    let params = [];

    if (isId) {
      query += 'id = ?';
      params.push(parseInt(identifier, 10));
    } else {
      query += 'order_number = ?';
      params.push(identifier);
    }

    // Role check: Normal users can only see their own orders
    if (req.user.role !== 'admin') {
      query += ' AND user_id = ?';
      params.push(req.user.id);
    }

    const [rows] = await pool.query(query, params);
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Order not found.' });
    }

    const order = rows[0];

    const [items] = await pool.query(
      `SELECT oi.*, p.slug AS product_slug
       FROM order_items oi
       LEFT JOIN products p ON oi.product_id = p.id
       WHERE oi.order_id = ?`,
      [order.id]
    );

    // Define timeline stages
    const statuses = ['Pending', 'Confirmed', 'Processing', 'Shipped', 'Out for Delivery', 'Delivered'];
    const currentIdx = statuses.indexOf(order.order_status);
    const isCancelled = order.order_status === 'Cancelled';

    const timeline = statuses.map((status, index) => ({
      status,
      completed: !isCancelled && index <= currentIdx,
      current: !isCancelled && index === currentIdx
    }));

    return res.status(200).json({
      success: true,
      order: {
        ...order,
        items,
        isCancelled,
        canCancel: ['Pending', 'Confirmed', 'Processing'].includes(order.order_status),
        timeline
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Cancel an order and restore inventory stock
 * POST /api/orders/:id/cancel
 */
exports.cancelOrder = async (req, res, next) => {
  const connection = await pool.getConnection();
  try {
    const orderId = parseInt(req.params.id, 10);
    const userId = req.user.id;
    const isAdmin = req.user.role === 'admin';

    // Verify order eligibility
    let checkQuery = 'SELECT id, order_status, user_id FROM orders WHERE id = ?';
    let params = [orderId];
    if (!isAdmin) {
      checkQuery += ' AND user_id = ?';
      params.push(userId);
    }

    const [orderRows] = await connection.query(checkQuery, params);
    if (orderRows.length === 0) {
      connection.release();
      return res.status(404).json({ success: false, message: 'Order not found.' });
    }

    const order = orderRows[0];

    // Status validation
    if (order.order_status === 'Cancelled') {
      connection.release();
      return res.status(400).json({ success: false, message: 'Order is already cancelled.' });
    }

    if (['Shipped', 'Out for Delivery', 'Delivered'].includes(order.order_status)) {
      connection.release();
      return res.status(400).json({
        success: false,
        message: `Order cannot be cancelled because it is already ${order.order_status.toLowerCase()}.`
      });
    }

    // Begin cancellation transaction
    await connection.beginTransaction();

    // 1. Fetch order items to restore stock
    const [items] = await connection.query(
      'SELECT product_id, quantity FROM order_items WHERE order_id = ?',
      [orderId]
    );

    // 2. Restore stock for each product
    for (const item of items) {
      await connection.query(
        'UPDATE products SET stock_quantity = stock_quantity + ? WHERE id = ?',
        [item.quantity, item.product_id]
      );
    }

    // 3. Update order status
    await connection.query(
      "UPDATE orders SET order_status = 'Cancelled', payment_status = 'cancelled' WHERE id = ?",
      [orderId]
    );

    await connection.commit();
    connection.release();

    return res.status(200).json({
      success: true,
      message: 'Order has been successfully cancelled and stock has been restored.'
    });
  } catch (error) {
    await connection.rollback();
    connection.release();
    next(error);
  }
};
