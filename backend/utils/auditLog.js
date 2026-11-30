import supabase from '../config/supabase.js';

// audit_log.action only accepts these values (see database/schema.sql)
const ACTION_MAP = {
  CREATE: 'INSERT',
  INSERT: 'INSERT',
  UPDATE: 'UPDATE',
  DELETE: 'DELETE',
  VOID: 'VOID',
};

/**
 * Append a row to the audit_log table.
 * Failures are non-fatal — logged to stderr only.
 *
 * @param {object} opts
 * @param {string}  opts.table        - The affected table name
 * @param {string}  opts.recordId     - UUID of the affected record
 * @param {string}  opts.action       - 'CREATE' | 'UPDATE' | 'VOID' | 'DELETE'
 * @param {object}  [opts.oldData]    - Previous state of the record
 * @param {object}  [opts.newData]    - New state of the record
 * @param {string}  [opts.performedBy] - Actor identifier (user id or role)
 * @param {string}  [opts.note]       - Free-text note / reason
 */
export async function logAudit({ table, recordId, action, oldData, newData, performedBy, note }) {
  try {
    const { error } = await supabase.from('audit_log').insert({
      table_name: table,
      record_id: recordId ?? null,
      action: ACTION_MAP[String(action || '').toUpperCase()] || 'UPDATE',
      old_values: oldData ?? null,
      new_values: newData ?? null,
      reason: note ?? null,
      performed_by: performedBy || 'owner',
    });

    if (error) {
      console.error('[AuditLog] Insert failed:', error.message);
    }
  } catch (err) {
    console.error('[AuditLog] Unexpected error:', err.message);
  }
}
