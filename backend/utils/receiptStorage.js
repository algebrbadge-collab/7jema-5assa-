import path from 'path';
import { randomUUID } from 'crypto';
import supabase from '../config/supabase.js';

/**
 * Expense receipts live in a PRIVATE Supabase Storage bucket, so they survive
 * serverless deployments (Vercel functions have no persistent disk) and are
 * only reachable through short-lived signed URLs issued to the owning shop.
 */
export const RECEIPTS_BUCKET = process.env.RECEIPTS_BUCKET || 'receipts';

/** Upload a multer memory file; returns the storage path saved in expenses.receipt_url. */
export async function uploadReceipt(file, shopId) {
  if (!file) return null;
  const ext = (path.extname(file.originalname || '') || '').toLowerCase().replace(/[^.a-z0-9]/g, '') || '.bin';
  const objectPath = `${shopId}/${new Date().toISOString().slice(0, 7)}/receipt-${randomUUID()}${ext}`;
  const { error } = await supabase.storage.from(RECEIPTS_BUCKET).upload(objectPath, file.buffer, {
    contentType: file.mimetype || 'application/octet-stream',
    upsert: false,
  });
  if (error) {
    const err = new Error(`Receipt upload failed: ${error.message}`);
    err.status = 502;
    throw err;
  }
  return `storage:${RECEIPTS_BUCKET}/${objectPath}`;
}

/** Signed URL (5 minutes) for a stored receipt that belongs to `shopId`. */
export async function signedReceiptUrl(objectPath, shopId) {
  if (!objectPath || !objectPath.startsWith(`${shopId}/`)) return null;
  const { data, error } = await supabase.storage.from(RECEIPTS_BUCKET).createSignedUrl(objectPath, 300);
  if (error) return null;
  return data?.signedUrl || null;
}
