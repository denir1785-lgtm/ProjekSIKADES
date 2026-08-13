// lib/audit.js
import { db } from './db.js';

export function logAudit({ user, action, entity, entityId = null, detail = '', req }) {
  db.insert('audit_log', {
    user_id: user ? user.id : null,
    username: user ? user.username : 'anonim',
    action, // contoh: 'LOGIN_SUCCESS', 'LOGIN_FAILED', 'CREATE', 'UPDATE', 'DELETE', 'DOWNLOAD'
    entity, // contoh: 'archive', 'category', 'user'
    entity_id: entityId,
    detail,
    ip: req ? (req.headers['x-forwarded-for'] || req.socket.remoteAddress) : null,
    timestamp: new Date().toISOString(),
  });
}
