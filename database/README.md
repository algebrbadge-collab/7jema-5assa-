# AJJEM Barbershop — Database Setup Guide
# دليل إعداد قاعدة البيانات

---

## Overview / نظرة عامة

This schema powers the AJJEM Barbershop financial management system.
It is designed for **Supabase (PostgreSQL 15+)** and can be applied in a single
paste into the Supabase SQL Editor.

هذا المخطط يُشغّل نظام إدارة المالية لحلاقة عجم.
مصمّم لـ **Supabase (PostgreSQL 15+)** ويمكن تطبيقه بلصق ملف واحد في محرر SQL.

---

## Database Objects

### Tables (9)

| Table | Purpose | الغرض |
|---|---|---|
| `settings` | Shop config (name, timezone, currency) | إعدادات الحانوت |
| `barbers` | Barber profiles & current commission rate | ملفات الحلاقين |
| `commission_rate_history` | Immutable audit trail of rate changes | سجل تغييرات نسبة العمولة |
| `services` | Service catalogue & current prices | قائمة الخدمات |
| `transactions` | Revenue records with frozen snapshots | سجل الإيرادات |
| `expense_categories` | Lookup / classification | تصنيفات المصاريف |
| `expenses` | Operating costs (rent, utilities, etc.) | المصاريف التشغيلية |
| `barber_payments` | Commission settlement payments | دفعات الحلاقين |
| `audit_log` | Append-only change log | سجل التدقيق |

### Views (5)

| View | Description |
|---|---|
| `barber_commission_summary` | Per-barber: revenue, earned commission, paid out, outstanding balance |
| `financial_summary` | Shop-wide: total revenue, expenses, net profit, cash estimate |
| `monthly_revenue_breakdown` | Revenue grouped by calendar month (trend charts) |
| `daily_snapshots` | Revenue grouped by day (sparkline / time-series charts) |
| `unpaid_expenses` | All outstanding expenses with days overdue |

### Auto Triggers (8)

| Trigger | Table | Event | Action |
|---|---|---|---|
| `trg_barbers_updated_at` | barbers | UPDATE | Sets `updated_at` |
| `trg_services_updated_at` | services | UPDATE | Sets `updated_at` |
| `trg_transactions_updated_at` | transactions | UPDATE | Sets `updated_at` |
| `trg_expenses_updated_at` | expenses | UPDATE | Sets `updated_at` |
| `trg_settings_updated_at` | settings | UPDATE | Sets `updated_at` |
| `trg_barbers_commission_history` | barbers | UPDATE commission_rate | Inserts into `commission_rate_history` |
| `trg_transactions_voided_at` | transactions | UPDATE is_void | Sets `voided_at` |
| `trg_transactions_audit` | transactions | INSERT/UPDATE | Writes to `audit_log` |
| `trg_expenses_audit` | expenses | INSERT/UPDATE | Writes to `audit_log` |
| `trg_barber_payments_audit` | barber_payments | INSERT/UPDATE | Writes to `audit_log` |

---

## Step-by-Step Setup / خطوات الإعداد

### English

#### Prerequisites
- A Supabase project (free tier works)
- Access to the **SQL Editor** in the Supabase Dashboard

#### Step 1 — Open the SQL Editor
1. Go to [supabase.com](https://supabase.com) → your project
2. Click **SQL Editor** in the left sidebar
3. Click **New Query**

#### Step 2 — Apply the Schema
1. Open `database/schema.sql` from this project
2. Select all (`Ctrl+A`) and copy (`Ctrl+C`)
3. Paste into the Supabase SQL Editor
4. Click **Run** (or press `Ctrl+Enter`)
5. You should see: *"Success. No rows returned."*

#### Step 3 — Verify
Run this query to confirm all tables were created:

```sql
SELECT table_name
FROM   information_schema.tables
WHERE  table_schema = 'public'
ORDER  BY table_name;
```

Expected output — 9 tables:
```
audit_log
barber_payments
barbers
commission_rate_history
expense_categories
expenses
services
settings
transactions
```

#### Step 4 — Get Your API Keys
1. Go to **Project Settings → API**
2. Copy:
   - **Project URL** → `NEXT_PUBLIC_SUPABASE_URL` (or your env var name)
   - **anon public key** → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - **service_role key** → `SUPABASE_SERVICE_ROLE_KEY` (server-side only, keep secret)

> [!CAUTION]
> Never expose the `service_role` key in client-side code or public repositories.
> It bypasses all RLS policies.

#### Step 5 — Remove Sample Data (Production)
The schema includes demo data (3 barbers, 5 services, 10 transactions, 5 expenses).
To remove it before going live:

```sql
-- Remove demo transactions first (they reference barbers & services)
DELETE FROM transactions       WHERE barber_id LIKE 'a1000000%';
DELETE FROM barber_payments    WHERE barber_id LIKE 'a1000000%';
DELETE FROM commission_rate_history WHERE barber_id LIKE 'a1000000%';
DELETE FROM barbers            WHERE id         LIKE 'a1000000%';
DELETE FROM services           WHERE id         LIKE 'b2000000%';
-- Remove the 5 demo expenses (they were inserted within the last 10 days)
-- Adjust the date filter if needed:
DELETE FROM expenses WHERE description IN (
  'Monthly shop rent — November 2026',
  'Electricity bill — October 2026',
  'Hair clippers blades & shampoo restock',
  'Cleaning supplies (mop, detergent)',
  'Shop signage repair'
);
```

#### Step 6 — Update Shop Settings
```sql
UPDATE settings SET value = 'Your Shop Name' WHERE key = 'shop_name';
UPDATE settings SET value = 'اسم الحانوت'   WHERE key = 'shop_name_ar';
-- Set to your actual timezone if different:
UPDATE settings SET value = 'Africa/Tunis'   WHERE key = 'timezone';
```

---

### Arabic / العربية

#### المتطلبات
- مشروع Supabase (الخطة المجانية تكفي)
- صلاحية الوصول إلى **محرر SQL** في لوحة تحكم Supabase

#### الخطوة 1 — افتح محرر SQL
1. اذهب إلى [supabase.com](https://supabase.com) ← مشروعك
2. اضغط **SQL Editor** في الشريط الجانبي
3. اضغط **New Query**

#### الخطوة 2 — طبّق المخطط
1. افتح ملف `database/schema.sql` من المشروع
2. حدد الكل (`Ctrl+A`) ثم انسخ (`Ctrl+C`)
3. الصق في محرر SQL في Supabase
4. اضغط **Run** (أو `Ctrl+Enter`)
5. ستظهر رسالة: *"Success. No rows returned."*

#### الخطوة 3 — التحقق
شغّل هذا الاستعلام للتأكد من إنشاء الجداول:

```sql
SELECT table_name
FROM   information_schema.tables
WHERE  table_schema = 'public'
ORDER  BY table_name;
```

#### الخطوة 4 — احصل على مفاتيح API
1. اذهب إلى **Project Settings ← API**
2. انسخ:
   - **Project URL** → متغير البيئة `SUPABASE_URL`
   - **anon public key** → `SUPABASE_ANON_KEY` (جانب العميل)
   - **service_role key** → `SUPABASE_SERVICE_ROLE_KEY` (جانب الخادم فقط — سرّي)

> [!CAUTION]
> لا تضع مفتاح `service_role` في كود الواجهة الأمامية أو المستودعات العامة.
> هذا المفتاح يتجاوز جميع سياسات RLS.

#### الخطوة 5 — احذف البيانات التجريبية (للإنتاج)
راجع الأوامر في القسم الإنجليزي أعلاه.

#### الخطوة 6 — حدّث إعدادات الحانوت
```sql
UPDATE settings SET value = 'اسم حانوتك' WHERE key = 'shop_name_ar';
UPDATE settings SET value = 'Your Name'  WHERE key = 'shop_name';
```

---

## Key Design Decisions

### Snapshot Pattern
Every `transactions` row stores **frozen copies** of:
- `service_price_snapshot` — price at the moment of the transaction
- `commission_rate_snapshot` — barber's rate at the moment of the transaction
- `commission_amount` — pre-computed and stored (not derived)
- `shop_share` — pre-computed and stored

This means **past records are never affected** by price increases or commission renegotiations. Historical financial reports will always match what actually happened.

### Soft Deletes / Voiding
No financial row is ever hard-deleted. Instead:
- Set `is_void = true` and provide a `void_reason`
- All views and summaries filter `WHERE NOT is_void`
- The `voided_at` timestamp is set automatically by trigger

### Audit Trail
Three layers of auditability:
1. `audit_log` — triggered automatically on `transactions`, `expenses`, `barber_payments`
2. `commission_rate_history` — triggered automatically on barber commission changes
3. `updated_at` — maintained on all mutable tables

### Currency
All monetary values use `NUMERIC(10,3)` — three decimal places to represent TND millimes (thousandths of a dinar). Never use `FLOAT` or `REAL` for financial data.

---

## Common Queries

### Outstanding balance for all barbers
```sql
SELECT name, name_ar, outstanding_balance
FROM   barber_commission_summary
WHERE  outstanding_balance > 0
ORDER  BY outstanding_balance DESC;
```

### Today's revenue summary
```sql
SELECT * FROM daily_snapshots
WHERE  day = CURRENT_DATE;
```

### Unpaid expenses sorted by overdue days
```sql
SELECT description, amount, days_outstanding
FROM   unpaid_expenses
ORDER  BY days_outstanding DESC;
```

### Full shop financial picture
```sql
SELECT * FROM financial_summary;
```

### Full-text search for a barber
```sql
SELECT id, name, name_ar
FROM   barbers
WHERE  search_vector @@ to_tsquery('simple', 'ahmed');
```

### Full-text search for a service
```sql
SELECT id, name, name_ar, price
FROM   services
WHERE  search_vector @@ to_tsquery('simple', 'beard');
```

### Commission history for a specific barber
```sql
SELECT old_rate, new_rate, changed_by, changed_at, notes
FROM   commission_rate_history
WHERE  barber_id = '<barber-uuid>'
ORDER  BY changed_at DESC;
```

---

## File Reference

```
database/
├── schema.sql   ← Complete schema: tables, indexes, triggers, views, seed data
└── README.md    ← This file
```

---

*Schema version: 2.0 · Generated: November 2026*
