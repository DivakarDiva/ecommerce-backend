/**
 * ShopSphere - Self-Contained Cloud Database Initializer
 * Creates all 10 tables inside the currently connected MySQL database (e.g., Aiven's `defaultdb`)
 * and seeds initial products, categories, brands, and accounts if empty.
 */

const CREATE_TABLE_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS \`users\` (
    \`id\` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    \`name\` VARCHAR(150) NOT NULL,
    \`email\` VARCHAR(191) NOT NULL,
    \`password\` VARCHAR(255) DEFAULT NULL,
    \`google_id\` VARCHAR(255) DEFAULT NULL,
    \`avatar\` VARCHAR(500) DEFAULT NULL,
    \`role\` ENUM('user', 'admin') NOT NULL DEFAULT 'user',
    \`phone\` VARCHAR(20) DEFAULT NULL,
    \`status\` ENUM('active', 'inactive', 'suspended') NOT NULL DEFAULT 'active',
    \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (\`id\`),
    UNIQUE KEY \`idx_users_email\` (\`email\`),
    UNIQUE KEY \`idx_users_google_id\` (\`google_id\`),
    INDEX \`idx_users_role\` (\`role\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS \`categories\` (
    \`id\` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    \`name\` VARCHAR(100) NOT NULL,
    \`slug\` VARCHAR(120) NOT NULL,
    \`description\` TEXT DEFAULT NULL,
    \`image\` VARCHAR(500) DEFAULT NULL,
    \`is_active\` TINYINT(1) NOT NULL DEFAULT 1,
    \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (\`id\`),
    UNIQUE KEY \`idx_categories_slug\` (\`slug\`),
    UNIQUE KEY \`idx_categories_name\` (\`name\`),
    INDEX \`idx_categories_active\` (\`is_active\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS \`brands\` (
    \`id\` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    \`name\` VARCHAR(100) NOT NULL,
    \`slug\` VARCHAR(120) NOT NULL,
    \`logo\` VARCHAR(500) DEFAULT NULL,
    \`description\` TEXT DEFAULT NULL,
    \`is_active\` TINYINT(1) NOT NULL DEFAULT 1,
    \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (\`id\`),
    UNIQUE KEY \`idx_brands_slug\` (\`slug\`),
    UNIQUE KEY \`idx_brands_name\` (\`name\`),
    INDEX \`idx_brands_active\` (\`is_active\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS \`products\` (
    \`id\` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    \`name\` VARCHAR(255) NOT NULL,
    \`slug\` VARCHAR(280) NOT NULL,
    \`description\` LONGTEXT NOT NULL,
    \`short_description\` TEXT DEFAULT NULL,
    \`original_price\` DECIMAL(10,2) NOT NULL,
    \`discount_percentage\` DECIMAL(5,2) NOT NULL DEFAULT 0.00,
    \`selling_price\` DECIMAL(10,2) NOT NULL,
    \`category_id\` INT UNSIGNED NOT NULL,
    \`brand_id\` INT UNSIGNED NOT NULL,
    \`stock_quantity\` INT NOT NULL DEFAULT 0,
    \`rating\` DECIMAL(3,2) NOT NULL DEFAULT 0.00,
    \`review_count\` INT UNSIGNED NOT NULL DEFAULT 0,
    \`is_featured\` TINYINT(1) NOT NULL DEFAULT 0,
    \`is_trending\` TINYINT(1) NOT NULL DEFAULT 0,
    \`is_bestseller\` TINYINT(1) NOT NULL DEFAULT 0,
    \`is_active\` TINYINT(1) NOT NULL DEFAULT 1,
    \`images\` JSON DEFAULT NULL,
    \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (\`id\`),
    UNIQUE KEY \`idx_products_slug\` (\`slug\`),
    INDEX \`idx_products_category\` (\`category_id\`),
    INDEX \`idx_products_brand\` (\`brand_id\`),
    INDEX \`idx_products_selling_price\` (\`selling_price\`),
    INDEX \`idx_products_rating\` (\`rating\`),
    INDEX \`idx_products_created_at\` (\`created_at\`),
    INDEX \`idx_products_featured\` (\`is_featured\`),
    INDEX \`idx_products_trending\` (\`is_trending\`),
    INDEX \`idx_products_bestseller\` (\`is_bestseller\`),
    INDEX \`idx_products_active\` (\`is_active\`),
    FULLTEXT KEY \`ft_product_search\` (\`name\`, \`description\`, \`short_description\`),
    CONSTRAINT \`fk_products_category\` FOREIGN KEY (\`category_id\`) REFERENCES \`categories\` (\`id\`) ON UPDATE CASCADE,
    CONSTRAINT \`fk_products_brand\` FOREIGN KEY (\`brand_id\`) REFERENCES \`brands\` (\`id\`) ON UPDATE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS \`carts\` (
    \`id\` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    \`user_id\` INT UNSIGNED NOT NULL,
    \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (\`id\`),
    UNIQUE KEY \`idx_carts_user\` (\`user_id\`),
    CONSTRAINT \`fk_carts_user\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\` (\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS \`cart_items\` (
    \`id\` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    \`cart_id\` INT UNSIGNED NOT NULL,
    \`product_id\` INT UNSIGNED NOT NULL,
    \`quantity\` INT UNSIGNED NOT NULL DEFAULT 1,
    \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (\`id\`),
    UNIQUE KEY \`idx_cart_items_unique\` (\`cart_id\`, \`product_id\`),
    INDEX \`idx_cart_items_cart\` (\`cart_id\`),
    INDEX \`idx_cart_items_product\` (\`product_id\`),
    CONSTRAINT \`fk_cart_items_cart\` FOREIGN KEY (\`cart_id\`) REFERENCES \`carts\` (\`id\`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT \`fk_cart_items_product\` FOREIGN KEY (\`product_id\`) REFERENCES \`products\` (\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS \`addresses\` (
    \`id\` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    \`user_id\` INT UNSIGNED NOT NULL,
    \`full_name\` VARCHAR(150) NOT NULL,
    \`phone\` VARCHAR(20) NOT NULL,
    \`address_line\` VARCHAR(255) NOT NULL,
    \`city\` VARCHAR(100) NOT NULL,
    \`state\` VARCHAR(100) NOT NULL,
    \`pin_code\` VARCHAR(20) NOT NULL,
    \`is_default\` TINYINT(1) NOT NULL DEFAULT 0,
    \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (\`id\`),
    INDEX \`idx_addresses_user\` (\`user_id\`),
    CONSTRAINT \`fk_addresses_user\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\` (\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS \`orders\` (
    \`id\` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    \`order_number\` VARCHAR(60) NOT NULL,
    \`user_id\` INT UNSIGNED NOT NULL,
    \`customer_name\` VARCHAR(150) NOT NULL,
    \`customer_email\` VARCHAR(191) NOT NULL,
    \`customer_phone\` VARCHAR(20) NOT NULL,
    \`shipping_address\` TEXT NOT NULL,
    \`city\` VARCHAR(100) NOT NULL,
    \`state\` VARCHAR(100) NOT NULL,
    \`pin_code\` VARCHAR(20) NOT NULL,
    \`subtotal\` DECIMAL(10,2) NOT NULL,
    \`delivery_charge\` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    \`discount_amount\` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    \`total_amount\` DECIMAL(10,2) NOT NULL,
    \`payment_method\` VARCHAR(30) NOT NULL DEFAULT 'Cash on Delivery',
    \`payment_status\` ENUM('pending', 'paid', 'cancelled') NOT NULL DEFAULT 'pending',
    \`order_status\` ENUM('Pending', 'Confirmed', 'Processing', 'Shipped', 'Out for Delivery', 'Delivered', 'Cancelled') NOT NULL DEFAULT 'Pending',
    \`notes\` TEXT DEFAULT NULL,
    \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (\`id\`),
    UNIQUE KEY \`idx_orders_order_number\` (\`order_number\`),
    INDEX \`idx_orders_user\` (\`user_id\`),
    INDEX \`idx_orders_status\` (\`order_status\`),
    INDEX \`idx_orders_created_at\` (\`created_at\`),
    CONSTRAINT \`fk_orders_user\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\` (\`id\`) ON UPDATE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS \`order_items\` (
    \`id\` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    \`order_id\` INT UNSIGNED NOT NULL,
    \`product_id\` INT UNSIGNED NOT NULL,
    \`product_name\` VARCHAR(255) NOT NULL,
    \`product_image\` VARCHAR(500) DEFAULT NULL,
    \`price\` DECIMAL(10,2) NOT NULL,
    \`quantity\` INT UNSIGNED NOT NULL,
    \`total_price\` DECIMAL(10,2) NOT NULL,
    \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (\`id\`),
    INDEX \`idx_order_items_order\` (\`order_id\`),
    INDEX \`idx_order_items_product\` (\`product_id\`),
    CONSTRAINT \`fk_order_items_order\` FOREIGN KEY (\`order_id\`) REFERENCES \`orders\` (\`id\`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT \`fk_order_items_product\` FOREIGN KEY (\`product_id\`) REFERENCES \`products\` (\`id\`) ON UPDATE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS \`reviews\` (
    \`id\` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    \`product_id\` INT UNSIGNED NOT NULL,
    \`user_id\` INT UNSIGNED NOT NULL,
    \`rating\` TINYINT UNSIGNED NOT NULL CHECK (\`rating\` BETWEEN 1 AND 5),
    \`title\` VARCHAR(150) DEFAULT NULL,
    \`comment\` TEXT NOT NULL,
    \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (\`id\`),
    UNIQUE KEY \`idx_reviews_user_product\` (\`product_id\`, \`user_id\`),
    INDEX \`idx_reviews_product\` (\`product_id\`),
    INDEX \`idx_reviews_rating\` (\`rating\`),
    CONSTRAINT \`fk_reviews_product\` FOREIGN KEY (\`product_id\`) REFERENCES \`products\` (\`id\`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT \`fk_reviews_user\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\` (\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`
];

const SEED_STATEMENTS = [
  `INSERT INTO \`users\` (\`id\`, \`name\`, \`email\`, \`password\`, \`google_id\`, \`avatar\`, \`role\`, \`phone\`, \`status\`) VALUES
  (1, 'ShopSphere Administrator', 'admin@shopsphere.com', '$2a$10$bWsdSd6UGC8KaI.rRvCCKupXKTTpUZ2eyXoUHN0aiuy1IDVoNEnze', NULL, 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=300&q=80', 'admin', '+18005550199', 'active'),
  (2, 'Alex Johnson', 'alex.customer@example.com', '$2a$10$TH2ssqsSD/akX0HcLql4luhdzeZjNiFTr0JTamrZiFD94dMJjmHPC', NULL, 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=300&q=80', 'user', '+15551234567', 'active')`,

  `INSERT INTO \`categories\` (\`id\`, \`name\`, \`slug\`, \`description\`, \`image\`, \`is_active\`) VALUES
  (1, 'Electronics', 'electronics', 'State-of-the-art smartphones, laptops, audio gear, and gadgets.', 'https://images.unsplash.com/photo-1498049794561-7780e7231661?auto=format&fit=crop&w=600&q=80', 1),
  (2, 'Fashion & Apparel', 'fashion-apparel', 'Trendy clothing, luxury footwear, and designer accessories.', 'https://images.unsplash.com/photo-1445205170230-053b83016050?auto=format&fit=crop&w=600&q=80', 1),
  (3, 'Home & Kitchen', 'home-kitchen', 'Modern kitchen appliances, stylish furniture, and home decor.', 'https://images.unsplash.com/photo-1556911220-e15b29be8c8f?auto=format&fit=crop&w=600&q=80', 1),
  (4, 'Beauty & Personal Care', 'beauty-personal-care', 'Skincare essentials, grooming accessories, and luxury fragrances.', 'https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?auto=format&fit=crop&w=600&q=80', 1),
  (5, 'Sports & Fitness', 'sports-fitness', 'Gym gear, outdoor equipment, athletic wear, and fitness trackers.', 'https://images.unsplash.com/photo-1517838277536-f5f99be501cd?auto=format&fit=crop&w=600&q=80', 1),
  (6, 'Books & Stationery', 'books-stationery', 'Bestsellers, creative notebooks, art supplies, and desk accessories.', 'https://images.unsplash.com/photo-1497633762265-9d179a990aa6?auto=format&fit=crop&w=600&q=80', 1)`,

  `INSERT INTO \`brands\` (\`id\`, \`name\`, \`slug\`, \`logo\`, \`description\`, \`is_active\`) VALUES
  (1, 'Apple', 'apple', 'https://upload.wikimedia.org/wikipedia/commons/f/fa/Apple_logo_black.svg', 'Leading innovator in personal technology and electronics.', 1),
  (2, 'Samsung', 'samsung', 'https://upload.wikimedia.org/wikipedia/commons/2/24/Samsung_Logo.svg', 'World leader in consumer electronics and digital media.', 1),
  (3, 'Sony', 'sony', 'https://upload.wikimedia.org/wikipedia/commons/c/ca/Sony_logo.svg', 'Pioneering audio visual equipment, cameras and gaming gear.', 1),
  (4, 'Nike', 'nike', 'https://upload.wikimedia.org/wikipedia/commons/a/a6/Logo_NIKE.svg', 'Global powerhouse in performance footwear and sportswear.', 1),
  (5, 'Adidas', 'adidas', 'https://upload.wikimedia.org/wikipedia/commons/2/20/Adidas_Logo.svg', 'Iconic athletic footwear, streetwear and accessories.', 1),
  (6, 'Philips', 'philips', 'https://upload.wikimedia.org/wikipedia/commons/5/52/Philips_logo_new.svg', 'Smart home appliances, health and grooming innovations.', 1),
  (7, 'Dell', 'dell', 'https://upload.wikimedia.org/wikipedia/commons/4/48/Dell_Logo.svg', 'High-performance computing and workstation hardware.', 1),
  (8, 'Puma', 'puma', 'https://upload.wikimedia.org/wikipedia/commons/8/88/Puma-Logo.svg', 'Fast athletic apparel and cutting edge casual sneakers.', 1)`,

  `INSERT INTO \`products\` (\`id\`, \`name\`, \`slug\`, \`description\`, \`short_description\`, \`original_price\`, \`discount_percentage\`, \`selling_price\`, \`category_id\`, \`brand_id\`, \`stock_quantity\`, \`rating\`, \`review_count\`, \`is_featured\`, \`is_trending\`, \`is_bestseller\`, \`is_active\`, \`images\`) VALUES
  (1, 'Apple iPhone 15 Pro Max (256GB - Titanium)', 'apple-iphone-15-pro-max-256gb', 'Engineered with aerospace-grade titanium that is strong yet lightweight. Powered by the breakthrough A17 Pro chip for next-generation gaming and performance. Includes a customizable Action button and our most versatile 48MP main camera system with 5x telephoto optical zoom.', 'Titanium build, A17 Pro chip, 48MP triple camera system, Dynamic Island.', 1199.99, 8.00, 1103.99, 1, 1, 45, 4.85, 128, 1, 1, 1, 1, '["https://images.unsplash.com/photo-1695048133142-1a20484d2569?auto=format&fit=crop&w=800&q=80", "https://images.unsplash.com/photo-1592750475338-74b7b21085ab?auto=format&fit=crop&w=800&q=80"]'),
  (2, 'Sony WH-1000XM5 Wireless Noise-Cancelling Headphones', 'sony-wh-1000xm5-wireless-headphones', 'Industry-leading noise cancellation optimized automatically by two processors and eight microphones. Magnificent sound engineering with the ultra-lightweight Integrated Processor V1. Up to 30 hours of battery life with ultra-fast charging.', 'Industry-leading active noise cancellation, 30hr battery, crystal-clear hands-free calling.', 399.99, 15.00, 339.99, 1, 3, 60, 4.90, 215, 1, 1, 1, 1, '["https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=800&q=80", "https://images.unsplash.com/photo-1546435770-a3e426bf472b?auto=format&fit=crop&w=800&q=80"]'),
  (3, 'Samsung Galaxy S24 Ultra (512GB - Titanium Gray)', 'samsung-galaxy-s24-ultra-512gb', 'Experience Galaxy AI: Circle to Search, Live Translate, and Note Assist. Equipped with Snapdragon 8 Gen 3 for Galaxy, a titanium armor frame, and a pro-grade 200MP camera system with integrated S-Pen stylus.', 'Galaxy AI, 200MP Quad Camera, built-in S-Pen, 6.8 inch Dynamic AMOLED 2X display.', 1299.99, 10.00, 1169.99, 1, 2, 38, 4.75, 94, 1, 1, 0, 1, '["https://images.unsplash.com/photo-1610945265064-0e34e5519bbf?auto=format&fit=crop&w=800&q=80"]'),
  (4, 'Dell XPS 15 9530 Laptop (Intel i9, 32GB RAM, 1TB SSD)', 'dell-xps-15-9530-laptop', 'The pinnacle of performance and craftsmanship. Features a 15.6-inch 3.5K OLED InfinityEdge touch display, NVIDIA GeForce RTX 4070 graphics, and precision-machined aluminum chassis with carbon fiber palm rest.', '15.6 inch 3.5K OLED display, 13th Gen Intel Core i9, RTX 4070, 32GB DDR5 RAM.', 2399.99, 12.00, 2111.99, 1, 7, 20, 4.70, 43, 1, 0, 0, 1, '["https://images.unsplash.com/photo-1593642632823-8f785ba67e45?auto=format&fit=crop&w=800&q=80"]'),
  (5, 'Apple MacBook Air 15-inch M3 (16GB RAM, 512GB SSD)', 'apple-macbook-air-15-inch-m3', 'Impossibly thin and incredibly fast. The expansive 15.3-inch Liquid Retina display brings content to life. Powered by the M3 chip with an 8-core CPU and 10-core GPU, delivering up to 18 hours of battery life in a silent fanless design.', 'M3 chip, 15.3-inch Liquid Retina display, all-day 18-hour battery life, fanless silence.', 1499.99, 7.00, 1394.99, 1, 1, 55, 4.92, 178, 1, 1, 1, 1, '["https://images.unsplash.com/photo-1517336714731-489689fd1ca8?auto=format&fit=crop&w=800&q=80"]'),
  (6, 'Nike Air Max 270 React Running Shoes', 'nike-air-max-270-react-running-shoes', 'Boasting Nike’s biggest heel Air unit yet, the Air Max 270 delivers unmatched cushion and bouncy comfort. Nike React technology foam ensures a lightweight, smooth ride with dynamic aesthetic styling.', 'Nike React foam cushioning, extra-large Max Air heel unit, breathable knit upper.', 160.00, 20.00, 128.00, 2, 4, 85, 4.65, 310, 1, 1, 1, 1, '["https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=800&q=80"]'),
  (7, 'Adidas Originals Trefoil Essentials Hoodie', 'adidas-originals-trefoil-essentials-hoodie', 'A timeless streetwear staple crafted from ultra-soft cotton fleece. Features a drawcord-adjustable hood, kangaroo front pouch pocket, and the iconic embroidered Trefoil logo centered on the chest.', '100% premium cotton fleece, regular comfort fit, signature embroidered Trefoil.', 75.00, 25.00, 56.25, 2, 5, 120, 4.55, 88, 0, 1, 1, 1, '["https://images.unsplash.com/photo-1556905055-8f358a7a47b2?auto=format&fit=crop&w=800&q=80"]'),
  (8, 'Puma T7 Track Jacket Classic', 'puma-t7-track-jacket-classic', 'Direct from the archives, the Puma T7 track jacket features iconic 7cm signature stripes along the sleeves. Tailored with premium recycled polyester and ribbed cuffs for an authentic vintage sports profile.', 'Classic 7cm T7 sleeve stripes, full-zip front, moisture-wicking comfort blend.', 85.00, 30.00, 59.50, 2, 8, 70, 4.40, 52, 0, 0, 0, 1, '["https://images.unsplash.com/photo-1578587018452-892bacefd3f2?auto=format&fit=crop&w=800&q=80"]'),
  (9, 'Nike Sportswear Windrunner Hooded Jacket', 'nike-sportswear-windrunner-hooded-jacket', 'The legendary 26-degree chevron design lines meet weather-resistant modern woven taffeta fabric. Lightweight, breathable mesh lining delivers all-day comfort in varied weather conditions.', 'Heritage chevron styling, water-repellent woven shell, vented back for breathability.', 110.00, 15.00, 93.50, 2, 4, 65, 4.60, 76, 1, 0, 0, 1, '["https://images.unsplash.com/photo-1606107557195-0e29a4b5b4aa?auto=format&fit=crop&w=800&q=80"]'),
  (10, 'Philips Digital Airfryer XXL with Rapid Air Tech', 'philips-digital-airfryer-xxl-rapid-air', 'Fry, bake, grill, and roast with up to 90% less fat. Features patented Rapid CombiAir technology, smart digital presets, and a family-sized 7.2-liter capacity capable of handling whole chickens or 1.4kg of fries.', 'Rapid Air Technology, 7.2L family capacity, touch presets, dishwasher-safe basket.', 249.99, 20.00, 199.99, 3, 6, 40, 4.80, 142, 1, 1, 1, 1, '["https://images.unsplash.com/photo-1584269600464-37b1b58a9fe7?auto=format&fit=crop&w=800&q=80"]'),
  (11, 'Philips Sonicare DiamondClean Smart 9700 Toothbrush', 'philips-sonicare-diamondclean-smart-9700', 'The ultimate in oral healthcare. Removes up to 10x more plaque than a manual brush, with smart sensor technology providing real-time feedback via Bluetooth app. Includes glass charger and deluxe travel charging case.', 'Sonic vibrations up to 62,000 movements/min, 5 brushing modes, smart pressure sensors.', 299.99, 18.00, 245.99, 4, 6, 50, 4.75, 89, 0, 1, 0, 1, '["https://images.unsplash.com/photo-1559591937-e1081701235b?auto=format&fit=crop&w=800&q=80"]'),
  (12, 'Sony PlayStation 5 Console (Slim Disc Edition)', 'sony-playstation-5-console-slim-disc', 'Unleash new gaming possibilities with the ultra-fast custom SSD, haptic feedback, adaptive triggers, and 3D Audio technology. Includes 1TB built-in storage and stunning 4K HDR gameplay up to 120 FPS.', '1TB ultra-high speed SSD, DualSense wireless controller, 4K ray tracing visuals.', 499.99, 5.00, 474.99, 1, 3, 25, 4.95, 420, 1, 1, 1, 1, '["https://images.unsplash.com/photo-1606813907291-d86efa9b94db?auto=format&fit=crop&w=800&q=80"]'),
  (13, 'Apple Watch Ultra 2 (GPS + Cellular, Titanium 49mm)', 'apple-watch-ultra-2-gps-cellular', 'The most rugged and capable Apple Watch ever. Crafted from lightweight aerospace titanium with flat sapphire front crystal, dual-frequency GPS, 3000-nit display, and up to 36 hours of battery life under normal use.', '49mm titanium case, precision dual-frequency GPS, 3000 nits brightest display, 100m water resistance.', 799.99, 6.00, 751.99, 1, 1, 30, 4.88, 112, 1, 0, 1, 1, '["https://images.unsplash.com/photo-1579586337278-3befd40fd17a?auto=format&fit=crop&w=800&q=80"]'),
  (14, 'Adidas Ultraboost Light Running Shoes', 'adidas-ultraboost-light-running-shoes', 'Experience epic energy return with our lightest Ultraboost ever made. Featuring revolutionary Light BOOST foam, Linear Energy Push system, and a foot-hugging PRIMEKNIT+ textile upper made with ocean plastic.', '30% lighter BOOST material, PRIMEKNIT+ adaptive upper, Continental rubber outsole.', 190.00, 22.00, 148.20, 5, 5, 95, 4.72, 164, 1, 1, 1, 1, '["https://images.unsplash.com/photo-1587563871167-1ee9c731aefb?auto=format&fit=crop&w=800&q=80"]'),
  (15, 'Nike Pro Dri-FIT Compression Training Tight', 'nike-pro-dri-fit-compression-tight', 'Stay locked-in and sweat-free through your hardest workouts. Stretchy fabric with Dri-FIT moisture management hugs your muscles to support natural movement and recovery.', 'Dri-FIT moisture wicking, breathable mesh panels, snug elastic waistband.', 45.00, 15.00, 38.25, 5, 4, 110, 4.50, 67, 0, 0, 0, 1, '["https://images.unsplash.com/photo-1518611012118-696072aa579a?auto=format&fit=crop&w=800&q=80"]'),
  (16, 'Philips Series 7000 Smart Electric Shaver', 'philips-series-7000-smart-electric-shaver', 'Glides smoothly over your skin while cutting each hair close—even on 3-day beards. Equipped with SkinIQ technology that senses, guides, and adapts to your facial hair density 250 times per second.', 'SkinIQ technology, SteelPrecision blades, 360-D flexing heads, wet and dry versatility.', 179.99, 25.00, 134.99, 4, 6, 45, 4.62, 58, 0, 1, 0, 1, '["https://images.unsplash.com/photo-1621607512214-68297480165e?auto=format&fit=crop&w=800&q=80"]'),
  (17, 'Samsung 32-inch Odyssey Neo G8 4K Curved Gaming Monitor', 'samsung-32-odyssey-neo-g8-gaming-monitor', 'The world’s 1st 4K 240Hz gaming monitor. Quantum Mini-LED technology with Quantum HDR 2000 creates superior depth and vivid colors with 1000R curvature matching human field of view.', '32-inch 4K UHD 3840x2160, 240Hz refresh rate, 1ms response, Quantum Mini-LED, 1000R curve.', 1299.99, 15.00, 1104.99, 1, 2, 18, 4.68, 35, 1, 0, 0, 1, '["https://images.unsplash.com/photo-1527443224154-c4a3942d3acf?auto=format&fit=crop&w=800&q=80"]'),
  (18, 'Puma Future 7 Ultimate FG/AG Soccer Cleats', 'puma-future-7-ultimate-soccer-cleats', 'Playmakers unlock the future with FUZIONFIT360 dual mesh upper, PWRTAPE support, and dynamic motion system outsole. Designed for explosive agility and precision ball control on firm grounds.', 'FUZIONFIT360 adaptive compression, engineered 3D grip textures, dual-density outsole.', 220.00, 18.00, 180.40, 5, 8, 40, 4.58, 49, 0, 0, 0, 1, '["https://images.unsplash.com/photo-1511556532299-8f662fc26c06?auto=format&fit=crop&w=800&q=80"]'),
  (19, 'Dell UltraSharp 27-inch 4K USB-C Hub Monitor', 'dell-ultrasharp-27-4k-usb-c-monitor', 'Brilliant color and contrast with IPS Black technology and 98% DCI-P3 color gamut. Connect seamlessly with 90W power delivery USB-C, RJ45 Ethernet, and daisy chain capabilities.', '27-inch 4K UHD IPS Black, 2000:1 contrast ratio, 90W USB-C single cable connectivity.', 629.99, 12.00, 554.39, 1, 7, 32, 4.82, 83, 0, 0, 0, 1, '["https://images.unsplash.com/photo-1541807084-5c52b6b3adef?auto=format&fit=crop&w=800&q=80"]'),
  (20, 'Sony Alpha 7 IV Full-frame Mirrorless Camera Body', 'sony-alpha-7-iv-mirrorless-camera', 'An all-round baseline standard for creators. 33MP full-frame Exmor R back-illuminated sensor, 4K 60p 10-bit 4:2:2 recording, Real-time Eye AF for humans, animals, and birds, and 5-axis image stabilization.', '33MP full-frame CMOS sensor, BIONZ XR processing engine, 4K 60p video, 759-point phase AF.', 2499.99, 8.00, 2299.99, 1, 3, 14, 4.93, 105, 1, 1, 1, 1, '["https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=800&q=80"]'),
  (21, 'Minimalist Ceramic Espresso Cup Set (Set of 4)', 'minimalist-ceramic-espresso-cup-set', 'Artisan crafted matte stoneware ceramic espresso cups with natural bamboo saucers. Ergonomically shaped for heat retention and a luxurious sensory coffee ritual at home.', 'Hand-finished stoneware ceramic, 120ml capacity, stackable with bamboo saucers.', 48.00, 20.00, 38.40, 3, 6, 80, 4.65, 33, 0, 0, 0, 1, '["https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?auto=format&fit=crop&w=800&q=80"]'),
  (22, 'The Design of Everyday Things - Hardcover Edition', 'design-of-everyday-things-hardcover', 'The seminal guide to cognitive design and human usability by Don Norman. Essential reading for designers, developers, product managers, and curious minds who love elegant problem solving.', 'Expanded & revised hardcover edition, fundamental cognitive psychology & usability.', 35.00, 10.00, 31.50, 6, 1, 150, 4.90, 240, 1, 0, 1, 1, '["https://images.unsplash.com/photo-1544947950-fa07a98d237f?auto=format&fit=crop&w=800&q=80"]'),
  (23, 'Modern Architecture & Urban Space Anthology', 'modern-architecture-urban-space-anthology', 'A visually spectacular photographic compendium exploring contemporary architectural landmarks, sustainable structural design, and human-centric metropolitan planning across 40 global capitals.', 'Large-format collector edition, full-color photography, linen textured hardcover.', 65.00, 15.00, 55.25, 6, 7, 60, 4.80, 39, 0, 1, 0, 1, '["https://images.unsplash.com/photo-1512820790803-83ca734da794?auto=format&fit=crop&w=800&q=80"]'),
  (24, 'Premium Full-Grain Leather Minimalist Desk Mat', 'premium-leather-minimalist-desk-mat', 'Transform your workspace with this handcrafted water-resistant full-grain leather desk pad. Provides a plush glide for optical mice and cushions wrists during marathon coding sessions.', '90cm x 45cm coverage, non-slip suede base, genuine oil-waxed full-grain leather.', 59.99, 17.00, 49.79, 3, 7, 75, 4.70, 61, 0, 1, 0, 1, '["https://images.unsplash.com/photo-1527864550417-7fd91fc51a46?auto=format&fit=crop&w=800&q=80"]')`,

  `INSERT INTO \`reviews\` (\`product_id\`, \`user_id\`, \`rating\`, \`title\`, \`comment\`) VALUES
  (1, 2, 5, 'Phenomenal build quality and battery life', 'The titanium frame feels noticeably lighter than previous Pro models. The 5x zoom lens is sharp even in dim evening light!'),
  (2, 2, 5, 'Best noise cancelling headphones on the market', 'Comfort is unmatched. Wore them on an 8-hour flight and forgot I had them on. Audio clarity and bass response are pristine.'),
  (6, 2, 4, 'Very comfortable daily trainers', 'Love the cushioning on the heel. Great for morning walks and light jogs. Runs true to size.')`,

  `INSERT INTO \`addresses\` (\`user_id\`, \`full_name\`, \`phone\`, \`address_line\`, \`city\`, \`state\`, \`pin_code\`, \`is_default\`) VALUES
  (2, 'Alex Johnson', '+15551234567', '742 Evergreen Terrace, Suite 101', 'Springfield', 'Oregon', '97477', 1)`,

  `INSERT INTO \`orders\` (\`id\`, \`order_number\`, \`user_id\`, \`customer_name\`, \`customer_email\`, \`customer_phone\`, \`shipping_address\`, \`city\`, \`state\`, \`pin_code\`, \`subtotal\`, \`delivery_charge\`, \`discount_amount\`, \`total_amount\`, \`payment_method\`, \`payment_status\`, \`order_status\`, \`created_at\`) VALUES
  (1, 'ORD-20261120-1001', 2, 'Alex Johnson', 'alex.customer@example.com', '+15551234567', '742 Evergreen Terrace, Suite 101', 'Springfield', 'Oregon', '97477', 339.99, 0.00, 0.00, 339.99, 'Cash on Delivery', 'paid', 'Delivered', DATE_SUB(NOW(), INTERVAL 3 DAY))`,

  `INSERT INTO \`order_items\` (\`order_id\`, \`product_id\`, \`product_name\`, \`product_image\`, \`price\`, \`quantity\`, \`total_price\`) VALUES
  (1, 2, 'Sony WH-1000XM5 Wireless Noise-Cancelling Headphones', 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=800&q=80', 339.99, 1, 339.99)`
];

async function initializeDatabase(pool) {
  // 1. Ensure all 10 tables exist in the currently connected database (e.g., defaultdb)
  for (const stmt of CREATE_TABLE_STATEMENTS) {
    await pool.query(stmt);
  }

  // 2. Check if seed data already exists so we never overwrite existing users/orders
  const [userCountRows] = await pool.query('SELECT COUNT(*) AS count FROM `users`');
  const existingUsers = userCountRows[0]?.count || 0;

  if (existingUsers > 0) {
    return {
      seeded: false,
      message: 'All 10 tables verified. Seed data already exists in database.'
    };
  }

  // 3. Insert seed records
  for (const stmt of SEED_STATEMENTS) {
    await pool.query(stmt);
  }

  return {
    seeded: true,
    message: 'All 10 tables created and seeded successfully!'
  };
}

module.exports = { initializeDatabase };
