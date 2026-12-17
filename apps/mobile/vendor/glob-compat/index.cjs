const modern = require("glob-modern");
const { promisify } = require("node:util");

// Jest 29 and test-exclude require the callback API; Expo uses the Promise API.
// Both use the same patched upstream walker, including ignore/root handling.
function glob(pattern, options, callback) {
  if (typeof options === "function") {
    callback = options;
    options = {};
  }
  const result = modern.glob(pattern, options || {});
  if (callback)
    result.then(
      (paths) => callback(null, paths),
      (error) => callback(error),
    );
  return result;
}
Object.assign(glob, modern);
delete glob.__esModule;
delete glob.default;
glob[promisify.custom] = (pattern, options) => modern.glob(pattern, options || {});
module.exports = glob;
module.exports.glob = glob;
module.exports.sync = modern.globSync;
module.exports.globSync = modern.globSync;
module.exports.Glob = modern.Glob;
module.exports.hasMagic = modern.hasMagic;
module.exports.escape = modern.escape;
module.exports.unescape = modern.unescape;
module.exports.iterate = modern.globIterate;
module.exports.iterateSync = modern.globIterateSync;
module.exports.stream = modern.globStream;
module.exports.streamSync = modern.globStreamSync;
module.exports.globIterate = modern.globIterate;
module.exports.globIterateSync = modern.globIterateSync;
module.exports.globStream = modern.globStream;
module.exports.globStreamSync = modern.globStreamSync;
