/**
 * ShopSphere - Product Controller
 * Real SQL queries with parameterized filters, server-side pagination, sorting and full catalog discovery.
 */

const pool = require('../config/db');

/**
 * Helper to safely parse images column into a JavaScript array
 */
function parseProductImages(product) {
  if (!product) return product;
  let parsedImages = [];
  if (product.images) {
    if (Array.isArray(product.images)) {
      parsedImages = product.images;
    } else if (typeof product.images === 'string') {
      try {
        parsedImages = JSON.parse(product.images);
      } catch {
        parsedImages = [product.images];
      }
    }
  }
  if (!Array.isArray(parsedImages) || parsedImages.length === 0) {
    parsedImages = ['https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=800&q=80'];
  }
  return {
    ...product,
    images: parsedImages
  };
}

/**
 * List products with multi-filter, search, sorting, and server-side pagination
 * GET /api/products
 */
exports.getProducts = async (req, res, next) => {
  try {
    const {
      page = 1,
      limit = 12,
      category,
      brand,
      min_price,
      max_price,
      rating,
      discount,
      in_stock,
      search,
      sort = 'newest'
    } = req.query;

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 12));
    const offset = (pageNum - 1) * limitNum;

    // Build dynamic SQL query with parameterized bindings
    let whereClauses = ['p.is_active = 1'];
    let queryParams = [];

    // 1. Category Filter (slug or ID)
    if (category && category !== 'all') {
      if (!isNaN(category)) {
        whereClauses.push('p.category_id = ?');
        queryParams.push(parseInt(category, 10));
      } else {
        whereClauses.push('c.slug = ?');
        queryParams.push(category);
      }
    }

    // 2. Brand Filter (slug, ID, or comma-separated list)
    if (brand && brand !== 'all') {
      const brandsArray = brand.split(',').map(b => b.trim()).filter(Boolean);
      if (brandsArray.length === 1) {
        if (!isNaN(brandsArray[0])) {
          whereClauses.push('p.brand_id = ?');
          queryParams.push(parseInt(brandsArray[0], 10));
        } else {
          whereClauses.push('b.slug = ?');
          queryParams.push(brandsArray[0]);
        }
      } else if (brandsArray.length > 1) {
        const placeholders = brandsArray.map(() => '?').join(',');
        whereClauses.push(`b.slug IN (${placeholders})`);
        queryParams.push(...brandsArray);
      }
    }

    // 3. Min Price Filter
    if (min_price !== undefined && min_price !== '') {
      const minVal = parseFloat(min_price);
      if (!isNaN(minVal)) {
        whereClauses.push('p.selling_price >= ?');
        queryParams.push(minVal);
      }
    }

    // 4. Max Price Filter
    if (max_price !== undefined && max_price !== '') {
      const maxVal = parseFloat(max_price);
      if (!isNaN(maxVal)) {
        whereClauses.push('p.selling_price <= ?');
        queryParams.push(maxVal);
      }
    }

    // 5. Rating Filter (e.g. 4+ stars)
    if (rating !== undefined && rating !== '') {
      const ratingVal = parseFloat(rating);
      if (!isNaN(ratingVal)) {
        whereClauses.push('p.rating >= ?');
        queryParams.push(ratingVal);
      }
    }

    // 6. Discount Filter (e.g. 10%+ off)
    if (discount !== undefined && discount !== '') {
      const discountVal = parseFloat(discount);
      if (!isNaN(discountVal)) {
        whereClauses.push('p.discount_percentage >= ?');
        queryParams.push(discountVal);
      }
    }

    // 7. Stock Availability Filter
    if (in_stock === 'true' || in_stock === true || in_stock === '1') {
      whereClauses.push('p.stock_quantity > 0');
    }

    // 8. Keyword Search (name, description, brand name, category name)
    if (search && search.trim() !== '') {
      const searchTerm = `%${search.trim()}%`;
      whereClauses.push('(p.name LIKE ? OR p.short_description LIKE ? OR p.description LIKE ? OR b.name LIKE ? OR c.name LIKE ?)');
      queryParams.push(searchTerm, searchTerm, searchTerm, searchTerm, searchTerm);
    }

    const whereSQL = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

    // Count Total Products for Pagination
    const countQuery = `
      SELECT COUNT(p.id) AS total
      FROM products p
      JOIN categories c ON p.category_id = c.id
      JOIN brands b ON p.brand_id = b.id
      ${whereSQL}
    `;

    const [countRows] = await pool.query(countQuery, queryParams);
    const totalProducts = countRows[0]?.total || 0;
    const totalPages = Math.ceil(totalProducts / limitNum) || 1;

    // Dynamic Sorting
    let orderBySQL = 'p.created_at DESC';
    switch (sort) {
      case 'price_asc':
        orderBySQL = 'p.selling_price ASC';
        break;
      case 'price_desc':
        orderBySQL = 'p.selling_price DESC';
        break;
      case 'popular':
        orderBySQL = 'p.review_count DESC, p.rating DESC';
        break;
      case 'rating':
        orderBySQL = 'p.rating DESC, p.review_count DESC';
        break;
      case 'discount':
        orderBySQL = 'p.discount_percentage DESC';
        break;
      case 'newest':
      default:
        orderBySQL = 'p.created_at DESC';
        break;
    }

    // Fetch Paginated Products
    const productsQuery = `
      SELECT
        p.id,
        p.name,
        p.slug,
        p.short_description,
        p.description,
        p.original_price,
        p.discount_percentage,
        p.selling_price,
        p.stock_quantity,
        p.rating,
        p.review_count,
        p.is_featured,
        p.is_trending,
        p.is_bestseller,
        p.images,
        p.created_at,
        c.id AS category_id,
        c.name AS category_name,
        c.slug AS category_slug,
        b.id AS brand_id,
        b.name AS brand_name,
        b.slug AS brand_slug
      FROM products p
      JOIN categories c ON p.category_id = c.id
      JOIN brands b ON p.brand_id = b.id
      ${whereSQL}
      ORDER BY ${orderBySQL}
      LIMIT ? OFFSET ?
    `;

    // mysql2 expects numbers for LIMIT/OFFSET
    const queryParamsWithPagination = [...queryParams, limitNum, offset];
    const [productsRows] = await pool.query(productsQuery, queryParamsWithPagination);

    const formattedProducts = productsRows.map(parseProductImages);

    return res.status(200).json({
      success: true,
      products: formattedProducts,
      pagination: {
        currentPage: pageNum,
        totalPages,
        totalProducts,
        limit: limitNum,
        hasNextPage: pageNum < totalPages,
        hasPrevPage: pageNum > 1
      },
      filters: {
        category: category || null,
        brand: brand || null,
        min_price: min_price || null,
        max_price: max_price || null,
        rating: rating || null,
        discount: discount || null,
        in_stock: in_stock || null,
        search: search || null,
        sort
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Get single product by slug or id
 * GET /api/products/:identifier
 */
exports.getProductByIdentifier = async (req, res, next) => {
  try {
    const { identifier } = req.params;
    const isId = !isNaN(identifier);

    const query = `
      SELECT
        p.*,
        c.id AS category_id,
        c.name AS category_name,
        c.slug AS category_slug,
        b.id AS brand_id,
        b.name AS brand_name,
        b.slug AS brand_slug,
        b.logo AS brand_logo
      FROM products p
      JOIN categories c ON p.category_id = c.id
      JOIN brands b ON p.brand_id = b.id
      WHERE (p.id = ? OR p.slug = ?) AND p.is_active = 1
      LIMIT 1
    `;

    const [rows] = await pool.query(query, [isId ? parseInt(identifier, 10) : 0, identifier]);

    if (rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Product not found.'
      });
    }

    const product = parseProductImages(rows[0]);

    // Fetch recent reviews for this product
    const [reviews] = await pool.query(
      `SELECT r.id, r.rating, r.title, r.comment, r.created_at, u.name AS user_name, u.avatar AS user_avatar
       FROM reviews r
       JOIN users u ON r.user_id = u.id
       WHERE r.product_id = ?
       ORDER BY r.created_at DESC
       LIMIT 10`,
      [product.id]
    );

    return res.status(200).json({
      success: true,
      product: {
        ...product,
        reviews
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Get related products (same category)
 * GET /api/products/:id/related
 */
exports.getRelatedProducts = async (req, res, next) => {
  try {
    const productId = parseInt(req.params.id, 10);
    const [target] = await pool.query('SELECT category_id FROM products WHERE id = ?', [productId]);
    if (target.length === 0) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }

    const categoryId = target[0].category_id;
    const [rows] = await pool.query(
      `SELECT p.*, c.name AS category_name, b.name AS brand_name
       FROM products p
       JOIN categories c ON p.category_id = c.id
       JOIN brands b ON p.brand_id = b.id
       WHERE p.category_id = ? AND p.id != ? AND p.is_active = 1
       ORDER BY p.rating DESC, p.created_at DESC
       LIMIT 4`,
      [categoryId, productId]
    );

    return res.status(200).json({
      success: true,
      products: rows.map(parseProductImages)
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Get homepage collections: Featured, Trending, Best Sellers, New Arrivals
 * GET /api/products/collections/curated
 */
exports.getCuratedCollections = async (req, res, next) => {
  try {
    const baseFields = `
      p.id, p.name, p.slug, p.short_description, p.original_price,
      p.discount_percentage, p.selling_price, p.stock_quantity,
      p.rating, p.review_count, p.is_featured, p.is_trending, p.is_bestseller,
      p.images, c.name AS category_name, b.name AS brand_name
    `;

    const [featured] = await pool.query(
      `SELECT ${baseFields} FROM products p
       JOIN categories c ON p.category_id = c.id
       JOIN brands b ON p.brand_id = b.id
       WHERE p.is_featured = 1 AND p.is_active = 1
       ORDER BY p.rating DESC LIMIT 8`
    );

    const [trending] = await pool.query(
      `SELECT ${baseFields} FROM products p
       JOIN categories c ON p.category_id = c.id
       JOIN brands b ON p.brand_id = b.id
       WHERE p.is_trending = 1 AND p.is_active = 1
       ORDER BY p.review_count DESC LIMIT 8`
    );

    const [bestSellers] = await pool.query(
      `SELECT ${baseFields} FROM products p
       JOIN categories c ON p.category_id = c.id
       JOIN brands b ON p.brand_id = b.id
       WHERE p.is_bestseller = 1 AND p.is_active = 1
       ORDER BY p.rating DESC LIMIT 8`
    );

    const [newArrivals] = await pool.query(
      `SELECT ${baseFields} FROM products p
       JOIN categories c ON p.category_id = c.id
       JOIN brands b ON p.brand_id = b.id
       WHERE p.is_active = 1
       ORDER BY p.created_at DESC LIMIT 8`
    );

    return res.status(200).json({
      success: true,
      collections: {
        featured: featured.map(parseProductImages),
        trending: trending.map(parseProductImages),
        bestSellers: bestSellers.map(parseProductImages),
        newArrivals: newArrivals.map(parseProductImages)
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Get list of active categories with product counts
 * GET /api/products/meta/categories
 */
exports.getCategories = async (req, res, next) => {
  try {
    const [rows] = await pool.query(`
      SELECT c.*, COUNT(p.id) AS product_count
      FROM categories c
      LEFT JOIN products p ON c.id = p.category_id AND p.is_active = 1
      WHERE c.is_active = 1
      GROUP BY c.id
      ORDER BY c.name ASC
    `);
    return res.status(200).json({ success: true, categories: rows });
  } catch (error) {
    next(error);
  }
};

/**
 * Get list of active brands with product counts
 * GET /api/products/meta/brands
 */
exports.getBrands = async (req, res, next) => {
  try {
    const [rows] = await pool.query(`
      SELECT b.*, COUNT(p.id) AS product_count
      FROM brands b
      LEFT JOIN products p ON b.id = p.brand_id AND p.is_active = 1
      WHERE b.is_active = 1
      GROUP BY b.id
      ORDER BY b.name ASC
    `);
    return res.status(200).json({ success: true, brands: rows });
  } catch (error) {
    next(error);
  }
};
