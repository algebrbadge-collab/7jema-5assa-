import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import Decimal from 'decimal.js';
import { calculateCommission, sumDecimal } from './financialCalc.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.join(__dirname, '..', 'data');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

function getFilePath(table) {
  return path.join(DATA_DIR, `${table}.json`);
}

function readTable(table) {
  const filePath = getFilePath(table);
  if (!fs.existsSync(filePath)) {
    return [];
  }
  try {
    const data = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(data || '[]');
  } catch (err) {
    console.error(`Error reading ${table}.json:`, err);
    return [];
  }
}

function writeTable(table, data) {
  const filePath = getFilePath(table);
  try {
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
  } catch (err) {
    console.error(`Error writing ${table}.json:`, err);
  }
}

// ─── Initialize Seed Data if Empty ──────────────────────────────────────────
export function initJsonStore() {
  const DEFAULT_SHOP_ID = '00000000-0000-0000-0000-000000000001';

  // 0. Shops
  if (!fs.existsSync(getFilePath('shops')) || readTable('shops').length === 0) {
    writeTable('shops', [
      {
        id: DEFAULT_SHOP_ID,
        name: 'AJJEM Flagship Barbershop',
        name_ar: 'صالون عجم الأصلي للحلاقة',
        slug: 'flagship',
        logo_url: '',
        phone: '+216 20 000 001',
        address: 'شارع الحبيب بورقيبة، تونس العاصمة',
        working_hours: '08:00 - 22:00',
        description: 'الصالون النموذجي الأول في تونس بتقنيات الحلاقة الراقية والراحة الفائقة',
        pin_hash: '$2b$10$Tf9VagpNLY8Q4twNtNqPn.0HHyXnNJOb0JbgvXxSpDm1pdIFmGznu', // PIN: 1234
        pin_enabled: true,
        pin_settings: {
          require_for_reports: true,
          require_for_rates: true,
          require_for_void: true
        },
        owner_id: 'u-owner-1',
        is_active: true,
        created_at: '2026-01-01T08:00:00Z',
        updated_at: '2026-01-01T08:00:00Z'
      }
    ]);
  }

  // 0.1 Users
  if (!fs.existsSync(getFilePath('users')) || readTable('users').length === 0) {
    writeTable('users', [
      {
        id: 'u-owner-1',
        shop_id: DEFAULT_SHOP_ID,
        email: 'owner@ajjem.com',
        password_hash: '$2b$10$UXrQdIWix2PCe8nMm/qCMeBNO1FOZAcKtpTTwyiMnHu4PkvyUfioS', // Owner123!
        full_name: 'محمد الصادق الهاني',
        phone: '+216 98 111 222',
        role: 'owner',
        is_verified: true,
        failed_pin_attempts: 0,
        pin_locked_until: null,
        created_at: '2026-01-01T08:00:00Z',
        updated_at: '2026-01-01T08:00:00Z'
      },
      {
        id: 'u-barber-1',
        shop_id: DEFAULT_SHOP_ID,
        email: 'barber@ajjem.com',
        password_hash: '$2b$10$ioAjvpsrwwOgGtw26bb5M.GuFw8LWcxRw/eUfWI8VQReoG8..2JMu', // Barber123!
        full_name: 'حمادي الحجام',
        phone: '+216 98 123 456',
        role: 'barber',
        barber_id: 'b1-hamadi',
        is_verified: true,
        created_at: '2026-01-01T08:00:00Z',
        updated_at: '2026-01-01T08:00:00Z'
      },
      {
        id: 'u-customer-1',
        shop_id: null,
        email: 'customer@ajjem.com',
        password_hash: '$2b$10$DKV7YW034dHmppeBhexDnO0aGnnIEgfvCJjPhetLWygpuiDVj63r6', // Customer123!
        full_name: 'بلال المنصوري',
        phone: '+216 55 999 888',
        role: 'customer',
        is_verified: true,
        created_at: '2026-01-01T08:00:00Z',
        updated_at: '2026-01-01T08:00:00Z'
      }
    ]);
  }

  // 0.2 Appointments
  if (!fs.existsSync(getFilePath('appointments')) || readTable('appointments').length === 0) {
    const today = new Date().toISOString().slice(0, 10);
    writeTable('appointments', [
      {
        id: 'apt-1',
        shop_id: DEFAULT_SHOP_ID,
        customer_id: 'u-customer-1',
        customer_name: 'بلال المنصوري',
        customer_phone: '+216 55 999 888',
        barber_id: 'b1-hamadi',
        service_id: 's1',
        appointment_date: today,
        appointment_time: '11:00',
        status: 'confirmed',
        total_price: 15.000,
        notes: 'حجز أونلاين عبر الموقع',
        created_at: `${today}T08:00:00Z`
      },
      {
        id: 'apt-2',
        shop_id: DEFAULT_SHOP_ID,
        customer_id: 'u-customer-1',
        customer_name: 'بلال المنصوري',
        customer_phone: '+216 55 999 888',
        barber_id: 'b2-sami',
        service_id: 's3',
        appointment_date: today,
        appointment_time: '15:30',
        status: 'confirmed',
        total_price: 30.000,
        notes: 'باقة ملكية كاملة',
        created_at: `${today}T08:30:00Z`
      }
    ]);
  }

  // 0.3 Invitations, User Sessions & Security Logs
  if (!fs.existsSync(getFilePath('barber_invitations'))) writeTable('barber_invitations', []);
  if (!fs.existsSync(getFilePath('user_sessions'))) writeTable('user_sessions', []);
  if (!fs.existsSync(getFilePath('security_logs'))) writeTable('security_logs', []);

  // 1. Settings
  if (!fs.existsSync(getFilePath('settings')) || readTable('settings').length === 0) {
    writeTable('settings', [
      { id: '1', key: 'shop_name', value: 'AJJEM Barbershop', description: 'Nom du salon' },
      { id: '2', key: 'shop_name_ar', value: 'صالون عجم للحلاقة الراقية', description: 'اسم الصالون بالعربية' },
      { id: '3', key: 'phone', value: '+216 20 000 000', description: 'الهاتف' },
      { id: '4', key: 'currency', value: 'د.ت', description: 'العملة' },
      { id: '5', key: 'timezone', value: 'Africa/Tunis', description: 'التوقيت' }
    ]);
  }

  // 2. Barbers
  if (!fs.existsSync(getFilePath('barbers')) || readTable('barbers').length === 0) {
    writeTable('barbers', [
      {
        id: 'b1-hamadi',
        name: 'Hamadi',
        name_ar: 'حمادي الحجام',
        phone: '98 123 456',
        commission_rate: 50.00,
        is_active: true,
        created_at: '2026-01-01T08:00:00Z',
        updated_at: '2026-01-01T08:00:00Z'
      },
      {
        id: 'b2-sami',
        name: 'Sami',
        name_ar: 'سامي الفنان',
        phone: '22 654 321',
        commission_rate: 40.00,
        is_active: true,
        created_at: '2026-01-01T08:00:00Z',
        updated_at: '2026-01-01T08:00:00Z'
      },
      {
        id: 'b3-karim',
        name: 'Karim',
        name_ar: 'كريم المعلم',
        phone: '55 789 123',
        commission_rate: 60.00,
        is_active: true,
        created_at: '2026-01-01T08:00:00Z',
        updated_at: '2026-01-01T08:00:00Z'
      }
    ]);
  }

  // 3. Services
  if (!fs.existsSync(getFilePath('services')) || readTable('services').length === 0) {
    writeTable('services', [
      { id: 's1', name: 'Coupe classique', name_ar: 'قصة شعر كلاسيكية', price: 15.000, duration_minutes: 30, is_active: true },
      { id: 's2', name: 'Barbe complète', name_ar: 'حلاقة ذقن كاملة', price: 10.000, duration_minutes: 20, is_active: true },
      { id: 's3', name: 'Pack Royal (Coupe + Barbe + Masque)', name_ar: 'باقة ملكية (قصة + ذقن + ماسك)', price: 30.000, duration_minutes: 50, is_active: true },
      { id: 's4', name: 'Coupe enfant', name_ar: 'قصة أطفال', price: 10.000, duration_minutes: 25, is_active: true },
      { id: 's5', name: 'Coloration / Teinture', name_ar: 'صبغة وتلوين لحية وشعر', price: 25.000, duration_minutes: 40, is_active: true },
      { id: 's6', name: 'Soin kératine', name_ar: 'معالجة بالكيراتين', price: 50.000, duration_minutes: 60, is_active: true }
    ]);
  }

  // 4. Expense Categories
  if (!fs.existsSync(getFilePath('expense_categories')) || readTable('expense_categories').length === 0) {
    writeTable('expense_categories', [
      { id: 'cat-rent', name: 'Rent', name_ar: 'كراء الحانوت', color: '#ef4444', is_default: true, is_active: true },
      { id: 'cat-elec', name: 'Electricity', name_ar: 'الضو', color: '#f59e0b', is_default: true, is_active: true },
      { id: 'cat-water', name: 'Water', name_ar: 'الماء', color: '#06b6d4', is_default: true, is_active: true },
      { id: 'cat-net', name: 'Internet', name_ar: 'الإنترنت', color: '#3b82f6', is_default: true, is_active: true },
      { id: 'cat-prod', name: 'Hair Products & Consumables', name_ar: 'منتجات الحلاقة و المواد الاستهلاكية', color: '#a855f7', is_default: true, is_active: true },
      { id: 'cat-eq-buy', name: 'Equipment Purchases', name_ar: 'شراء المعدات', color: '#10b981', is_default: true, is_active: true },
      { id: 'cat-eq-main', name: 'Equipment Maintenance', name_ar: 'صيانة المعدات', color: '#f97316', is_default: true, is_active: true },
      { id: 'cat-clean', name: 'Cleaning Products', name_ar: 'منتجات التنظيف', color: '#ec4899', is_default: true, is_active: true },
      { id: 'cat-other', name: 'Other Operating Expenses', name_ar: 'مصاريف تشغيلية أخرى', color: '#64748b', is_default: true, is_active: true }
    ]);
  }

  // 5. Sample Transactions (Past days & today with exact snapshots)
  if (!fs.existsSync(getFilePath('transactions')) || readTable('transactions').length === 0) {
    const today = new Date().toISOString().slice(0, 10);
    const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    const sampleTxs = [
      {
        id: 'tx-101',
        barber_id: 'b1-hamadi',
        service_id: 's3',
        service_name_snapshot: 'باقة ملكية (قصة + ذقن + ماسك)',
        price: 30.000,
        commission_rate_snapshot: 50.00,
        commission_amount: 15.000,
        shop_share: 15.000,
        payment_method: 'cash',
        payment_status: 'paid',
        status: 'active',
        notes: 'زبون دائم',
        transaction_date: `${today}T10:30:00Z`
      },
      {
        id: 'tx-102',
        barber_id: 'b2-sami',
        service_id: 's1',
        service_name_snapshot: 'قصة شعر كلاسيكية',
        price: 15.000,
        commission_rate_snapshot: 40.00,
        commission_amount: 6.000,
        shop_share: 9.000,
        payment_method: 'cash',
        payment_status: 'paid',
        status: 'active',
        notes: null,
        transaction_date: `${today}T11:15:00Z`
      },
      {
        id: 'tx-103',
        barber_id: 'b3-karim',
        service_id: 's6',
        service_name_snapshot: 'معالجة بالكيراتين',
        price: 50.000,
        commission_rate_snapshot: 60.00,
        commission_amount: 30.000,
        shop_share: 20.000,
        payment_method: 'cash',
        payment_status: 'paid',
        status: 'active',
        notes: null,
        transaction_date: `${today}T14:00:00Z`
      },
      {
        id: 'tx-104',
        barber_id: 'b1-hamadi',
        service_id: 's2',
        service_name_snapshot: 'حلاقة ذقن كاملة',
        price: 10.000,
        commission_rate_snapshot: 50.00,
        commission_amount: 5.000,
        shop_share: 5.000,
        payment_method: 'cash',
        payment_status: 'paid',
        status: 'active',
        notes: null,
        transaction_date: `${yesterday}T16:20:00Z`
      },
      {
        id: 'tx-105',
        barber_id: 'b2-sami',
        service_id: 's5',
        service_name_snapshot: 'صبغة وتلوين لحية وشعر',
        price: 25.000,
        commission_rate_snapshot: 40.00,
        commission_amount: 10.000,
        shop_share: 15.000,
        payment_method: 'bank_transfer',
        payment_status: 'paid',
        status: 'active',
        notes: 'تحويل بنكي',
        transaction_date: `${yesterday}T17:45:00Z`
      }
    ];
    writeTable('transactions', sampleTxs);
  }

  // 6. Sample Expenses
  if (!fs.existsSync(getFilePath('expenses')) || readTable('expenses').length === 0) {
    const today = new Date().toISOString().slice(0, 10);
    const sampleExpenses = [
      {
        id: 'exp-1',
        category_id: 'cat-rent',
        description: 'كراء المحل لشهر نوفمبر',
        amount: 350.000,
        expense_date: `${today}T08:00:00Z`,
        payment_date: `${today}T08:00:00Z`,
        status: 'paid',
        payment_method: 'bank_transfer',
        is_recurring: true,
        recurring_frequency: 'monthly',
        notes: 'تم الدفع لصاحب العقار'
      },
      {
        id: 'exp-2',
        category_id: 'cat-elec',
        description: 'فاتورة الكهرباء والغاز STEG',
        amount: 85.500,
        expense_date: `${today}T09:00:00Z`,
        payment_date: null,
        status: 'pending',
        payment_method: 'cash',
        is_recurring: true,
        recurring_frequency: 'monthly',
        notes: 'فاتورة معلقة'
      },
      {
        id: 'exp-3',
        category_id: 'cat-prod',
        description: 'شفرات حلاقة + جيل + كولونيا تونسية',
        amount: 45.000,
        expense_date: `${today}T10:00:00Z`,
        payment_date: `${today}T10:00:00Z`,
        status: 'paid',
        payment_method: 'cash',
        is_recurring: false,
        notes: null
      }
    ];
    writeTable('expenses', sampleExpenses);
  }

  // 7. Settlements / Barber Payments
  if (!fs.existsSync(getFilePath('settlements')) || readTable('settlements').length === 0) {
    const today = new Date().toISOString().slice(0, 10);
    writeTable('settlements', [
      {
        id: 'settle-1',
        barber_id: 'b1-hamadi',
        amount: 15.000,
        payment_method: 'cash',
        payment_date: `${today}T18:00:00Z`,
        reference_number: `PAY-HAMADI-001`,
        notes: 'دفعة نقدية تسوية يومية',
        status: 'active'
      }
    ]);
  }

  console.log('✅ JSON Store initialized successfully in backend/data/');
}

export const jsonStore = {
  read: readTable,
  write: writeTable,
  init: initJsonStore
};
