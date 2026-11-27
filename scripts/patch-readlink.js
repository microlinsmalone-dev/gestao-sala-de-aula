const fs = require('fs');

if (process.platform !== 'win32') {
  return;
}

if (!process.env.NODE_OPTIONS || !process.env.NODE_OPTIONS.includes('patch-readlink.js')) {
  process.env.NODE_OPTIONS = `${process.env.NODE_OPTIONS || ''} --require=./scripts/patch-readlink.js`.trim();
}

if (fs.readlinkSync) {
  const origReadlinkSync = fs.readlinkSync;
  fs.readlinkSync = function (path, options) {
    try {
      return origReadlinkSync.call(fs, path, options);
    } catch (err) {
      if (err && err.code === 'EISDIR') {
        err.code = 'EINVAL';
      }
      throw err;
    }
  };
}

if (fs.readlink) {
  const origReadlink = fs.readlink;
  fs.readlink = function (path, options, callback) {
    const cb = typeof options === 'function' ? options : callback;
    const opt = typeof options === 'function' ? {} : options;
    return origReadlink.call(fs, path, opt, (err, linkString) => {
      if (err && err.code === 'EISDIR') {
        err.code = 'EINVAL';
      }
      if (cb) cb(err, linkString);
    });
  };
}

if (fs.promises && fs.promises.readlink) {
  const origPromisesReadlink = fs.promises.readlink;
  fs.promises.readlink = async function (path, options) {
    try {
      return await origPromisesReadlink.call(fs.promises, path, options);
    } catch (err) {
      if (err && err.code === 'EISDIR') {
        err.code = 'EINVAL';
      }
      throw err;
    }
  };
}
