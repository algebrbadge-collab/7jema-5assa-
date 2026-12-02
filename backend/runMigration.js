import pg from 'pg';
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';

dotenv.config();

const { Client } = pg;
const connectionString = process.env.DATABASE_URL;

console.log('Connecting to PostgreSQL database...');

const client = new Client({
  connectionString,
  ssl: { rejectUnauthorized: false },
});

async function run() {
  try {
    await client.connect();
    console.log('Connected successfully to PostgreSQL!');

    const sqlPath = path.resolve('../database/migrations/002_saas_auth_multitenant.sql');
    const sql = fs.readFileSync(sqlPath, 'utf8');

    console.log('Running 002_saas_auth_multitenant.sql...');
    await client.query(sql);
    console.log('Migration 002 applied successfully!');

    const sql007Path = path.resolve('../database/migrations/007_super_admin_monitoring_and_bans.sql');
    if (fs.existsSync(sql007Path)) {
      const sql007 = fs.readFileSync(sql007Path, 'utf8');
      console.log('Running 007_super_admin_monitoring_and_bans.sql...');
      await client.query(sql007);
      console.log('Migration 007 applied successfully!');
    }

    // Hash passwords and PINs
    const ownerPwHash = await bcrypt.hash('Owner123!', 10);
    const barberPwHash = await bcrypt.hash('Barber123!', 10);
    const customerPwHash = await bcrypt.hash('Customer123!', 10);
    const pinHash = await bcrypt.hash('1234', 10);

    // Update Flagship Shop with PIN
    await client.query(`
      UPDATE shops 
      SET pin_hash = $1, pin_enabled = true, pin_settings = '{"require_for_reports":true,"require_for_rates":true,"require_for_void":true}'
      WHERE id = '00000000-0000-0000-0000-000000000001'
    `, [pinHash]);
    console.log('Flagship shop PIN updated to 1234 (hashed).');

    // Seed Demo Users (Super Admin is created exclusively via secret signup code)
    const seedUsersSql = `
      INSERT INTO users (id, shop_id, email, password_hash, full_name, phone, role, is_verified)
      VALUES 
        ('00000000-0000-0000-0000-000000000010', '00000000-0000-0000-0000-000000000001', 'owner@ajjem.com', $1, 'محمد الصادق الهاني', '+216 98 111 222', 'owner', true),
        ('00000000-0000-0000-0000-000000000020', '00000000-0000-0000-0000-000000000001', 'barber@ajjem.com', $2, 'حمادي الحجام', '+216 98 123 456', 'barber', true),
        ('00000000-0000-0000-0000-000000000030', NULL, 'customer@ajjem.com', $3, 'بلال المنصوري', '+216 55 999 888', 'customer', true)
      ON CONFLICT (email) DO UPDATE SET 
        password_hash = EXCLUDED.password_hash,
        role = EXCLUDED.role,
        shop_id = EXCLUDED.shop_id;
    `;
    await client.query(seedUsersSql, [ownerPwHash, barberPwHash, customerPwHash]);
    console.log('Demo users seeded successfully in PostgreSQL!');

    console.log('\n--- VERIFICATION QUERY ---');
    const shopsRes = await client.query('SELECT id, name_ar, pin_enabled FROM shops');
    console.log('Shops count:', shopsRes.rowCount, shopsRes.rows);

    const usersRes = await client.query('SELECT id, email, role, shop_id FROM users');
    console.log('Users count:', usersRes.rowCount, usersRes.rows);

    await client.end();
    console.log('\nAll done! Database is ready for production SaaS.');
  } catch (err) {
    console.error('Migration error:', err);
    process.exit(1);
  }
}

run();
