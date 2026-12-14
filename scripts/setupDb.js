/**
 * ShopSphere - Database Setup Script
 * Reads the root database.sql and executes the entire schema and seed data on MySQL.
 * Usage: node scripts/setupDb.js
 */

const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const dotenv = require('dotenv');

dotenv.config({ path: path.join(__dirname, '..', '.env') });

async function setupDatabase() {
  const host = process.env.DB_HOST || 'localhost';
  const port = parseInt(process.env.DB_PORT, 10) || 3306;
  const user = process.env.DB_USER || 'root';
  const password = process.env.DB_PASSWORD || '';
  const dbName = process.env.DB_NAME || 'shopsphere_db';

  console.log(`\n=======================================================`);
  console.log(`  ShopSphere - MySQL Database Initializer & Migration`);
  console.log(`=======================================================`);
  console.log(`Connecting to MySQL host: ${host}:${port} as user: '${user}'...`);

  let connection;
  try {
    // Initial connection without database selected so we can create it
    connection = await mysql.createConnection({
      host,
      port,
      user,
      password,
      ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : undefined,
      multipleStatements: true
    });

    console.log(`[1/3] Connected to MySQL server successfully.`);

    // Locate database.sql
    const sqlPath = path.join(__dirname, '..', '..', 'database.sql');
    if (!fs.existsSync(sqlPath)) {
      throw new Error(`database.sql not found at ${sqlPath}`);
    }

    const sqlContent = fs.readFileSync(sqlPath, 'utf8');
    console.log(`[2/3] Reading database schema and seed data from database.sql (${(sqlContent.length / 1024).toFixed(1)} KB)...`);

    // Execute the complete SQL script
    console.log(`[3/3] Creating database "${dbName}" and running table definitions + seed records...`);
    await connection.query(sqlContent);

    console.log(`\n-------------------------------------------------------`);
    console.log(`SUCCESS! ShopSphere database initialized successfully!`);
    console.log(`- Database Name: ${dbName}`);
    console.log(`- Tables: users, categories, brands, products, carts, cart_items, addresses, orders, order_items, reviews`);
    console.log(`- Seed Accounts:`);
    console.log(`    Admin:    admin@shopsphere.com     / Admin@12345`);
    console.log(`    Customer: alex.customer@example.com / User@12345`);
    console.log(`-------------------------------------------------------\n`);

  } catch (err) {
    console.error(`\n[Database Setup Failed]:`, err.message);
    console.error(`\nPlease check your backend/.env settings:`);
    console.error(`  DB_HOST=${host}`);
    console.error(`  DB_PORT=${port}`);
    console.error(`  DB_USER=${user}`);
    console.error(`  DB_PASSWORD=${password ? '***' : '(empty)'}`);
    console.error(`\nMake sure your MySQL server is running (e.g. via MySQL Workbench, XAMPP, or Windows Services).`);
    process.exit(1);
  } finally {
    if (connection) {
      await connection.end();
    }
  }
}

setupDatabase();
