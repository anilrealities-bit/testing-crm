'use strict';

// Isolated persistence adapter foundation for BNR AWS testing.
// This module is intentionally NOT wired into server.js/auth_store.js yet.
// Existing CRM behavior and storage paths therefore remain unchanged.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

function createJsonFileStore(options = {}) {
  if (typeof options.filePath !== 'string' || !path.isAbsolute(options.filePath)) {
    throw new TypeError('An absolute filePath is required.');
  }
  const filePath = path.resolve(options.filePath);
  if (!path.isAbsolute(filePath)) {
    throw new TypeError('An absolute filePath is required.');
  }
  const validate = typeof options.validate === 'function' ? options.validate : () => true;

  function read(fallbackValue) {
    try {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      if (!validate(parsed)) throw new Error('Stored data failed schema validation.');
      return parsed;
    } catch (error) {
      if (error && error.code === 'ENOENT') return fallbackValue;
      throw error;
    }
  }

  function write(value) {
    if (!validate(value)) throw new TypeError('Refusing to persist data that failed schema validation.');
    fs.mkdirSync(path.dirname(filePath), { recursive: true, mode: 0o700 });
    const tempPath = filePath + '.' + process.pid + '.' + crypto.randomBytes(8).toString('hex') + '.tmp';
    let fd;
    try {
      fd = fs.openSync(tempPath, 'wx', 0o600);
      fs.writeFileSync(fd, JSON.stringify(value, null, 2), 'utf8');
      fs.fsyncSync(fd);
      fs.closeSync(fd);
      fd = undefined;
      fs.renameSync(tempPath, filePath);
      try {
        const dirFd = fs.openSync(path.dirname(filePath), 'r');
        try { fs.fsyncSync(dirFd); } finally { fs.closeSync(dirFd); }
      } catch (_) { /* Directory fsync is not supported on every platform. */ }
      return true;
    } catch (error) {
      if (fd !== undefined) {
        try { fs.closeSync(fd); } catch (_) {}
      }
      try { if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath); } catch (_) {}
      throw error;
    }
  }

  return Object.freeze({ read, write, filePath });
}

function createAwsPersistenceAdapter() {
  // Fail closed: never silently pretend that AWS persistence is active.
  throw new Error('AWS persistence is not enabled. Configure and approve an AWS adapter only after account access and zero-cost eligibility are verified.');
}

module.exports = { createJsonFileStore, createAwsPersistenceAdapter };
