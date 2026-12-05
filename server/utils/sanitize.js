/**
 * Input sanitization & injection protection utilities
 */

/**
 * Escapes regex special characters to prevent ReDoS (Regular Expression Denial of Service)
 */
export const escapeRegex = (str = '') => {
  if (typeof str !== 'string') return '';
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
};

/**
 * Strips HTML tags and dangerous schemes from user strings (prevents stored/reflected XSS)
 */
export const sanitizeString = (str = '') => {
  if (typeof str !== 'string') return str;
  return str
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<iframe\b[^<]*(?:(?!<\/iframe>)<[^<]*)*<\/iframe>/gi, '')
    .replace(/<(?:object|embed|svg|math)\b[^>]*>[\s\S]*?<\/(?:object|embed|svg|math)>/gi, '')
    .replace(/(?:javascript|vbscript|data\s*:\s*text\/html)\s*:[^"'\s]*/gi, '')
    .replace(/\bon\w+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');
};

const BLOCKED_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/**
 * Recursively strips prototype-pollution keys and MongoDB operator keys ('$' or '.')
 */
export const sanitizeNoSql = (obj) => {
  if (!obj || typeof obj !== 'object') {
    return typeof obj === 'string' ? sanitizeString(obj) : obj;
  }

  if (Array.isArray(obj)) {
    return obj.map(item => sanitizeNoSql(item));
  }

  const clean = {};
  for (const [key, value] of Object.entries(obj)) {
    if (BLOCKED_KEYS.has(key) || key.startsWith('$') || key.includes('.')) {
      console.warn(`[Security] Filtered potentially unsafe key: "${key}"`);
      continue;
    }
    clean[key] = sanitizeNoSql(value);
  }
  return clean;
};

/**
 * Express middleware to sanitize all incoming body, query, and params
 */
export const sanitizeInputs = (req, res, next) => {
  try {
    if (req.body && typeof req.body === 'object') {
      req.body = sanitizeNoSql(req.body);
    }
    if (req.query && typeof req.query === 'object') {
      const cleanQuery = sanitizeNoSql(req.query);
      Object.defineProperty(req, 'query', {
        value: cleanQuery,
        writable: true,
        configurable: true,
        enumerable: true
      });
    }
    if (req.params && typeof req.params === 'object') {
      req.params = sanitizeNoSql(req.params);
    }
  } catch (err) {
    console.warn('[Sanitize] Middleware warning:', err.message);
  }
  next();
};
