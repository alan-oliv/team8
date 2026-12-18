import{createRequire}from'module';const require=createRequire(import.meta.url);
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __require = /* @__PURE__ */ ((x) => typeof require !== "undefined" ? require : typeof Proxy !== "undefined" ? new Proxy(x, {
  get: (a, b) => (typeof require !== "undefined" ? require : a)[b]
}) : x)(function(x) {
  if (typeof require !== "undefined") return require.apply(this, arguments);
  throw Error('Dynamic require of "' + x + '" is not supported');
});
var __commonJS = (cb, mod) => function __require2() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key2 of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key2) && key2 !== except)
        __defProp(to, key2, { get: () => from[key2], enumerable: !(desc = __getOwnPropDesc(from, key2)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// node_modules/graceful-fs/polyfills.js
var require_polyfills = __commonJS({
  "node_modules/graceful-fs/polyfills.js"(exports, module) {
    var constants = __require("constants");
    var origCwd = process.cwd;
    var cwd = null;
    var platform = process.env.GRACEFUL_FS_PLATFORM || process.platform;
    process.cwd = function() {
      if (!cwd)
        cwd = origCwd.call(process);
      return cwd;
    };
    try {
      process.cwd();
    } catch (er) {
    }
    if (typeof process.chdir === "function") {
      chdir = process.chdir;
      process.chdir = function(d) {
        cwd = null;
        chdir.call(process, d);
      };
      if (Object.setPrototypeOf) Object.setPrototypeOf(process.chdir, chdir);
    }
    var chdir;
    module.exports = patch;
    function patch(fs12) {
      if (constants.hasOwnProperty("O_SYMLINK") && process.version.match(/^v0\.6\.[0-2]|^v0\.5\./)) {
        patchLchmod(fs12);
      }
      if (!fs12.lutimes) {
        patchLutimes(fs12);
      }
      fs12.chown = chownFix(fs12.chown);
      fs12.fchown = chownFix(fs12.fchown);
      fs12.lchown = chownFix(fs12.lchown);
      fs12.chmod = chmodFix(fs12.chmod);
      fs12.fchmod = chmodFix(fs12.fchmod);
      fs12.lchmod = chmodFix(fs12.lchmod);
      fs12.chownSync = chownFixSync(fs12.chownSync);
      fs12.fchownSync = chownFixSync(fs12.fchownSync);
      fs12.lchownSync = chownFixSync(fs12.lchownSync);
      fs12.chmodSync = chmodFixSync(fs12.chmodSync);
      fs12.fchmodSync = chmodFixSync(fs12.fchmodSync);
      fs12.lchmodSync = chmodFixSync(fs12.lchmodSync);
      fs12.stat = statFix(fs12.stat);
      fs12.fstat = statFix(fs12.fstat);
      fs12.lstat = statFix(fs12.lstat);
      fs12.statSync = statFixSync(fs12.statSync);
      fs12.fstatSync = statFixSync(fs12.fstatSync);
      fs12.lstatSync = statFixSync(fs12.lstatSync);
      if (fs12.chmod && !fs12.lchmod) {
        fs12.lchmod = function(path14, mode, cb) {
          if (cb) process.nextTick(cb);
        };
        fs12.lchmodSync = function() {
        };
      }
      if (fs12.chown && !fs12.lchown) {
        fs12.lchown = function(path14, uid, gid, cb) {
          if (cb) process.nextTick(cb);
        };
        fs12.lchownSync = function() {
        };
      }
      if (platform === "win32") {
        fs12.rename = typeof fs12.rename !== "function" ? fs12.rename : (function(fs$rename) {
          function rename(from, to, cb) {
            var start = Date.now();
            var backoff = 0;
            fs$rename(from, to, function CB(er) {
              if (er && (er.code === "EACCES" || er.code === "EPERM" || er.code === "EBUSY") && Date.now() - start < 6e4) {
                setTimeout(function() {
                  fs12.stat(to, function(stater, st) {
                    if (stater && stater.code === "ENOENT")
                      fs$rename(from, to, CB);
                    else
                      cb(er);
                  });
                }, backoff);
                if (backoff < 100)
                  backoff += 10;
                return;
              }
              if (cb) cb(er);
            });
          }
          if (Object.setPrototypeOf) Object.setPrototypeOf(rename, fs$rename);
          return rename;
        })(fs12.rename);
      }
      fs12.read = typeof fs12.read !== "function" ? fs12.read : (function(fs$read) {
        function read(fd, buffer, offset, length, position, callback_) {
          var callback;
          if (callback_ && typeof callback_ === "function") {
            var eagCounter = 0;
            callback = function(er, _, __) {
              if (er && er.code === "EAGAIN" && eagCounter < 10) {
                eagCounter++;
                return fs$read.call(fs12, fd, buffer, offset, length, position, callback);
              }
              callback_.apply(this, arguments);
            };
          }
          return fs$read.call(fs12, fd, buffer, offset, length, position, callback);
        }
        if (Object.setPrototypeOf) Object.setPrototypeOf(read, fs$read);
        return read;
      })(fs12.read);
      fs12.readSync = typeof fs12.readSync !== "function" ? fs12.readSync : /* @__PURE__ */ (function(fs$readSync) {
        return function(fd, buffer, offset, length, position) {
          var eagCounter = 0;
          while (true) {
            try {
              return fs$readSync.call(fs12, fd, buffer, offset, length, position);
            } catch (er) {
              if (er.code === "EAGAIN" && eagCounter < 10) {
                eagCounter++;
                continue;
              }
              throw er;
            }
          }
        };
      })(fs12.readSync);
      function patchLchmod(fs13) {
        fs13.lchmod = function(path14, mode, callback) {
          fs13.open(
            path14,
            constants.O_WRONLY | constants.O_SYMLINK,
            mode,
            function(err, fd) {
              if (err) {
                if (callback) callback(err);
                return;
              }
              fs13.fchmod(fd, mode, function(err2) {
                fs13.close(fd, function(err22) {
                  if (callback) callback(err2 || err22);
                });
              });
            }
          );
        };
        fs13.lchmodSync = function(path14, mode) {
          var fd = fs13.openSync(path14, constants.O_WRONLY | constants.O_SYMLINK, mode);
          var threw = true;
          var ret;
          try {
            ret = fs13.fchmodSync(fd, mode);
            threw = false;
          } finally {
            if (threw) {
              try {
                fs13.closeSync(fd);
              } catch (er) {
              }
            } else {
              fs13.closeSync(fd);
            }
          }
          return ret;
        };
      }
      function patchLutimes(fs13) {
        if (constants.hasOwnProperty("O_SYMLINK") && fs13.futimes) {
          fs13.lutimes = function(path14, at, mt, cb) {
            fs13.open(path14, constants.O_SYMLINK, function(er, fd) {
              if (er) {
                if (cb) cb(er);
                return;
              }
              fs13.futimes(fd, at, mt, function(er2) {
                fs13.close(fd, function(er22) {
                  if (cb) cb(er2 || er22);
                });
              });
            });
          };
          fs13.lutimesSync = function(path14, at, mt) {
            var fd = fs13.openSync(path14, constants.O_SYMLINK);
            var ret;
            var threw = true;
            try {
              ret = fs13.futimesSync(fd, at, mt);
              threw = false;
            } finally {
              if (threw) {
                try {
                  fs13.closeSync(fd);
                } catch (er) {
                }
              } else {
                fs13.closeSync(fd);
              }
            }
            return ret;
          };
        } else if (fs13.futimes) {
          fs13.lutimes = function(_a, _b, _c, cb) {
            if (cb) process.nextTick(cb);
          };
          fs13.lutimesSync = function() {
          };
        }
      }
      function chmodFix(orig) {
        if (!orig) return orig;
        return function(target, mode, cb) {
          return orig.call(fs12, target, mode, function(er) {
            if (chownErOk(er)) er = null;
            if (cb) cb.apply(this, arguments);
          });
        };
      }
      function chmodFixSync(orig) {
        if (!orig) return orig;
        return function(target, mode) {
          try {
            return orig.call(fs12, target, mode);
          } catch (er) {
            if (!chownErOk(er)) throw er;
          }
        };
      }
      function chownFix(orig) {
        if (!orig) return orig;
        return function(target, uid, gid, cb) {
          return orig.call(fs12, target, uid, gid, function(er) {
            if (chownErOk(er)) er = null;
            if (cb) cb.apply(this, arguments);
          });
        };
      }
      function chownFixSync(orig) {
        if (!orig) return orig;
        return function(target, uid, gid) {
          try {
            return orig.call(fs12, target, uid, gid);
          } catch (er) {
            if (!chownErOk(er)) throw er;
          }
        };
      }
      function statFix(orig) {
        if (!orig) return orig;
        return function(target, options, cb) {
          if (typeof options === "function") {
            cb = options;
            options = null;
          }
          function callback(er, stats) {
            if (stats) {
              if (stats.uid < 0) stats.uid += 4294967296;
              if (stats.gid < 0) stats.gid += 4294967296;
            }
            if (cb) cb.apply(this, arguments);
          }
          return options ? orig.call(fs12, target, options, callback) : orig.call(fs12, target, callback);
        };
      }
      function statFixSync(orig) {
        if (!orig) return orig;
        return function(target, options) {
          var stats = options ? orig.call(fs12, target, options) : orig.call(fs12, target);
          if (stats) {
            if (stats.uid < 0) stats.uid += 4294967296;
            if (stats.gid < 0) stats.gid += 4294967296;
          }
          return stats;
        };
      }
      function chownErOk(er) {
        if (!er)
          return true;
        if (er.code === "ENOSYS")
          return true;
        var nonroot = !process.getuid || process.getuid() !== 0;
        if (nonroot) {
          if (er.code === "EINVAL" || er.code === "EPERM")
            return true;
        }
        return false;
      }
    }
  }
});

// node_modules/graceful-fs/legacy-streams.js
var require_legacy_streams = __commonJS({
  "node_modules/graceful-fs/legacy-streams.js"(exports, module) {
    var Stream = __require("stream").Stream;
    module.exports = legacy;
    function legacy(fs12) {
      return {
        ReadStream,
        WriteStream
      };
      function ReadStream(path14, options) {
        if (!(this instanceof ReadStream)) return new ReadStream(path14, options);
        Stream.call(this);
        var self = this;
        this.path = path14;
        this.fd = null;
        this.readable = true;
        this.paused = false;
        this.flags = "r";
        this.mode = 438;
        this.bufferSize = 64 * 1024;
        options = options || {};
        var keys = Object.keys(options);
        for (var index = 0, length = keys.length; index < length; index++) {
          var key2 = keys[index];
          this[key2] = options[key2];
        }
        if (this.encoding) this.setEncoding(this.encoding);
        if (this.start !== void 0) {
          if ("number" !== typeof this.start) {
            throw TypeError("start must be a Number");
          }
          if (this.end === void 0) {
            this.end = Infinity;
          } else if ("number" !== typeof this.end) {
            throw TypeError("end must be a Number");
          }
          if (this.start > this.end) {
            throw new Error("start must be <= end");
          }
          this.pos = this.start;
        }
        if (this.fd !== null) {
          process.nextTick(function() {
            self._read();
          });
          return;
        }
        fs12.open(this.path, this.flags, this.mode, function(err, fd) {
          if (err) {
            self.emit("error", err);
            self.readable = false;
            return;
          }
          self.fd = fd;
          self.emit("open", fd);
          self._read();
        });
      }
      function WriteStream(path14, options) {
        if (!(this instanceof WriteStream)) return new WriteStream(path14, options);
        Stream.call(this);
        this.path = path14;
        this.fd = null;
        this.writable = true;
        this.flags = "w";
        this.encoding = "binary";
        this.mode = 438;
        this.bytesWritten = 0;
        options = options || {};
        var keys = Object.keys(options);
        for (var index = 0, length = keys.length; index < length; index++) {
          var key2 = keys[index];
          this[key2] = options[key2];
        }
        if (this.start !== void 0) {
          if ("number" !== typeof this.start) {
            throw TypeError("start must be a Number");
          }
          if (this.start < 0) {
            throw new Error("start must be >= zero");
          }
          this.pos = this.start;
        }
        this.busy = false;
        this._queue = [];
        if (this.fd === null) {
          this._open = fs12.open;
          this._queue.push([this._open, this.path, this.flags, this.mode, void 0]);
          this.flush();
        }
      }
    }
  }
});

// node_modules/graceful-fs/clone.js
var require_clone = __commonJS({
  "node_modules/graceful-fs/clone.js"(exports, module) {
    "use strict";
    module.exports = clone;
    var getPrototypeOf = Object.getPrototypeOf || function(obj) {
      return obj.__proto__;
    };
    function clone(obj) {
      if (obj === null || typeof obj !== "object")
        return obj;
      if (obj instanceof Object)
        var copy = { __proto__: getPrototypeOf(obj) };
      else
        var copy = /* @__PURE__ */ Object.create(null);
      Object.getOwnPropertyNames(obj).forEach(function(key2) {
        Object.defineProperty(copy, key2, Object.getOwnPropertyDescriptor(obj, key2));
      });
      return copy;
    }
  }
});

// node_modules/graceful-fs/graceful-fs.js
var require_graceful_fs = __commonJS({
  "node_modules/graceful-fs/graceful-fs.js"(exports, module) {
    var fs12 = __require("fs");
    var polyfills = require_polyfills();
    var legacy = require_legacy_streams();
    var clone = require_clone();
    var util = __require("util");
    var gracefulQueue;
    var previousSymbol;
    if (typeof Symbol === "function" && typeof Symbol.for === "function") {
      gracefulQueue = /* @__PURE__ */ Symbol.for("graceful-fs.queue");
      previousSymbol = /* @__PURE__ */ Symbol.for("graceful-fs.previous");
    } else {
      gracefulQueue = "___graceful-fs.queue";
      previousSymbol = "___graceful-fs.previous";
    }
    function noop() {
    }
    function publishQueue(context, queue2) {
      Object.defineProperty(context, gracefulQueue, {
        get: function() {
          return queue2;
        }
      });
    }
    var debug2 = noop;
    if (util.debuglog)
      debug2 = util.debuglog("gfs4");
    else if (/\bgfs4\b/i.test(process.env.NODE_DEBUG || ""))
      debug2 = function() {
        var m = util.format.apply(util, arguments);
        m = "GFS4: " + m.split(/\n/).join("\nGFS4: ");
        console.error(m);
      };
    if (!fs12[gracefulQueue]) {
      queue = global[gracefulQueue] || [];
      publishQueue(fs12, queue);
      fs12.close = (function(fs$close) {
        function close(fd, cb) {
          return fs$close.call(fs12, fd, function(err) {
            if (!err) {
              resetQueue();
            }
            if (typeof cb === "function")
              cb.apply(this, arguments);
          });
        }
        Object.defineProperty(close, previousSymbol, {
          value: fs$close
        });
        return close;
      })(fs12.close);
      fs12.closeSync = (function(fs$closeSync) {
        function closeSync(fd) {
          fs$closeSync.apply(fs12, arguments);
          resetQueue();
        }
        Object.defineProperty(closeSync, previousSymbol, {
          value: fs$closeSync
        });
        return closeSync;
      })(fs12.closeSync);
      if (/\bgfs4\b/i.test(process.env.NODE_DEBUG || "")) {
        process.on("exit", function() {
          debug2(fs12[gracefulQueue]);
          __require("assert").equal(fs12[gracefulQueue].length, 0);
        });
      }
    }
    var queue;
    if (!global[gracefulQueue]) {
      publishQueue(global, fs12[gracefulQueue]);
    }
    module.exports = patch(clone(fs12));
    if (process.env.TEST_GRACEFUL_FS_GLOBAL_PATCH && !fs12.__patched) {
      module.exports = patch(fs12);
      fs12.__patched = true;
    }
    function patch(fs13) {
      polyfills(fs13);
      fs13.gracefulify = patch;
      fs13.createReadStream = createReadStream;
      fs13.createWriteStream = createWriteStream;
      var fs$readFile = fs13.readFile;
      fs13.readFile = readFile;
      function readFile(path14, options, cb) {
        if (typeof options === "function")
          cb = options, options = null;
        return go$readFile(path14, options, cb);
        function go$readFile(path15, options2, cb2, startTime) {
          return fs$readFile(path15, options2, function(err) {
            if (err && (err.code === "EMFILE" || err.code === "ENFILE"))
              enqueue([go$readFile, [path15, options2, cb2], err, startTime || Date.now(), Date.now()]);
            else {
              if (typeof cb2 === "function")
                cb2.apply(this, arguments);
            }
          });
        }
      }
      var fs$writeFile = fs13.writeFile;
      fs13.writeFile = writeFile;
      function writeFile(path14, data, options, cb) {
        if (typeof options === "function")
          cb = options, options = null;
        return go$writeFile(path14, data, options, cb);
        function go$writeFile(path15, data2, options2, cb2, startTime) {
          return fs$writeFile(path15, data2, options2, function(err) {
            if (err && (err.code === "EMFILE" || err.code === "ENFILE"))
              enqueue([go$writeFile, [path15, data2, options2, cb2], err, startTime || Date.now(), Date.now()]);
            else {
              if (typeof cb2 === "function")
                cb2.apply(this, arguments);
            }
          });
        }
      }
      var fs$appendFile = fs13.appendFile;
      if (fs$appendFile)
        fs13.appendFile = appendFile;
      function appendFile(path14, data, options, cb) {
        if (typeof options === "function")
          cb = options, options = null;
        return go$appendFile(path14, data, options, cb);
        function go$appendFile(path15, data2, options2, cb2, startTime) {
          return fs$appendFile(path15, data2, options2, function(err) {
            if (err && (err.code === "EMFILE" || err.code === "ENFILE"))
              enqueue([go$appendFile, [path15, data2, options2, cb2], err, startTime || Date.now(), Date.now()]);
            else {
              if (typeof cb2 === "function")
                cb2.apply(this, arguments);
            }
          });
        }
      }
      var fs$copyFile = fs13.copyFile;
      if (fs$copyFile)
        fs13.copyFile = copyFile;
      function copyFile(src, dest, flags, cb) {
        if (typeof flags === "function") {
          cb = flags;
          flags = 0;
        }
        return go$copyFile(src, dest, flags, cb);
        function go$copyFile(src2, dest2, flags2, cb2, startTime) {
          return fs$copyFile(src2, dest2, flags2, function(err) {
            if (err && (err.code === "EMFILE" || err.code === "ENFILE"))
              enqueue([go$copyFile, [src2, dest2, flags2, cb2], err, startTime || Date.now(), Date.now()]);
            else {
              if (typeof cb2 === "function")
                cb2.apply(this, arguments);
            }
          });
        }
      }
      var fs$readdir = fs13.readdir;
      fs13.readdir = readdir;
      var noReaddirOptionVersions = /^v[0-5]\./;
      function readdir(path14, options, cb) {
        if (typeof options === "function")
          cb = options, options = null;
        var go$readdir = noReaddirOptionVersions.test(process.version) ? function go$readdir2(path15, options2, cb2, startTime) {
          return fs$readdir(path15, fs$readdirCallback(
            path15,
            options2,
            cb2,
            startTime
          ));
        } : function go$readdir2(path15, options2, cb2, startTime) {
          return fs$readdir(path15, options2, fs$readdirCallback(
            path15,
            options2,
            cb2,
            startTime
          ));
        };
        return go$readdir(path14, options, cb);
        function fs$readdirCallback(path15, options2, cb2, startTime) {
          return function(err, files) {
            if (err && (err.code === "EMFILE" || err.code === "ENFILE"))
              enqueue([
                go$readdir,
                [path15, options2, cb2],
                err,
                startTime || Date.now(),
                Date.now()
              ]);
            else {
              if (files && files.sort)
                files.sort();
              if (typeof cb2 === "function")
                cb2.call(this, err, files);
            }
          };
        }
      }
      if (process.version.substr(0, 4) === "v0.8") {
        var legStreams = legacy(fs13);
        ReadStream = legStreams.ReadStream;
        WriteStream = legStreams.WriteStream;
      }
      var fs$ReadStream = fs13.ReadStream;
      if (fs$ReadStream) {
        ReadStream.prototype = Object.create(fs$ReadStream.prototype);
        ReadStream.prototype.open = ReadStream$open;
      }
      var fs$WriteStream = fs13.WriteStream;
      if (fs$WriteStream) {
        WriteStream.prototype = Object.create(fs$WriteStream.prototype);
        WriteStream.prototype.open = WriteStream$open;
      }
      Object.defineProperty(fs13, "ReadStream", {
        get: function() {
          return ReadStream;
        },
        set: function(val) {
          ReadStream = val;
        },
        enumerable: true,
        configurable: true
      });
      Object.defineProperty(fs13, "WriteStream", {
        get: function() {
          return WriteStream;
        },
        set: function(val) {
          WriteStream = val;
        },
        enumerable: true,
        configurable: true
      });
      var FileReadStream = ReadStream;
      Object.defineProperty(fs13, "FileReadStream", {
        get: function() {
          return FileReadStream;
        },
        set: function(val) {
          FileReadStream = val;
        },
        enumerable: true,
        configurable: true
      });
      var FileWriteStream = WriteStream;
      Object.defineProperty(fs13, "FileWriteStream", {
        get: function() {
          return FileWriteStream;
        },
        set: function(val) {
          FileWriteStream = val;
        },
        enumerable: true,
        configurable: true
      });
      function ReadStream(path14, options) {
        if (this instanceof ReadStream)
          return fs$ReadStream.apply(this, arguments), this;
        else
          return ReadStream.apply(Object.create(ReadStream.prototype), arguments);
      }
      function ReadStream$open() {
        var that = this;
        open(that.path, that.flags, that.mode, function(err, fd) {
          if (err) {
            if (that.autoClose)
              that.destroy();
            that.emit("error", err);
          } else {
            that.fd = fd;
            that.emit("open", fd);
            that.read();
          }
        });
      }
      function WriteStream(path14, options) {
        if (this instanceof WriteStream)
          return fs$WriteStream.apply(this, arguments), this;
        else
          return WriteStream.apply(Object.create(WriteStream.prototype), arguments);
      }
      function WriteStream$open() {
        var that = this;
        open(that.path, that.flags, that.mode, function(err, fd) {
          if (err) {
            that.destroy();
            that.emit("error", err);
          } else {
            that.fd = fd;
            that.emit("open", fd);
          }
        });
      }
      function createReadStream(path14, options) {
        return new fs13.ReadStream(path14, options);
      }
      function createWriteStream(path14, options) {
        return new fs13.WriteStream(path14, options);
      }
      var fs$open = fs13.open;
      fs13.open = open;
      function open(path14, flags, mode, cb) {
        if (typeof mode === "function")
          cb = mode, mode = null;
        return go$open(path14, flags, mode, cb);
        function go$open(path15, flags2, mode2, cb2, startTime) {
          return fs$open(path15, flags2, mode2, function(err, fd) {
            if (err && (err.code === "EMFILE" || err.code === "ENFILE"))
              enqueue([go$open, [path15, flags2, mode2, cb2], err, startTime || Date.now(), Date.now()]);
            else {
              if (typeof cb2 === "function")
                cb2.apply(this, arguments);
            }
          });
        }
      }
      return fs13;
    }
    function enqueue(elem) {
      debug2("ENQUEUE", elem[0].name, elem[1]);
      fs12[gracefulQueue].push(elem);
      retry();
    }
    var retryTimer;
    function resetQueue() {
      var now = Date.now();
      for (var i = 0; i < fs12[gracefulQueue].length; ++i) {
        if (fs12[gracefulQueue][i].length > 2) {
          fs12[gracefulQueue][i][3] = now;
          fs12[gracefulQueue][i][4] = now;
        }
      }
      retry();
    }
    function retry() {
      clearTimeout(retryTimer);
      retryTimer = void 0;
      if (fs12[gracefulQueue].length === 0)
        return;
      var elem = fs12[gracefulQueue].shift();
      var fn = elem[0];
      var args = elem[1];
      var err = elem[2];
      var startTime = elem[3];
      var lastTime = elem[4];
      if (startTime === void 0) {
        debug2("RETRY", fn.name, args);
        fn.apply(null, args);
      } else if (Date.now() - startTime >= 6e4) {
        debug2("TIMEOUT", fn.name, args);
        var cb = args.pop();
        if (typeof cb === "function")
          cb.call(null, err);
      } else {
        var sinceAttempt = Date.now() - lastTime;
        var sinceStart = Math.max(lastTime - startTime, 1);
        var desiredDelay = Math.min(sinceStart * 1.2, 100);
        if (sinceAttempt >= desiredDelay) {
          debug2("RETRY", fn.name, args);
          fn.apply(null, args.concat([startTime]));
        } else {
          fs12[gracefulQueue].push(elem);
        }
      }
      if (retryTimer === void 0) {
        retryTimer = setTimeout(retry, 0);
      }
    }
  }
});

// node_modules/retry/lib/retry_operation.js
var require_retry_operation = __commonJS({
  "node_modules/retry/lib/retry_operation.js"(exports, module) {
    function RetryOperation(timeouts, options) {
      if (typeof options === "boolean") {
        options = { forever: options };
      }
      this._originalTimeouts = JSON.parse(JSON.stringify(timeouts));
      this._timeouts = timeouts;
      this._options = options || {};
      this._maxRetryTime = options && options.maxRetryTime || Infinity;
      this._fn = null;
      this._errors = [];
      this._attempts = 1;
      this._operationTimeout = null;
      this._operationTimeoutCb = null;
      this._timeout = null;
      this._operationStart = null;
      if (this._options.forever) {
        this._cachedTimeouts = this._timeouts.slice(0);
      }
    }
    module.exports = RetryOperation;
    RetryOperation.prototype.reset = function() {
      this._attempts = 1;
      this._timeouts = this._originalTimeouts;
    };
    RetryOperation.prototype.stop = function() {
      if (this._timeout) {
        clearTimeout(this._timeout);
      }
      this._timeouts = [];
      this._cachedTimeouts = null;
    };
    RetryOperation.prototype.retry = function(err) {
      if (this._timeout) {
        clearTimeout(this._timeout);
      }
      if (!err) {
        return false;
      }
      var currentTime = (/* @__PURE__ */ new Date()).getTime();
      if (err && currentTime - this._operationStart >= this._maxRetryTime) {
        this._errors.unshift(new Error("RetryOperation timeout occurred"));
        return false;
      }
      this._errors.push(err);
      var timeout = this._timeouts.shift();
      if (timeout === void 0) {
        if (this._cachedTimeouts) {
          this._errors.splice(this._errors.length - 1, this._errors.length);
          this._timeouts = this._cachedTimeouts.slice(0);
          timeout = this._timeouts.shift();
        } else {
          return false;
        }
      }
      var self = this;
      var timer = setTimeout(function() {
        self._attempts++;
        if (self._operationTimeoutCb) {
          self._timeout = setTimeout(function() {
            self._operationTimeoutCb(self._attempts);
          }, self._operationTimeout);
          if (self._options.unref) {
            self._timeout.unref();
          }
        }
        self._fn(self._attempts);
      }, timeout);
      if (this._options.unref) {
        timer.unref();
      }
      return true;
    };
    RetryOperation.prototype.attempt = function(fn, timeoutOps) {
      this._fn = fn;
      if (timeoutOps) {
        if (timeoutOps.timeout) {
          this._operationTimeout = timeoutOps.timeout;
        }
        if (timeoutOps.cb) {
          this._operationTimeoutCb = timeoutOps.cb;
        }
      }
      var self = this;
      if (this._operationTimeoutCb) {
        this._timeout = setTimeout(function() {
          self._operationTimeoutCb();
        }, self._operationTimeout);
      }
      this._operationStart = (/* @__PURE__ */ new Date()).getTime();
      this._fn(this._attempts);
    };
    RetryOperation.prototype.try = function(fn) {
      console.log("Using RetryOperation.try() is deprecated");
      this.attempt(fn);
    };
    RetryOperation.prototype.start = function(fn) {
      console.log("Using RetryOperation.start() is deprecated");
      this.attempt(fn);
    };
    RetryOperation.prototype.start = RetryOperation.prototype.try;
    RetryOperation.prototype.errors = function() {
      return this._errors;
    };
    RetryOperation.prototype.attempts = function() {
      return this._attempts;
    };
    RetryOperation.prototype.mainError = function() {
      if (this._errors.length === 0) {
        return null;
      }
      var counts = {};
      var mainError = null;
      var mainErrorCount = 0;
      for (var i = 0; i < this._errors.length; i++) {
        var error = this._errors[i];
        var message = error.message;
        var count = (counts[message] || 0) + 1;
        counts[message] = count;
        if (count >= mainErrorCount) {
          mainError = error;
          mainErrorCount = count;
        }
      }
      return mainError;
    };
  }
});

// node_modules/retry/lib/retry.js
var require_retry = __commonJS({
  "node_modules/retry/lib/retry.js"(exports) {
    var RetryOperation = require_retry_operation();
    exports.operation = function(options) {
      var timeouts = exports.timeouts(options);
      return new RetryOperation(timeouts, {
        forever: options && options.forever,
        unref: options && options.unref,
        maxRetryTime: options && options.maxRetryTime
      });
    };
    exports.timeouts = function(options) {
      if (options instanceof Array) {
        return [].concat(options);
      }
      var opts = {
        retries: 10,
        factor: 2,
        minTimeout: 1 * 1e3,
        maxTimeout: Infinity,
        randomize: false
      };
      for (var key2 in options) {
        opts[key2] = options[key2];
      }
      if (opts.minTimeout > opts.maxTimeout) {
        throw new Error("minTimeout is greater than maxTimeout");
      }
      var timeouts = [];
      for (var i = 0; i < opts.retries; i++) {
        timeouts.push(this.createTimeout(i, opts));
      }
      if (options && options.forever && !timeouts.length) {
        timeouts.push(this.createTimeout(i, opts));
      }
      timeouts.sort(function(a, b) {
        return a - b;
      });
      return timeouts;
    };
    exports.createTimeout = function(attempt, opts) {
      var random = opts.randomize ? Math.random() + 1 : 1;
      var timeout = Math.round(random * opts.minTimeout * Math.pow(opts.factor, attempt));
      timeout = Math.min(timeout, opts.maxTimeout);
      return timeout;
    };
    exports.wrap = function(obj, options, methods) {
      if (options instanceof Array) {
        methods = options;
        options = null;
      }
      if (!methods) {
        methods = [];
        for (var key2 in obj) {
          if (typeof obj[key2] === "function") {
            methods.push(key2);
          }
        }
      }
      for (var i = 0; i < methods.length; i++) {
        var method = methods[i];
        var original = obj[method];
        obj[method] = function retryWrapper(original2) {
          var op = exports.operation(options);
          var args = Array.prototype.slice.call(arguments, 1);
          var callback = args.pop();
          args.push(function(err) {
            if (op.retry(err)) {
              return;
            }
            if (err) {
              arguments[0] = op.mainError();
            }
            callback.apply(this, arguments);
          });
          op.attempt(function() {
            original2.apply(obj, args);
          });
        }.bind(obj, original);
        obj[method].options = options;
      }
    };
  }
});

// node_modules/retry/index.js
var require_retry2 = __commonJS({
  "node_modules/retry/index.js"(exports, module) {
    module.exports = require_retry();
  }
});

// node_modules/signal-exit/signals.js
var require_signals = __commonJS({
  "node_modules/signal-exit/signals.js"(exports, module) {
    module.exports = [
      "SIGABRT",
      "SIGALRM",
      "SIGHUP",
      "SIGINT",
      "SIGTERM"
    ];
    if (process.platform !== "win32") {
      module.exports.push(
        "SIGVTALRM",
        "SIGXCPU",
        "SIGXFSZ",
        "SIGUSR2",
        "SIGTRAP",
        "SIGSYS",
        "SIGQUIT",
        "SIGIOT"
        // should detect profiler and enable/disable accordingly.
        // see #21
        // 'SIGPROF'
      );
    }
    if (process.platform === "linux") {
      module.exports.push(
        "SIGIO",
        "SIGPOLL",
        "SIGPWR",
        "SIGSTKFLT",
        "SIGUNUSED"
      );
    }
  }
});

// node_modules/signal-exit/index.js
var require_signal_exit = __commonJS({
  "node_modules/signal-exit/index.js"(exports, module) {
    var process2 = global.process;
    var processOk = function(process3) {
      return process3 && typeof process3 === "object" && typeof process3.removeListener === "function" && typeof process3.emit === "function" && typeof process3.reallyExit === "function" && typeof process3.listeners === "function" && typeof process3.kill === "function" && typeof process3.pid === "number" && typeof process3.on === "function";
    };
    if (!processOk(process2)) {
      module.exports = function() {
        return function() {
        };
      };
    } else {
      assert = __require("assert");
      signals = require_signals();
      isWin = /^win/i.test(process2.platform);
      EE = __require("events");
      if (typeof EE !== "function") {
        EE = EE.EventEmitter;
      }
      if (process2.__signal_exit_emitter__) {
        emitter = process2.__signal_exit_emitter__;
      } else {
        emitter = process2.__signal_exit_emitter__ = new EE();
        emitter.count = 0;
        emitter.emitted = {};
      }
      if (!emitter.infinite) {
        emitter.setMaxListeners(Infinity);
        emitter.infinite = true;
      }
      module.exports = function(cb, opts) {
        if (!processOk(global.process)) {
          return function() {
          };
        }
        assert.equal(typeof cb, "function", "a callback must be provided for exit handler");
        if (loaded === false) {
          load();
        }
        var ev = "exit";
        if (opts && opts.alwaysLast) {
          ev = "afterexit";
        }
        var remove = function() {
          emitter.removeListener(ev, cb);
          if (emitter.listeners("exit").length === 0 && emitter.listeners("afterexit").length === 0) {
            unload();
          }
        };
        emitter.on(ev, cb);
        return remove;
      };
      unload = function unload2() {
        if (!loaded || !processOk(global.process)) {
          return;
        }
        loaded = false;
        signals.forEach(function(sig) {
          try {
            process2.removeListener(sig, sigListeners[sig]);
          } catch (er) {
          }
        });
        process2.emit = originalProcessEmit;
        process2.reallyExit = originalProcessReallyExit;
        emitter.count -= 1;
      };
      module.exports.unload = unload;
      emit = function emit2(event, code, signal) {
        if (emitter.emitted[event]) {
          return;
        }
        emitter.emitted[event] = true;
        emitter.emit(event, code, signal);
      };
      sigListeners = {};
      signals.forEach(function(sig) {
        sigListeners[sig] = function listener() {
          if (!processOk(global.process)) {
            return;
          }
          var listeners = process2.listeners(sig);
          if (listeners.length === emitter.count) {
            unload();
            emit("exit", null, sig);
            emit("afterexit", null, sig);
            if (isWin && sig === "SIGHUP") {
              sig = "SIGINT";
            }
            process2.kill(process2.pid, sig);
          }
        };
      });
      module.exports.signals = function() {
        return signals;
      };
      loaded = false;
      load = function load2() {
        if (loaded || !processOk(global.process)) {
          return;
        }
        loaded = true;
        emitter.count += 1;
        signals = signals.filter(function(sig) {
          try {
            process2.on(sig, sigListeners[sig]);
            return true;
          } catch (er) {
            return false;
          }
        });
        process2.emit = processEmit;
        process2.reallyExit = processReallyExit;
      };
      module.exports.load = load;
      originalProcessReallyExit = process2.reallyExit;
      processReallyExit = function processReallyExit2(code) {
        if (!processOk(global.process)) {
          return;
        }
        process2.exitCode = code || /* istanbul ignore next */
        0;
        emit("exit", process2.exitCode, null);
        emit("afterexit", process2.exitCode, null);
        originalProcessReallyExit.call(process2, process2.exitCode);
      };
      originalProcessEmit = process2.emit;
      processEmit = function processEmit2(ev, arg) {
        if (ev === "exit" && processOk(global.process)) {
          if (arg !== void 0) {
            process2.exitCode = arg;
          }
          var ret = originalProcessEmit.apply(this, arguments);
          emit("exit", process2.exitCode, null);
          emit("afterexit", process2.exitCode, null);
          return ret;
        } else {
          return originalProcessEmit.apply(this, arguments);
        }
      };
    }
    var assert;
    var signals;
    var isWin;
    var EE;
    var emitter;
    var unload;
    var emit;
    var sigListeners;
    var loaded;
    var load;
    var originalProcessReallyExit;
    var processReallyExit;
    var originalProcessEmit;
    var processEmit;
  }
});

// node_modules/proper-lockfile/lib/mtime-precision.js
var require_mtime_precision = __commonJS({
  "node_modules/proper-lockfile/lib/mtime-precision.js"(exports, module) {
    "use strict";
    var cacheSymbol = /* @__PURE__ */ Symbol();
    function probe(file, fs12, callback) {
      const cachedPrecision = fs12[cacheSymbol];
      if (cachedPrecision) {
        return fs12.stat(file, (err, stat) => {
          if (err) {
            return callback(err);
          }
          callback(null, stat.mtime, cachedPrecision);
        });
      }
      const mtime = new Date(Math.ceil(Date.now() / 1e3) * 1e3 + 5);
      fs12.utimes(file, mtime, mtime, (err) => {
        if (err) {
          return callback(err);
        }
        fs12.stat(file, (err2, stat) => {
          if (err2) {
            return callback(err2);
          }
          const precision = stat.mtime.getTime() % 1e3 === 0 ? "s" : "ms";
          Object.defineProperty(fs12, cacheSymbol, { value: precision });
          callback(null, stat.mtime, precision);
        });
      });
    }
    function getMtime(precision) {
      let now = Date.now();
      if (precision === "s") {
        now = Math.ceil(now / 1e3) * 1e3;
      }
      return new Date(now);
    }
    module.exports.probe = probe;
    module.exports.getMtime = getMtime;
  }
});

// node_modules/proper-lockfile/lib/lockfile.js
var require_lockfile = __commonJS({
  "node_modules/proper-lockfile/lib/lockfile.js"(exports, module) {
    "use strict";
    var path14 = __require("path");
    var fs12 = require_graceful_fs();
    var retry = require_retry2();
    var onExit = require_signal_exit();
    var mtimePrecision = require_mtime_precision();
    var locks = {};
    function getLockFile(file, options) {
      return options.lockfilePath || `${file}.lock`;
    }
    function resolveCanonicalPath(file, options, callback) {
      if (!options.realpath) {
        return callback(null, path14.resolve(file));
      }
      options.fs.realpath(file, callback);
    }
    function acquireLock(file, options, callback) {
      const lockfilePath = getLockFile(file, options);
      options.fs.mkdir(lockfilePath, (err) => {
        if (!err) {
          return mtimePrecision.probe(lockfilePath, options.fs, (err2, mtime, mtimePrecision2) => {
            if (err2) {
              options.fs.rmdir(lockfilePath, () => {
              });
              return callback(err2);
            }
            callback(null, mtime, mtimePrecision2);
          });
        }
        if (err.code !== "EEXIST") {
          return callback(err);
        }
        if (options.stale <= 0) {
          return callback(Object.assign(new Error("Lock file is already being held"), { code: "ELOCKED", file }));
        }
        options.fs.stat(lockfilePath, (err2, stat) => {
          if (err2) {
            if (err2.code === "ENOENT") {
              return acquireLock(file, { ...options, stale: 0 }, callback);
            }
            return callback(err2);
          }
          if (!isLockStale(stat, options)) {
            return callback(Object.assign(new Error("Lock file is already being held"), { code: "ELOCKED", file }));
          }
          removeLock(file, options, (err3) => {
            if (err3) {
              return callback(err3);
            }
            acquireLock(file, { ...options, stale: 0 }, callback);
          });
        });
      });
    }
    function isLockStale(stat, options) {
      return stat.mtime.getTime() < Date.now() - options.stale;
    }
    function removeLock(file, options, callback) {
      options.fs.rmdir(getLockFile(file, options), (err) => {
        if (err && err.code !== "ENOENT") {
          return callback(err);
        }
        callback();
      });
    }
    function updateLock(file, options) {
      const lock2 = locks[file];
      if (lock2.updateTimeout) {
        return;
      }
      lock2.updateDelay = lock2.updateDelay || options.update;
      lock2.updateTimeout = setTimeout(() => {
        lock2.updateTimeout = null;
        options.fs.stat(lock2.lockfilePath, (err, stat) => {
          const isOverThreshold = lock2.lastUpdate + options.stale < Date.now();
          if (err) {
            if (err.code === "ENOENT" || isOverThreshold) {
              return setLockAsCompromised(file, lock2, Object.assign(err, { code: "ECOMPROMISED" }));
            }
            lock2.updateDelay = 1e3;
            return updateLock(file, options);
          }
          const isMtimeOurs = lock2.mtime.getTime() === stat.mtime.getTime();
          if (!isMtimeOurs) {
            return setLockAsCompromised(
              file,
              lock2,
              Object.assign(
                new Error("Unable to update lock within the stale threshold"),
                { code: "ECOMPROMISED" }
              )
            );
          }
          const mtime = mtimePrecision.getMtime(lock2.mtimePrecision);
          options.fs.utimes(lock2.lockfilePath, mtime, mtime, (err2) => {
            const isOverThreshold2 = lock2.lastUpdate + options.stale < Date.now();
            if (lock2.released) {
              return;
            }
            if (err2) {
              if (err2.code === "ENOENT" || isOverThreshold2) {
                return setLockAsCompromised(file, lock2, Object.assign(err2, { code: "ECOMPROMISED" }));
              }
              lock2.updateDelay = 1e3;
              return updateLock(file, options);
            }
            lock2.mtime = mtime;
            lock2.lastUpdate = Date.now();
            lock2.updateDelay = null;
            updateLock(file, options);
          });
        });
      }, lock2.updateDelay);
      if (lock2.updateTimeout.unref) {
        lock2.updateTimeout.unref();
      }
    }
    function setLockAsCompromised(file, lock2, err) {
      lock2.released = true;
      if (lock2.updateTimeout) {
        clearTimeout(lock2.updateTimeout);
      }
      if (locks[file] === lock2) {
        delete locks[file];
      }
      lock2.options.onCompromised(err);
    }
    function lock(file, options, callback) {
      options = {
        stale: 1e4,
        update: null,
        realpath: true,
        retries: 0,
        fs: fs12,
        onCompromised: (err) => {
          throw err;
        },
        ...options
      };
      options.retries = options.retries || 0;
      options.retries = typeof options.retries === "number" ? { retries: options.retries } : options.retries;
      options.stale = Math.max(options.stale || 0, 2e3);
      options.update = options.update == null ? options.stale / 2 : options.update || 0;
      options.update = Math.max(Math.min(options.update, options.stale / 2), 1e3);
      resolveCanonicalPath(file, options, (err, file2) => {
        if (err) {
          return callback(err);
        }
        const operation = retry.operation(options.retries);
        operation.attempt(() => {
          acquireLock(file2, options, (err2, mtime, mtimePrecision2) => {
            if (operation.retry(err2)) {
              return;
            }
            if (err2) {
              return callback(operation.mainError());
            }
            const lock2 = locks[file2] = {
              lockfilePath: getLockFile(file2, options),
              mtime,
              mtimePrecision: mtimePrecision2,
              options,
              lastUpdate: Date.now()
            };
            updateLock(file2, options);
            callback(null, (releasedCallback) => {
              if (lock2.released) {
                return releasedCallback && releasedCallback(Object.assign(new Error("Lock is already released"), { code: "ERELEASED" }));
              }
              unlock(file2, { ...options, realpath: false }, releasedCallback);
            });
          });
        });
      });
    }
    function unlock(file, options, callback) {
      options = {
        fs: fs12,
        realpath: true,
        ...options
      };
      resolveCanonicalPath(file, options, (err, file2) => {
        if (err) {
          return callback(err);
        }
        const lock2 = locks[file2];
        if (!lock2) {
          return callback(Object.assign(new Error("Lock is not acquired/owned by you"), { code: "ENOTACQUIRED" }));
        }
        lock2.updateTimeout && clearTimeout(lock2.updateTimeout);
        lock2.released = true;
        delete locks[file2];
        removeLock(file2, options, callback);
      });
    }
    function check(file, options, callback) {
      options = {
        stale: 1e4,
        realpath: true,
        fs: fs12,
        ...options
      };
      options.stale = Math.max(options.stale || 0, 2e3);
      resolveCanonicalPath(file, options, (err, file2) => {
        if (err) {
          return callback(err);
        }
        options.fs.stat(getLockFile(file2, options), (err2, stat) => {
          if (err2) {
            return err2.code === "ENOENT" ? callback(null, false) : callback(err2);
          }
          return callback(null, !isLockStale(stat, options));
        });
      });
    }
    function getLocks() {
      return locks;
    }
    onExit(() => {
      for (const file in locks) {
        const options = locks[file].options;
        try {
          options.fs.rmdirSync(getLockFile(file, options));
        } catch (e) {
        }
      }
    });
    module.exports.lock = lock;
    module.exports.unlock = unlock;
    module.exports.check = check;
    module.exports.getLocks = getLocks;
  }
});

// node_modules/proper-lockfile/lib/adapter.js
var require_adapter = __commonJS({
  "node_modules/proper-lockfile/lib/adapter.js"(exports, module) {
    "use strict";
    var fs12 = require_graceful_fs();
    function createSyncFs(fs13) {
      const methods = ["mkdir", "realpath", "stat", "rmdir", "utimes"];
      const newFs = { ...fs13 };
      methods.forEach((method) => {
        newFs[method] = (...args) => {
          const callback = args.pop();
          let ret;
          try {
            ret = fs13[`${method}Sync`](...args);
          } catch (err) {
            return callback(err);
          }
          callback(null, ret);
        };
      });
      return newFs;
    }
    function toPromise(method) {
      return (...args) => new Promise((resolve, reject) => {
        args.push((err, result) => {
          if (err) {
            reject(err);
          } else {
            resolve(result);
          }
        });
        method(...args);
      });
    }
    function toSync(method) {
      return (...args) => {
        let err;
        let result;
        args.push((_err, _result) => {
          err = _err;
          result = _result;
        });
        method(...args);
        if (err) {
          throw err;
        }
        return result;
      };
    }
    function toSyncOptions(options) {
      options = { ...options };
      options.fs = createSyncFs(options.fs || fs12);
      if (typeof options.retries === "number" && options.retries > 0 || options.retries && typeof options.retries.retries === "number" && options.retries.retries > 0) {
        throw Object.assign(new Error("Cannot use retries with the sync api"), { code: "ESYNC" });
      }
      return options;
    }
    module.exports = {
      toPromise,
      toSync,
      toSyncOptions
    };
  }
});

// node_modules/proper-lockfile/index.js
var require_proper_lockfile = __commonJS({
  "node_modules/proper-lockfile/index.js"(exports, module) {
    "use strict";
    var lockfile2 = require_lockfile();
    var { toPromise, toSync, toSyncOptions } = require_adapter();
    async function lock(file, options) {
      const release = await toPromise(lockfile2.lock)(file, options);
      return toPromise(release);
    }
    function lockSync(file, options) {
      const release = toSync(lockfile2.lock)(file, toSyncOptions(options));
      return toSync(release);
    }
    function unlock(file, options) {
      return toPromise(lockfile2.unlock)(file, options);
    }
    function unlockSync(file, options) {
      return toSync(lockfile2.unlock)(file, toSyncOptions(options));
    }
    function check(file, options) {
      return toPromise(lockfile2.check)(file, options);
    }
    function checkSync(file, options) {
      return toSync(lockfile2.check)(file, toSyncOptions(options));
    }
    module.exports = lock;
    module.exports.lock = lock;
    module.exports.unlock = unlock;
    module.exports.lockSync = lockSync;
    module.exports.unlockSync = unlockSync;
    module.exports.check = check;
    module.exports.checkSync = checkSync;
  }
});

// src/server/index.ts
import os2 from "node:os";
import path13 from "node:path";
import { execFile as execFile5 } from "node:child_process";
import { promises as fs11 } from "node:fs";
import { promisify as promisify4 } from "node:util";
import { fileURLToPath as fileURLToPath2 } from "node:url";

// src/server/store.ts
import {
  appendFileSync,
  mkdirSync,
  readdirSync,
  readFileSync as readFileSync2,
  renameSync,
  statSync as statSync2,
  unlinkSync,
  writeFileSync
} from "node:fs";
import { randomUUID } from "node:crypto";
import path2 from "node:path";

// src/server/lifecycle.ts
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
var execFileAsync = promisify(execFile);
function resolvePluginDir() {
  const candidates = ["../../plugin/", "../../"];
  for (const rel of candidates) {
    const dir = fileURLToPath(new URL(rel, import.meta.url));
    if (existsSync(path.join(dir, "bin", "console-launch.sh"))) return dir;
  }
  return fileURLToPath(new URL("../../", import.meta.url));
}
var PLUGIN_DIR = resolvePluginDir();
var LAUNCH_SCRIPT = path.join(PLUGIN_DIR, "bin", "console-launch.sh");
var RESTART_SCRIPT = path.join(PLUGIN_DIR, "bin", "console-restart.sh");
var HINT_SCRIPT = path.join(PLUGIN_DIR, "bin", "console-hint.sh");
function teamNameFromSessionId(sessionId) {
  if (!sessionId || sessionId.length < 8) return "";
  return `session-${sessionId.slice(0, 8)}`;
}
function isPidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err.code === "EPERM";
  }
}
function sparePidsFrom(psOutput) {
  const spares = /* @__PURE__ */ new Set();
  for (const line of psOutput.split("\n")) {
    const m = /^\s*(\d+)\s+(.*)$/.exec(line);
    if (m && m[2].includes("bg-spare")) spares.add(Number(m[1]));
  }
  return spares;
}
async function recycledSpares(pids) {
  const wanted = pids.filter((p) => Number.isInteger(p) && p > 0);
  if (wanted.length === 0) return /* @__PURE__ */ new Set();
  try {
    const { stdout } = await execFileAsync("ps", ["-p", wanted.join(","), "-o", "pid=,command="]);
    return sparePidsFrom(stdout);
  } catch {
    return /* @__PURE__ */ new Set();
  }
}

// src/server/log.ts
var DEBUG_ON = process.env.OCTO_DEBUG === "1" || process.env.OCTO_DEBUG === "true";
function describe(err) {
  if (err instanceof Error) return err.stack ?? `${err.name}: ${err.message}`;
  return String(err);
}
function logError(scope, err) {
  try {
    console.error(`[octo] ${scope}: ${describe(err)}`);
  } catch {
  }
}
function logInfo(message) {
  try {
    console.error(`[octo] ${message}`);
  } catch {
  }
}
function debug(scope, message) {
  if (!DEBUG_ON) return;
  try {
    console.error(`[octo:debug] ${scope}: ${message}`);
  } catch {
  }
}

// src/shared/catalog.json
var catalog_default = {
  version: "2.1.231",
  outputReserve: 2e4,
  compactHeadroom: 13e3,
  fallbackModel: "claude-opus-5-5",
  fallbackWindow: 2e5,
  aliases: {
    opus: "claude-opus-5-5",
    sonnet: "claude-sonnet-5-5",
    haiku: "claude-haiku-5-5"
  },
  models: {
    "claude-fable-5-1": {
      window: 1e6,
      pricing: { input: 10, output: 50, cacheWrite5m: 12.5, cacheWrite1h: 20, cacheRead: 0.25, webSearch: 0.01 }
    },
    "claude-fable-5": {
      window: 1e6,
      pricing: { input: 10, output: 50, cacheWrite5m: 12.5, cacheWrite1h: 20, cacheRead: 1, webSearch: 0.01 }
    },
    "claude-opus-5-5": {
      window: 1e6,
      pricing: { input: 4, output: 20, cacheWrite5m: 5, cacheWrite1h: 8, cacheRead: 0.2, webSearch: 0.01 }
    },
    "claude-opus-5": {
      window: 1e6,
      pricing: { input: 5, output: 25, cacheWrite5m: 6.25, cacheWrite1h: 10, cacheRead: 0.5, webSearch: 0.01 }
    },
    "claude-sonnet-5-5": {
      window: 1e6,
      pricing: { input: 2, output: 10, cacheWrite5m: 2.5, cacheWrite1h: 4, cacheRead: 0.2, webSearch: 0.01 }
    },
    "claude-sonnet-5": {
      window: 1e6,
      pricing: { input: 2, output: 10, cacheWrite5m: 2.5, cacheWrite1h: 4, cacheRead: 0.2, webSearch: 0.01 }
    },
    "claude-haiku-5-5": {
      window: 1e6,
      pricing: { input: 0.1, output: 0.5, cacheWrite5m: 0.125, cacheWrite1h: 0.2, cacheRead: 0.01, webSearch: 0.01 },
      longPrompt: {
        over: 1e5,
        pricing: { input: 0.5, output: 2.5, cacheWrite5m: 0.625, cacheWrite1h: 1, cacheRead: 0.05, webSearch: 0.01 }
      }
    },
    "claude-haiku-4-5": {
      window: 2e5,
      pricing: { input: 1, output: 5, cacheWrite5m: 1.25, cacheWrite1h: 2, cacheRead: 0.1, webSearch: 0.01 }
    }
  }
};

// src/shared/catalog.ts
var catalog = catalog_default;
function compactAtFor(window) {
  return window - catalog.outputReserve - catalog.compactHeadroom;
}
function normalise(raw) {
  const lower = raw.trim().toLowerCase();
  const noWindowSuffix = lower.replace(/\[1m\]$/, "");
  const undated = noWindowSuffix.replace(/-\d{8}$/, "");
  return catalog.aliases[undated] ?? undated;
}
function resolveModel(raw) {
  const canonical = raw ? normalise(raw) : "";
  const entry = catalog.models[canonical];
  if (entry) {
    return {
      canonical,
      window: entry.window,
      compactAt: compactAtFor(entry.window),
      pricing: entry.pricing,
      approximate: false
    };
  }
  const family = catalog.models[canonical.replace(/-\d+$/, "")];
  if (family) {
    return {
      canonical,
      window: family.window,
      compactAt: compactAtFor(family.window),
      pricing: family.pricing,
      approximate: true
    };
  }
  return {
    canonical: canonical || "unknown",
    window: catalog.fallbackWindow,
    compactAt: compactAtFor(catalog.fallbackWindow),
    pricing: catalog.models[catalog.fallbackModel].pricing,
    approximate: true
  };
}
function pricingFor(raw, promptTokens) {
  return longPromptPricing(raw, promptTokens) ?? resolveModel(raw).pricing;
}
function longPromptOf(raw) {
  return catalog.models[resolveModel(raw).canonical]?.longPrompt;
}
function longPromptPricing(raw, promptTokens) {
  const long = longPromptOf(raw);
  return long && promptTokens > long.over ? long.pricing : void 0;
}

// src/shared/usage.ts
function usageRecordsOf(records) {
  const out = [];
  for (const r of records) {
    if (r.role !== "assistant" || !r.call) continue;
    out.push({ messageId: r.call.id, model: r.model ?? "", tokens: r.call.tokens });
  }
  return out;
}
function tokensOf(records) {
  let sum = 0;
  for (const r of records) sum += r.tokens.input + r.tokens.output + r.tokens.cacheWrite;
  return sum;
}
function dedupeUsage(records) {
  const best = /* @__PURE__ */ new Map();
  for (const record of records) {
    const previous = best.get(record.messageId);
    if (!previous || record.tokens.output > previous.tokens.output) {
      best.set(record.messageId, record);
    }
  }
  return [...best.values()];
}
function costOf(tokens, tier) {
  const long = tokens.cacheWriteLong ?? 0;
  const cacheCreation = (long * tier.cacheWrite1h + (tokens.cacheWrite - long) * tier.cacheWrite5m) / 1e6;
  return tokens.input * tier.input / 1e6 + tokens.output * tier.output / 1e6 + tokens.cacheRead * tier.cacheRead / 1e6 + cacheCreation + (tokens.webSearches ?? 0) * tier.webSearch;
}
function totalCost(records) {
  let sum = 0;
  for (const record of dedupeUsage(records)) {
    sum += costOf(record.tokens, pricingFor(record.model, promptTokensOf(record.tokens)));
  }
  return sum;
}
function promptTokensOf(tokens) {
  return tokens.input + tokens.cacheRead + tokens.cacheWrite;
}
function contextOccupancy(records) {
  let lastBoundary = -1;
  for (let i = 0; i < records.length; i++) {
    if (records[i].compaction !== void 0) lastBoundary = i;
  }
  const after = lastBoundary === -1 ? records : records.slice(lastBoundary + 1);
  const assistants = after.filter((r) => r.role === "assistant" && !r.flags?.apiError && r.call);
  const own = assistants.filter((r) => !r.flags?.sidechain);
  const pool = own.length > 0 ? own : assistants;
  const last = pool[pool.length - 1];
  if (!last) {
    return lastBoundary === -1 ? 0 : records[lastBoundary].compaction?.postTokens ?? 0;
  }
  const tokens = last.call.tokens;
  return tokens.input + tokens.cacheRead + tokens.cacheWrite;
}

// src/shared/cost.ts
function splitTok(records) {
  const split = noTokens();
  for (const { model, tokens } of dedupeUsage([...records])) {
    addUsage(split, tokens);
    const prompt = tokens.input + tokens.cacheRead + tokens.cacheWrite;
    if (longPromptPricing(model, prompt)) addUsage(split.longPrompt ??= noTokens(), tokens);
  }
  return split;
}
function noTokens() {
  return { in: 0, out: 0, cacheWrite: 0, cacheWrite1h: 0, cacheRead: 0 };
}
function addUsage(into, tokens) {
  into.in += tokens.input;
  into.out += tokens.output;
  into.cacheWrite += tokens.cacheWrite;
  into.cacheWrite1h += tokens.cacheWriteLong ?? 0;
  into.cacheRead += tokens.cacheRead;
}
function addSplits(a, b) {
  const sum = {
    in: a.in + b.in,
    out: a.out + b.out,
    cacheWrite: a.cacheWrite + b.cacheWrite,
    cacheWrite1h: a.cacheWrite1h + b.cacheWrite1h,
    cacheRead: a.cacheRead + b.cacheRead
  };
  if (a.longPrompt || b.longPrompt) {
    sum.longPrompt = addSplits(a.longPrompt ?? noTokens(), b.longPrompt ?? noTokens());
  }
  return sum;
}

// src/shared/subagents.ts
var SUBAGENT_SUMMARY_CAP = 400;
function dispatchIdsOf(rec) {
  if (rec.role !== "assistant") return [];
  return rec.parts.flatMap((p) => p.kind === "toolCall" && p.dispatch && p.callId ? [p.callId] : []);
}
function resultIdsOf(rec) {
  if (rec.role !== "user") return [];
  return rec.parts.flatMap((p) => p.kind === "toolResult" && p.callId ? [p.callId] : []);
}
function emptySubagentFold() {
  return {
    records: 0,
    toolCalls: 0,
    contextTokens: 0,
    usage: /* @__PURE__ */ new Map(),
    spawns: [],
    at: /* @__PURE__ */ new Map()
  };
}
function digestOf(fold) {
  return {
    records: fold.records,
    startedAt: fold.startedAt,
    lastAt: fold.lastAt,
    tokens: tokensOf([...fold.usage.values()]),
    costUsd: totalCost([...fold.usage.values()]),
    tokenSplit: splitTok([...fold.usage.values()]),
    toolCalls: fold.toolCalls,
    contextTokens: fold.contextTokens,
    summary: fold.summary,
    spawns: fold.spawns
  };
}
function cap(s) {
  if (s.length <= SUBAGENT_SUMMARY_CAP) return s;
  return `${s.slice(0, SUBAGENT_SUMMARY_CAP - 1).replace(/[\uD800-\uDBFF]$/, "")}\u2026`;
}
function flatten(content) {
  return content.replace(/\s+/g, " ").trim();
}
function spawnEventsOf(rec) {
  const events = [];
  if (rec.ts === void 0) return events;
  const ts = rec.ts;
  for (const notice of rec.notices ?? []) {
    events.push({
      kind: "update",
      // Empty when the notice names its subagent by agent id instead; resolved in applySpawnEvents.
      toolUseId: notice.callId ?? "",
      ...notice.agentId ? { agentId: notice.agentId } : {},
      returnedAt: ts,
      ...notice.summary ? { returnedSummary: cap(notice.summary) } : {},
      ...notice.failed ? { failed: true } : {}
    });
  }
  for (const part of rec.parts) {
    if (rec.role === "assistant" && part.kind === "toolCall" && part.dispatch) {
      if (!part.callId || !rec.id) continue;
      events.push({
        kind: "dispatch",
        spawn: { toolUseId: part.callId, siblingGroup: rec.id, queuedAt: ts, ...part.dispatch }
      });
    } else if (rec.role === "user" && part.kind === "toolResult" && part.callId) {
      if (part.spawn?.notSubagent) {
        events.push({ kind: "retract", toolUseId: part.callId });
        continue;
      }
      const agentId = part.spawn?.agentId;
      events.push({
        kind: "update",
        toolUseId: part.callId,
        ...agentId ? { agentId } : {},
        // '""' is what the adapter writes for a result with no content, which has never had a summary.
        ...part.spawn?.launched ? {} : { returnedAt: ts, content: part.text === '""' ? "" : part.text, failed: part.error === true }
      });
    }
  }
  return events;
}
function applySpawnEvents(fold, events) {
  for (const event of events) {
    if (event.kind === "dispatch") {
      if (fold.at.has(event.spawn.toolUseId)) continue;
      fold.at.set(event.spawn.toolUseId, fold.spawns.length);
      fold.spawns.push(event.spawn);
      continue;
    }
    if (event.kind === "retract") {
      const gone = fold.at.get(event.toolUseId);
      if (gone === void 0) continue;
      fold.spawns.splice(gone, 1);
      fold.at.clear();
      fold.spawns.forEach((s, i) => fold.at.set(s.toolUseId, i));
      continue;
    }
    const at = fold.at.get(event.toolUseId) ?? (event.agentId !== void 0 ? fold.spawns.findIndex((sp) => sp.agentId === event.agentId) : -1);
    if (at === void 0 || at < 0) continue;
    const spawn = fold.spawns[at];
    if (event.agentId) spawn.agentId = event.agentId;
    if (event.returnedAt !== void 0) spawn.returnedAt = event.returnedAt;
    if (event.failed) spawn.failed = true;
    const summary = event.returnedSummary ?? (event.content === void 0 ? void 0 : flatten(event.content));
    if (summary) spawn.returnedSummary = cap(summary);
  }
}
function bearsContext(rec) {
  if (rec.compaction !== void 0) return true;
  return rec.role === "assistant" && !rec.flags?.apiError && rec.call != null;
}
function foldSubagentRecords(fold, records) {
  let moved = false;
  for (const rec of records) {
    fold.records++;
    if (rec.ts !== void 0) {
      if (fold.startedAt === void 0 || rec.ts < fold.startedAt) fold.startedAt = rec.ts;
      if (fold.lastAt === void 0 || rec.ts > fold.lastAt) fold.lastAt = rec.ts;
    }
    if (rec.role === "assistant") {
      for (const part of rec.parts) {
        if (part.kind === "toolCall") fold.toolCalls++;
        else if (part.kind === "text" && part.text.trim()) {
          fold.summary = cap(part.text.replace(/\s+/g, " ").trim());
        }
      }
    }
    if (bearsContext(rec)) moved = true;
    applySpawnEvents(fold, spawnEventsOf(rec));
  }
  for (const u of usageRecordsOf(records)) {
    const best = fold.usage.get(u.messageId);
    if (!best || u.tokens.output > best.tokens.output) fold.usage.set(u.messageId, u);
  }
  if (moved) fold.contextTokens = contextOccupancy(records);
}
function stateOf(spawn, digest) {
  if (spawn.failed) return "failed";
  if (spawn.returnedAt !== void 0) return "returned";
  return digest && digest.records > 0 ? "running" : "queued";
}
function nodesOf(spawns, agent, parent, depth, facts, seen) {
  const out = [];
  for (let i = 0; i < spawns.length; i++) {
    const spawn = spawns[i];
    if (seen.has(spawn.toolUseId)) continue;
    seen.add(spawn.toolUseId);
    const found = facts.get(spawn.toolUseId);
    const digest = found?.digest;
    const started = digest && digest.records > 0 ? digest.startedAt : void 0;
    const node = {
      toolUseId: spawn.toolUseId,
      name: found?.meta?.name ?? spawn.name ?? spawn.description ?? found?.agentId ?? spawn.agentId ?? spawn.toolUseId,
      agent,
      parent,
      depth,
      spawnIndex: i,
      siblingGroup: spawn.siblingGroup,
      state: stateOf(spawn, digest),
      queuedAt: spawn.queuedAt,
      children: nodesOf(digest?.spawns ?? [], agent, spawn.toolUseId, depth + 1, facts, seen)
    };
    const agentId = found?.agentId ?? spawn.agentId;
    const agentType = found?.meta?.agentType ?? spawn.agentType;
    const model = found?.meta?.model ?? spawn.model;
    const description = spawn.description ?? found?.meta?.description;
    if (agentId) node.agentId = agentId;
    if (agentType) node.agentType = agentType;
    if (model) node.model = model;
    if (description) node.description = description;
    if (started !== void 0) node.startedAt = started;
    if (spawn.returnedAt !== void 0) {
      node.returnedAt = spawn.returnedAt;
      node.durationMs = spawn.returnedAt - (started ?? spawn.queuedAt);
    }
    if (spawn.returnedSummary) node.returnedSummary = spawn.returnedSummary;
    if (digest && digest.records > 0) {
      node.tokens = digest.tokens;
      if (digest.costUsd !== void 0) node.costUsd = digest.costUsd;
      if (digest.tokenSplit) node.tokenSplit = digest.tokenSplit;
      node.toolCalls = digest.toolCalls;
      node.contextTokens = digest.contextTokens;
      if (!node.returnedSummary && digest.summary) node.returnedSummary = digest.summary;
    }
    out.push(node);
  }
  return out;
}
function buildSubagentTree(roots, facts) {
  const tree = {};
  for (const root of roots) {
    const nodes = nodesOf(root.spawns, root.agent, root.agent, 1, facts, /* @__PURE__ */ new Set());
    if (nodes.length > 0) tree[root.agent] = nodes;
  }
  return tree;
}

// src/server/plan.ts
import { readFileSync, statSync } from "node:fs";

// src/shared/roster.ts
var ROLE_MAX = 80;
function typeFromSidecar(meta) {
  if (!meta) return "";
  return meta.agentType && meta.agentType !== meta.name ? meta.agentType : "";
}
function roleOf(meta, prompt) {
  const described = meta?.description?.trim();
  if (described) return described;
  const flat = (prompt ?? "").replace(/\s+/g, " ").trim();
  return flat.length > ROLE_MAX ? `${flat.slice(0, ROLE_MAX)}\u2026` : flat;
}
function buildRoster(config, sidecars) {
  const byName = new Map(sidecars.map((s) => [s.meta.name, s]));
  const roster = [];
  const claimed = /* @__PURE__ */ new Set();
  for (const member of config?.members ?? []) {
    const sidecar = byName.get(member.name);
    roster.push({
      name: member.name,
      agentId: member.agentId,
      isLead: member.agentId === config?.leadAgentId,
      agentType: member.agentType ?? typeFromSidecar(sidecar?.meta),
      rawModel: member.model ?? sidecar?.meta.model,
      role: roleOf(sidecar?.meta, member.prompt),
      color: member.color ?? sidecar?.meta.color,
      joinedAt: member.joinedAt,
      transcriptPath: sidecar?.transcriptPath
    });
    claimed.add(member.name);
  }
  for (const sidecar of sidecars) {
    if (claimed.has(sidecar.meta.name)) continue;
    roster.push({
      name: sidecar.meta.name,
      agentId: `${sidecar.meta.name}@${sidecar.meta.teamName}`,
      isLead: false,
      agentType: typeFromSidecar(sidecar.meta),
      rawModel: sidecar.meta.model,
      role: roleOf(sidecar.meta, void 0),
      color: sidecar.meta.color,
      joinedAt: 0,
      transcriptPath: sidecar.transcriptPath
    });
  }
  return roster;
}

// src/shared/domain.ts
var DIFF_LINES_CAP = 300;
var DIFF_LINE_TEXT_CAP = 200;
var CONSOLE_SENDER = "console";
var WORKFLOW_BURN_SAMPLES = 60;

// src/shared/mailbox.ts
var PROTOCOL_TYPES = /* @__PURE__ */ new Set([
  "task_assignment",
  "task_completed",
  "idle_notification",
  "plan_approval_request",
  "plan_approval_response",
  "permission_request",
  "permission_response",
  "shutdown_request",
  "shutdown_approved",
  "shutdown_rejected",
  "mode_set_request",
  "teammate_terminated"
]);
var FRAME_RE = /<teammate-message\s+([^>]*?)>\r?\n?([\s\S]*?)\r?\n?<\/teammate-message>/g;
var ATTR_RE = /(\w+)="([^"]*)"/g;
function fnv1a32(seed) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}
function synthMsgId(from, text, ts) {
  return `bk-${fnv1a32(`${from}\0${text}\0${ts}`)}`;
}
function detectProtocol(text) {
  const trimmed = text.trim();
  if (!trimmed.startsWith("{")) return void 0;
  let parsed;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return void 0;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return void 0;
  const data = parsed;
  const type = data.type;
  if (typeof type !== "string" || !PROTOCOL_TYPES.has(type)) return void 0;
  return { type, data };
}
function parseInboxEntry(e, to) {
  const parsedTs = Date.parse(e.timestamp);
  const ts = Number.isNaN(parsedTs) ? 0 : parsedTs;
  return {
    msgId: e.msg_id ?? synthMsgId(e.from, e.text, ts),
    from: e.from,
    to,
    text: e.text,
    summary: e.summary,
    ts,
    tsIsDelivery: false,
    read: e.read === true,
    color: e.color,
    protocol: detectProtocol(e.text)
  };
}
function parseTeammateFrames(text, deliveredAt, to) {
  const out = [];
  FRAME_RE.lastIndex = 0;
  let frame2;
  while ((frame2 = FRAME_RE.exec(text)) !== null) {
    const attrs = {};
    ATTR_RE.lastIndex = 0;
    let attr;
    while ((attr = ATTR_RE.exec(frame2[1])) !== null) attrs[attr[1]] = attr[2];
    const from = attrs.teammate_id;
    if (!from) continue;
    const body = frame2[2];
    out.push({
      msgId: synthMsgId(from, body, deliveredAt),
      from,
      to,
      text: body,
      summary: attrs.summary,
      ts: deliveredAt,
      tsIsDelivery: true,
      // A frame in the recipient's own transcript is the message inside its
      // context window: it was drained at that turn boundary by definition.
      read: true,
      color: attrs.color,
      protocol: detectProtocol(body)
    });
  }
  return out;
}
function splitTeammateDelivery(text) {
  const parts = [];
  FRAME_RE.lastIndex = 0;
  let at = 0;
  let frame2;
  while ((frame2 = FRAME_RE.exec(text)) !== null) {
    const attrs = {};
    ATTR_RE.lastIndex = 0;
    let attr;
    while ((attr = ATTR_RE.exec(frame2[1])) !== null) attrs[attr[1]] = attr[2];
    if (frame2.index > at) parts.push({ text: text.slice(at, frame2.index) });
    parts.push(attrs.teammate_id ? { from: attrs.teammate_id, text: frame2[2] } : { text: frame2[2] });
    at = frame2.index + frame2[0].length;
  }
  if (at < text.length) parts.push({ text: text.slice(at) });
  return parts.length > 0 ? parts : [{ text }];
}
function contentKey(m) {
  return `${m.from}\0${m.to}\0${m.text}`;
}
function mergeMail(existing, incoming) {
  const all = [...existing, ...incoming];
  const ordered = [...all.filter((m) => !m.tsIsDelivery), ...all.filter((m) => m.tsIsDelivery)];
  const canonicalId = /* @__PURE__ */ new Map();
  const kept = /* @__PURE__ */ new Map();
  for (const message of ordered) {
    const key2 = contentKey(message);
    const id = canonicalId.get(key2) ?? message.msgId;
    canonicalId.set(key2, id);
    const previous = kept.get(id);
    if (!previous) {
      kept.set(id, { ...message, msgId: id });
      continue;
    }
    const read = previous.read || message.read;
    if (previous.tsIsDelivery && !message.tsIsDelivery) kept.set(id, { ...message, msgId: id, read });
    else if (read !== previous.read) kept.set(id, { ...previous, read });
  }
  return [...kept.values()].sort((a, b) => a.ts - b.ts);
}

// src/shared/transcript.ts
var TRANSCRIPT_TEXT_CAP = 1e3;
var INDENT = /^[^\S\n]*/;
function tidy(s) {
  return s.split("\n").map((line) => {
    const indent = INDENT.exec(line)[0];
    const body = line.slice(indent.length).replace(/[^\S\n]+/g, " ").trimEnd();
    return body ? indent + body : "";
  }).join("\n").replace(/\n{3,}/g, "\n\n").trim();
}
function capText(s) {
  if (s.length <= TRANSCRIPT_TEXT_CAP) return s;
  return `${s.slice(0, TRANSCRIPT_TEXT_CAP - 1).replace(/[\uD800-\uDBFF]$/, "")}\u2026`;
}
function lineDiff(oldText, newText) {
  const oldLines = oldText.split("\n");
  const newLines = newText.split("\n");
  const n = oldLines.length;
  const m = newLines.length;
  const dp = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i2 = n - 1; i2 >= 0; i2--) {
    for (let j2 = m - 1; j2 >= 0; j2--) {
      dp[i2][j2] = oldLines[i2] === newLines[j2] ? dp[i2 + 1][j2 + 1] + 1 : Math.max(dp[i2 + 1][j2], dp[i2][j2 + 1]);
    }
  }
  const ops = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (oldLines[i] === newLines[j]) {
      ops.push({ sign: " ", text: oldLines[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      ops.push({ sign: "-", text: oldLines[i] });
      i++;
    } else {
      ops.push({ sign: "+", text: newLines[j] });
      j++;
    }
  }
  while (i < n) ops.push({ sign: "-", text: oldLines[i++] });
  while (j < m) ops.push({ sign: "+", text: newLines[j++] });
  return ops;
}
var LCS_CELL_BUDGET = 5e5;
function diffOfEdit(edit, agent, ts) {
  let ops;
  if ("before" in edit) {
    const oldText = edit.before;
    const newText = edit.after;
    ops = (oldText.split("\n").length + 1) * (newText.split("\n").length + 1) <= LCS_CELL_BUDGET ? lineDiff(oldText, newText) : [
      ...oldText.split("\n").map((text) => ({ sign: "-", text })),
      ...newText.split("\n").map((text) => ({ sign: "+", text }))
    ];
  } else if ("content" in edit) {
    ops = edit.content.split("\n").map((text) => ({ sign: "+", text }));
  } else {
    return void 0;
  }
  const added = ops.filter((o) => o.sign === "+").length;
  const removed = ops.filter((o) => o.sign === "-").length;
  const lineCapped = ops.length > DIFF_LINES_CAP;
  const kept = lineCapped ? ops.slice(0, DIFF_LINES_CAP) : ops;
  let textCapped = false;
  let oldLine = 1;
  let newLine = 1;
  const lines = kept.map(({ sign, text }) => {
    const oldLineNo = sign === "+" ? null : oldLine;
    const newLineNo = sign === "-" ? null : newLine;
    if (sign !== "+") oldLine++;
    if (sign !== "-") newLine++;
    let shown = text;
    if (shown.length > DIFF_LINE_TEXT_CAP) {
      textCapped = true;
      shown = `${shown.slice(0, DIFF_LINE_TEXT_CAP - 1)}\u2026`;
    }
    return { sign, oldLineNo, newLineNo, text: shown };
  });
  const oldCount = lines.filter((l) => l.sign !== "+").length;
  const newCount = lines.filter((l) => l.sign !== "-").length;
  const hunk = { header: `@@ -1,${oldCount} +1,${newCount} @@`, lines };
  const diff = { path: edit.path, added, removed, agent, ts, hunks: [hunk] };
  if (lineCapped || textCapped) diff.truncated = true;
  return diff;
}
function deliveryDrafts(content) {
  const drafts = [];
  for (const part of splitTeammateDelivery(content)) {
    const text = tidy(part.text);
    if (!text) continue;
    const marker = markerForUserText(part.text);
    if (part.from === void 0) {
      drafts.push({ marker, text });
      continue;
    }
    drafts.push({ marker: marker === "\u276F" ? "\u2709" : marker, text, sender: part.from });
  }
  return drafts;
}
function isPromptTurn(rec) {
  if (rec.role !== "user") return false;
  return rec.parts.some((part) => {
    if (part.kind !== "text") return false;
    if (!part.delivered) return tidy(part.text) !== "";
    return splitTeammateDelivery(part.text).some(
      (piece) => piece.from === void 0 && tidy(piece.text) !== "" && markerForUserText(piece.text) === "\u276F"
    );
  });
}
function markerForUserText(body) {
  const trimmed = body.trim();
  if (trimmed.startsWith("{")) {
    try {
      const frame2 = JSON.parse(trimmed);
      if (frame2.type === "idle_notification") return "\u25CB";
      if (typeof frame2.type === "string" && frame2.type.endsWith("_request")) return "\u25B2";
    } catch {
    }
  }
  return "\u276F";
}
function markerForResult(text, isError) {
  if (isError) return "\u2717";
  if (/\b\d+ insertions?\(\+\)|\b\d+ deletions?\(-\)/.test(text)) return "+";
  if (/^(error|warning|failed|found \d+)/i.test(text)) return "!";
  if (/^(updated|created|wrote|applied|added|completed|done|success)/i.test(text)) return "\u2713";
  return "\u23BF";
}
var DECLINE_MESSAGE = "User declined to answer";
function draftsOf(rec, agent = "") {
  if (!rec.id || rec.ts === void 0) return null;
  const ts = rec.ts;
  const drafts = [];
  if (rec.role === "user") {
    for (const part of rec.parts) {
      if (part.kind === "toolResult") {
        const text = tidy(part.text);
        if (part.answers) drafts.push({ marker: "\u23BF", text: "User answered Claude's questions:", answers: part.answers });
        else if (text === DECLINE_MESSAGE) drafts.push({ marker: "\u23BF", text: "User declined to answer \xB7 wants to chat" });
        else if (text) drafts.push({ marker: markerForResult(text, part.error === true), text });
      } else if (part.kind === "text") {
        if (part.delivered) {
          for (const draft of deliveryDrafts(part.text)) drafts.push(draft);
        } else {
          const text = tidy(part.text);
          if (text) drafts.push({ marker: "\u276F", text });
        }
      }
    }
  } else if (rec.role === "assistant") {
    for (const part of rec.parts) {
      if (part.kind === "text") {
        const text = tidy(part.text);
        if (text) drafts.push({ marker: "\u23FA", text });
      } else if (part.kind === "toolCall") {
        const edit = part.edits?.[0];
        const diff = edit ? diffOfEdit(edit, agent, ts) : void 0;
        const draft = { marker: "\u23FA", text: part.label };
        if (diff) draft.diff = diff;
        drafts.push(draft);
      }
    }
  }
  return { ts, drafts };
}
function toTranscriptLines(rec, agent = "") {
  const built = draftsOf(rec, agent);
  if (!built) return [];
  return built.drafts.map((draft, i) => ({
    id: `${rec.id}#${i}`,
    marker: draft.marker,
    text: capText(draft.text),
    ts: built.ts,
    ...draft.diff ? { diff: draft.diff } : {},
    ...draft.sender ? { sender: draft.sender } : {},
    ...draft.answers ? { answers: draft.answers } : {}
  }));
}
function toolErrorsOf(rec) {
  if (rec.role !== "user") return [];
  const out = [];
  for (const part of rec.parts) {
    if (part.kind !== "toolResult" || !part.error) continue;
    const text = tidy(part.text);
    if (text && text !== DECLINE_MESSAGE) out.push(capText(text.replace(/\s+/g, " ").trim()));
  }
  return out;
}
function fullLineText(rec, index) {
  return draftsOf(rec)?.drafts[index]?.text;
}
function currentToolOf(rec) {
  if (rec.role !== "assistant") return void 0;
  let found;
  for (const part of rec.parts) if (part.kind === "toolCall") found = part.label;
  return found;
}

// src/shared/status.ts
var AGENT_STALE_MS = 30 * 60 * 1e3;
var LOG_CLOCK_SKEW_MS = 5 * 60 * 1e3;
function isWallClockLog(mtimeMs, lastRecordTs) {
  if (mtimeMs === void 0 || lastRecordTs <= 0) return false;
  return Math.abs(mtimeMs - lastRecordTs) <= LOG_CLOCK_SKEW_MS;
}
function deriveTaskState(raw, task, agents) {
  if (raw === "completed") return "completed";
  const owner = task.owner ? agents.find((a) => a.name === task.owner) : void 0;
  if (owner?.status === "plan_pending") return "plan_pending";
  if (owner?.status === "failed") return "failed";
  if (owner?.status === "blocked") return "blocked";
  if (raw === "pending" && task.blockedBy.length > 0) return "blocked";
  return raw;
}

// src/server/project.ts
var PROJECTED_TRANSCRIPT_LINES = 60;
var MARK_TEXT_CAP = 120;
function recordsOf(payload) {
  const recs = payload && typeof payload === "object" ? payload.records : void 0;
  if (!Array.isArray(recs)) return [];
  return recs.filter(
    (r) => r !== null && typeof r === "object" && Array.isArray(r.parts)
  );
}
function lastAssistantModel(records) {
  for (let i = records.length - 1; i >= 0; i--) {
    const m = records[i].model;
    if (records[i].role === "assistant" && m) return m;
  }
  return void 0;
}
var lineMemo = /* @__PURE__ */ new WeakMap();
function timelineOf(changes) {
  changes.sort((a, b) => a.ts - b.ts);
  const out = [];
  for (const c of changes) if (c.phase !== out[out.length - 1]?.phase) out.push(c);
  return out;
}
function waitingLine(card, ts) {
  const n = card.questions?.length ?? 0;
  return { id: `${card.id}#waiting`, marker: "\u23BF", text: `waiting on you \xB7 ${n} question${n === 1 ? "" : "s"}`, ts };
}
function linesOf(rec, agent) {
  const byAgent = lineMemo.get(rec) ?? /* @__PURE__ */ new Map();
  let lines = byAgent.get(agent);
  if (!lines) {
    lines = toTranscriptLines(rec, agent);
    byAgent.set(agent, lines);
    lineMemo.set(rec, byAgent);
  }
  return lines;
}
var NO_TOOL = /* @__PURE__ */ Symbol("no tool");
var toolMemo = /* @__PURE__ */ new WeakMap();
function toolOf(rec) {
  const hit = toolMemo.get(rec);
  if (hit !== void 0) return hit === NO_TOOL ? void 0 : hit;
  const tool = currentToolOf(rec);
  toolMemo.set(rec, tool ?? NO_TOOL);
  return tool;
}
var spawnMemo = /* @__PURE__ */ new WeakMap();
function spawnEventsFor(rec) {
  let events = spawnMemo.get(rec);
  if (events === void 0) {
    events = spawnEventsOf(rec);
    spawnMemo.set(rec, events);
  }
  return events;
}
function transcriptHistory(events, agent) {
  const records = [];
  const seen = /* @__PURE__ */ new Set();
  for (const ev of events) {
    if (ev.kind !== "transcript") continue;
    const p = ev.payload;
    if (p.agent !== agent) continue;
    if (p.fromStart) {
      records.length = 0;
      seen.clear();
    }
    for (const rec of recordsOf(p)) {
      const key2 = rec.id;
      if (key2 && seen.has(key2)) continue;
      if (key2) seen.add(key2);
      records.push(rec);
    }
  }
  const lines = [];
  for (const rec of records) lines.push(...linesOf(rec, agent));
  return lines;
}
function transcriptLineText(events, agent, id) {
  const hash = id.lastIndexOf("#");
  if (hash <= 0) return void 0;
  const recordId = id.slice(0, hash);
  const suffix = id.slice(hash + 1);
  if (!/^\d+$/.test(suffix)) return void 0;
  const index = Number(suffix);
  for (let i = events.length - 1; i >= 0; i--) {
    const ev = events[i];
    if (ev.kind !== "transcript") continue;
    const p = ev.payload;
    if (p.agent !== agent) continue;
    for (const rec of recordsOf(p)) {
      if (rec.id !== recordId) continue;
      return fullLineText(rec, index);
    }
  }
  return void 0;
}
function project(events, readOnly, now = Date.now()) {
  let config = null;
  let sidecars = [];
  let branch;
  let sessionName;
  let rateLimits;
  const billedCostUsd = /* @__PURE__ */ new Map();
  const records = /* @__PURE__ */ new Map();
  const seenRecords = /* @__PURE__ */ new Map();
  const tasksRaw = /* @__PURE__ */ new Map();
  const unread = /* @__PURE__ */ new Map();
  const substatus = /* @__PURE__ */ new Map();
  const currentTool = /* @__PURE__ */ new Map();
  const errors = /* @__PURE__ */ new Map();
  const lastActivity = /* @__PURE__ */ new Map();
  const logClock = /* @__PURE__ */ new Map();
  const needsYou = /* @__PURE__ */ new Map();
  const cardAt = /* @__PURE__ */ new Map();
  const usageTotals = /* @__PURE__ */ new Map();
  const spawnFolds = /* @__PURE__ */ new Map();
  const subagentFacts = /* @__PURE__ */ new Map();
  let mail = [];
  const phases = /* @__PURE__ */ new Map();
  const phase = (agent, ts, p) => {
    const list = phases.get(agent) ?? [];
    list.push({ ts, phase: p });
    phases.set(agent, list);
  };
  const bump = (agent, ts) => {
    if (ts > (lastActivity.get(agent) ?? -1)) lastActivity.set(agent, ts);
    phase(agent, ts, "working");
  };
  const marks = /* @__PURE__ */ new Map();
  const mark = (agent, ts, kind, text) => {
    const list = marks.get(agent) ?? [];
    list.push({ ts, kind, text: text.slice(0, MARK_TEXT_CAP) });
    marks.set(agent, list);
  };
  const lastIdle = /* @__PURE__ */ new Map();
  const idleAt = (agent, ts) => {
    if (ts > (lastIdle.get(agent) ?? -1)) lastIdle.set(agent, ts);
    phase(agent, ts, "idle");
  };
  for (const ev of events) {
    switch (ev.kind) {
      case "roster": {
        const p = ev.payload;
        if (p.config) config = p.config;
        if (p.sidecars && p.sidecars.length > 0) sidecars = p.sidecars;
        break;
      }
      case "transcript": {
        const p = ev.payload;
        if (p.totals) usageTotals.set(p.agent, p.totals);
        if (p.mtimeMs !== void 0) logClock.set(p.agent, p.mtimeMs);
        if (p.fromStart) {
          records.set(p.agent, []);
          seenRecords.set(p.agent, /* @__PURE__ */ new Set());
          spawnFolds.set(p.agent, emptySubagentFold());
        }
        const list = records.get(p.agent) ?? [];
        const seen = seenRecords.get(p.agent) ?? /* @__PURE__ */ new Set();
        const spawns = spawnFolds.get(p.agent) ?? emptySubagentFold();
        for (const rec of recordsOf(p)) {
          const key2 = rec.id;
          if (key2 && seen.has(key2)) continue;
          if (key2) seen.add(key2);
          list.push(rec);
          const tool = toolOf(rec);
          if (tool) currentTool.set(p.agent, tool);
          else if (rec.flags?.toolDone) currentTool.set(p.agent, void 0);
          if (rec.role === "assistant") {
            if (rec.flags?.apiError) {
              errors.set(p.agent, linesOf(rec, p.agent)[0]?.text ?? "api error");
            } else {
              errors.delete(p.agent);
            }
          }
          applySpawnEvents(spawns, spawnEventsFor(rec));
          if (rec.ts !== void 0 && !rec.flags?.afterStop) bump(p.agent, rec.ts);
          if (rec.ts !== void 0) for (const text of toolErrorsOf(rec)) mark(p.agent, rec.ts, "tool_error", text);
        }
        records.set(p.agent, list);
        seenRecords.set(p.agent, seen);
        spawnFolds.set(p.agent, spawns);
        break;
      }
      case "subagent": {
        const p = ev.payload;
        const held = subagentFacts.get(p.toolUseId)?.digest;
        if (p.digest.records === 0 && held && held.records > 0) break;
        subagentFacts.set(p.toolUseId, {
          agentId: p.agentId,
          meta: p.meta,
          digest: p.digest
        });
        break;
      }
      case "task": {
        const p = ev.payload;
        const prev = tasksRaw.get(p.id);
        if (prev) {
          const label = `${p.id} \xB7 ${p.subject}`;
          if (p.status === "in_progress" && prev.status !== "in_progress" && p.owner) mark(p.owner, ev.ts, "claimed", label);
          const closer = p.owner ?? prev.owner;
          if (p.status === "completed" && prev.status !== "completed" && closer) mark(closer, ev.ts, "closed", label);
        }
        tasksRaw.set(p.id, p);
        break;
      }
      case "task-removed": {
        tasksRaw.delete(ev.payload.id);
        break;
      }
      case "mail": {
        const p = ev.payload;
        if (p.source === "inbox") {
          mail = mergeMail(mail, p.entries.map((e) => parseInboxEntry(e, p.to)));
          unread.set(p.to, p.entries.filter((e) => e.read === false).length);
        } else {
          mail = mergeMail(mail, parseTeammateFrames(p.text, p.deliveredAt, p.to));
        }
        break;
      }
      case "hook": {
        const p = ev.payload;
        if (p.event === "PreToolUse" && p.toolName) currentTool.set(p.agent, p.toolName);
        if (p.event === "PostToolUse") currentTool.set(p.agent, void 0);
        if (p.error) errors.set(p.agent, p.error);
        if (p.event === "Stop") idleAt(p.agent, ev.ts);
        else if (p.event !== "Notification" && p.event !== "SessionEnd") bump(p.agent, ev.ts);
        break;
      }
      case "statusline": {
        const p = ev.payload;
        if (p.totalCostUsd !== void 0 && ev.agent) billedCostUsd.set(ev.agent, p.totalCostUsd);
        if (p.branch) branch = p.branch;
        if (p.sessionName) sessionName = p.sessionName;
        if (p.fiveHourPct !== void 0 || p.sevenDayPct !== void 0) {
          rateLimits = {
            fiveHourPct: p.fiveHourPct ?? 0,
            sevenDayPct: p.sevenDayPct ?? 0,
            resetsAt: p.resetsAt
          };
        }
        break;
      }
      case "substatus": {
        const p = ev.payload;
        substatus.set(p.agent, { ...substatus.get(p.agent), ...p });
        break;
      }
      case "needsyou": {
        const item = ev.payload;
        needsYou.set(item.id, item);
        cardAt.set(item.id, ev.ts);
        phase(item.agent, ev.ts, "waiting");
        break;
      }
      case "needsyou-resolved": {
        needsYou.delete(ev.payload.id);
        break;
      }
    }
  }
  for (const m of mail) if (m.protocol?.type === "idle_notification") idleAt(m.from, m.ts);
  let latestActivity = -1;
  for (const ts of lastActivity.values()) if (ts > latestActivity) latestActivity = ts;
  const cards = [...needsYou.values()].filter(
    (c) => c.expiresAt === void 0 || c.expiresAt > Date.now()
  );
  let totalTokens = 0;
  const liveMembers = config ? new Set(config.members.map((m) => m.name)) : null;
  const firstRecordAt = (recs) => {
    for (const rec of recs ?? []) {
      if (rec.ts !== void 0) return rec.ts;
    }
    return void 0;
  };
  const roster = buildRoster(config, sidecars);
  const soloLead = roster.length === 0 ? [...records.keys()][0] : void 0;
  if (soloLead !== void 0) {
    roster.push({
      name: soloLead,
      agentId: soloLead,
      isLead: true,
      agentType: "",
      role: "",
      // Its own first record, not 0: there is no config.json to carry a
      // createdAt here, and an epoch joinedAt rendered as `496798h 13m` in
      // both the column header and the bar.
      joinedAt: firstRecordAt(records.get(soloLead)) ?? 0
    });
  }
  const agents = roster.map((id) => {
    const recs = records.get(id.name) ?? [];
    const sub = substatus.get(id.name);
    const resolved = resolveModel(lastAssistantModel(recs) ?? sub?.model ?? id.rawModel);
    const carried = usageTotals.get(id.name);
    const usage = carried ? [] : dedupeUsage(usageRecordsOf(recs));
    totalTokens += carried ? carried.tokens : tokensOf(usage);
    const tail = [];
    let have = 0;
    for (let i = recs.length - 1; i >= 0 && have < PROJECTED_TRANSCRIPT_LINES; i--) {
      const some = linesOf(recs[i], id.name);
      if (some.length === 0) continue;
      tail.push(some);
      have += some.length;
    }
    const lines = [];
    for (let i = tail.length - 1; i >= 0; i--) for (const line of tail[i]) lines.push(line);
    const asking = cards.find((c) => c.agent === id.name && (c.questions?.length ?? 0) > 0);
    let status = "working";
    if (id.name !== soloLead && (!liveMembers || !liveMembers.has(id.name))) status = "departed";
    else if (errors.has(id.name)) status = "failed";
    else if (cards.some((c) => c.agent === id.name && c.kind === "plan")) status = "plan_pending";
    else if (asking) status = "asking";
    else {
      const act = lastActivity.get(id.name) ?? -1;
      const idle = lastIdle.get(id.name) ?? -1;
      if (act < 0 || idle >= act) status = "idle";
      else if (latestActivity - act > AGENT_STALE_MS) status = "departed";
      else if (isWallClockLog(logClock.get(id.name), act) && now - act > AGENT_STALE_MS) {
        status = "idle";
      }
    }
    return {
      name: id.name,
      agentId: id.agentId,
      isLead: id.isLead,
      agentType: id.agentType,
      model: resolved.canonical,
      role: id.role,
      color: id.color,
      status,
      currentTool: currentTool.get(id.name),
      turns: recs.reduce((n, rec) => n + (isPromptTurn(rec) ? 1 : 0), 0),
      turnStartedAt: recs.reduce((at, rec) => {
        if (!isPromptTurn(rec)) return at;
        return rec.ts ?? at;
      }, void 0),
      contextTokens: sub?.tokenCount ?? contextOccupancy(recs),
      contextLimit: resolved.window,
      compactAt: resolved.compactAt,
      costUsd: carried ? carried.costUsd : totalCost(usage),
      tokenSplit: carried ? carried.split : splitTok(usage),
      startedAt: id.joinedAt,
      timeline: timelineOf(phases.get(id.name) ?? []),
      marks: (marks.get(id.name) ?? []).sort((a, b) => a.ts - b.ts),
      transcript: asking ? [...lines.slice(-PROJECTED_TRANSCRIPT_LINES), waitingLine(asking, cardAt.get(asking.id) ?? 0)] : lines.slice(-PROJECTED_TRANSCRIPT_LINES),
      unread: unread.get(id.name) ?? 0,
      error: errors.get(id.name)
    };
  });
  const tasks = [...tasksRaw.values()].map((t) => {
    const blockedBy = t.blockedBy ?? [];
    const openBlockedBy = blockedBy.filter((id) => tasksRaw.get(id)?.status !== "completed");
    return {
      id: t.id,
      subject: t.subject,
      description: t.description,
      activeForm: t.activeForm,
      owner: t.owner,
      state: deriveTaskState(t.status, { owner: t.owner, blockedBy: openBlockedBy }, agents),
      blocks: t.blocks ?? [],
      blockedBy,
      openBlockedBy,
      metadata: t.metadata
    };
  });
  for (const agent of agents) {
    if (agent.status !== "working") continue;
    const owned = tasks.filter((t) => t.owner === agent.name);
    if (owned.some((t) => t.state === "in_progress")) continue;
    if (owned.some((t) => t.state === "blocked")) agent.status = "blocked";
  }
  const subagents = buildSubagentTree(
    agents.map((a) => ({ agent: a.name, spawns: spawnFolds.get(a.name)?.spawns ?? [] })),
    subagentFacts
  );
  let taskCallTokens = 0;
  let taskCallCostUsd = 0;
  for (const { digest } of subagentFacts.values()) {
    if (!digest || digest.costUsd === void 0) continue;
    taskCallTokens += digest.tokens;
    taskCallCostUsd += digest.costUsd;
  }
  const leadMember = config?.members.find((m) => m.agentId === config.leadAgentId) ?? config?.members[0];
  const transcriptCostUsd = agents.reduce((sum, a) => sum + a.costUsd, 0) + taskCallCostUsd;
  const billed = billedCostUsd.get(agents.find((a) => a.isLead)?.name ?? "");
  const totalCostUsd = billed === void 0 ? transcriptCostUsd : Math.max(billed, transcriptCostUsd);
  return {
    teamName: config?.name ?? "",
    sessionName,
    leadSessionId: config?.leadSessionId ?? "",
    branch,
    folder: leadMember?.cwd,
    // A config-less session has no createdAt, so the lead's own start stands in
    // — the alternative is an elapsed measured from the epoch.
    startedAt: config?.createdAt ?? agents.find((a) => a.isLead)?.startedAt ?? 0,
    totalTokens: totalTokens + taskCallTokens,
    totalCostUsd,
    ...billed !== void 0 ? { unrecordedCostUsd: totalCostUsd - transcriptCostUsd } : {},
    rateLimits,
    agents,
    tasks,
    mail,
    needsYou: cards,
    readOnly,
    ...Object.keys(subagents).length > 0 ? { subagents } : {}
  };
}

// plugin/hooks/team.ts
var TASK_HEADING = /^### Task (\d+): (.+)$/;
var STEP = /^- \[[ x]\] \*\*Step/;
var FENCE = /^\s*(`{3,}|~{3,})/;
function fencedLines(lines) {
  let open = null;
  return lines.map((line) => {
    const fence = FENCE.exec(line)?.[1];
    if (open === null) {
      if (!fence) return false;
      open = fence;
      return true;
    }
    if (fence && fence[0] === open[0] && fence.length >= open.length && line.trim() === fence) open = null;
    return true;
  });
}
function parsePlan(text) {
  const lines = text.split("\n");
  const fenced = fencedLines(lines);
  const tasks = [];
  lines.forEach((line, i) => {
    if (fenced[i]) return;
    const heading = TASK_HEADING.exec(line);
    if (heading) tasks.push({ n: Number(heading[1]), title: heading[2].trim(), written: false });
    else if (tasks.length > 0 && STEP.test(line)) tasks[tasks.length - 1].written = true;
  });
  return tasks;
}
function sectionOf(text, n) {
  const lines = text.split("\n");
  const fenced = fencedLines(lines);
  const headingAt = (i) => fenced[i] ? null : TASK_HEADING.exec(lines[i]);
  const start = lines.findIndex((_, i) => headingAt(i)?.[1] === String(n));
  if (start === -1) return void 0;
  const next = lines.findIndex((_, i) => i > start && headingAt(i) !== null);
  return lines.slice(start, next === -1 ? lines.length : next).join("\n").trimEnd();
}

// src/server/plan.ts
var PLAN_PATH = /\/docs\/team8\/plans\/[^/]+\.md$/;
function planWriteOf(rec) {
  let found;
  for (const part of rec.parts) {
    if (part.kind !== "toolCall") continue;
    for (const edit of part.edits ?? []) if (PLAN_PATH.test(edit.path)) found = edit.path;
  }
  return found;
}
function planPathOf(events, lead) {
  let found;
  for (const ev of events) {
    if (ev.kind !== "transcript") continue;
    const payload = ev.payload;
    if (payload.agent !== lead) continue;
    for (const rec of recordsOf(payload)) found = planWriteOf(rec) ?? found;
  }
  return found;
}
function textOf(file) {
  try {
    return readFileSync(file, "utf8");
  } catch {
    return void 0;
  }
}
function createPlanReader() {
  let last;
  return {
    read(events, lead) {
      const file = planPathOf(events, lead);
      if (!file) return last = void 0;
      let mtime;
      try {
        mtime = statSync(file).mtimeMs;
      } catch {
        return last = void 0;
      }
      if (last?.path === file && last.mtime === mtime) return last;
      const text = textOf(file);
      if (text === void 0) return last = void 0;
      return last = { path: file, mtime, tasks: parsePlan(text) };
    },
    task(n) {
      if (!last) return void 0;
      const text = textOf(last.path);
      return text === void 0 ? void 0 : sectionOf(text, n);
    }
  };
}

// src/server/store.ts
var KIND_RETENTION = {
  task: 5e3,
  mail: 2e3,
  hook: 2e3,
  substatus: 500,
  roster: 200,
  statusline: 200,
  // A resolution is a human action (approve/deny/dismiss a card), not a
  // background event, so 500 is many days of them even on a busy console —
  // and safe regardless: trim() always drops a resolution's matching
  // `needsyou` create alongside it, so nothing here is ever left dangling.
  "needsyou-resolved": 500,
  // One row per run per re-read, folded last-wins per runId, so this caps
  // re-reads and not runs. A LIVE run is re-appended on every journal append —
  // the only kind here whose row count grows with a run's length rather than
  // with how many there are — and 16 runs was the whole of a heavy week on the
  // capture machine. Rows are ~9 KB each with the script stripped (leanRun).
  workflow: 500,
  // One row per RUN per drain of any of its agent transcripts, folded last-wins
  // per runId. A live run re-appends as its agents write, so like `workflow`
  // this caps re-reads rather than runs. Rows are small by construction — the
  // per-agent totals plus a burn series capped at WORKFLOW_BURN_SAMPLES points,
  // never the turns behind them.
  "workflow-usage": 500,
  // One digest per subagent per drain, folded last-wins per toolUseId — so this
  // caps re-reads, not subagents. A LIVE subagent re-appends on every drain of
  // its transcript, and a fan-out runs several at once, which is why the cap is
  // higher than workflow's: a digest is a few hundred bytes, not nine kilobytes.
  subagent: 2e3
};
var TRANSCRIPT_RECORDS_PER_AGENT = 1e3;
var TRANSCRIPT_EVENTS_PER_AGENT = 1200;
var PRUNE_EVERY = 250;
var TEAM_NAME = /^[A-Za-z0-9_-][A-Za-z0-9._-]{0,63}$/;
function isTeamName(team) {
  return TEAM_NAME.test(team);
}
function logPathFor(dbPath, team) {
  const name = isTeamName(team) ? team : "unknown";
  return path2.join(path2.dirname(dbPath), "logs", `${name}.jsonl`);
}
function runsDirFor(dbPath) {
  return path2.join(path2.dirname(dbPath), "logs", "runs");
}
function scratchLogPath(dbPath, runId) {
  return path2.join(runsDirFor(dbPath), `${runId}.jsonl`);
}
var STALE_LOG_MS = 30 * 24 * 60 * 60 * 1e3;
var RECORD_FORMAT = 2;
function encode(event, team) {
  return `${JSON.stringify({ ...event, team, v: RECORD_FORMAT })}
`;
}
function decode(line) {
  let raw;
  try {
    raw = JSON.parse(line);
  } catch {
    return null;
  }
  if (typeof raw?.seq !== "number" || typeof raw.ts !== "number" || typeof raw.kind !== "string") {
    return null;
  }
  if (raw.kind === "transcript" && raw.v !== RECORD_FORMAT) return null;
  return {
    // A log written before the log was team-scoped has no `team`.
    team: typeof raw.team === "string" ? raw.team : "",
    event: {
      seq: raw.seq,
      ts: raw.ts,
      kind: raw.kind,
      agent: typeof raw.agent === "string" ? raw.agent : void 0,
      payload: raw.payload ?? null
    }
  };
}
function needsYouId(payload) {
  const id = payload && typeof payload === "object" ? payload.id : void 0;
  return typeof id === "string" ? id : void 0;
}
function toolUseIdOf(payload) {
  const id = payload && typeof payload === "object" ? payload.toolUseId : void 0;
  return typeof id === "string" ? id : void 0;
}
function readsFromStart(payload) {
  return payload !== null && typeof payload === "object" && payload.fromStart === true;
}
function carriesTotals(payload) {
  return payload !== null && typeof payload === "object" && payload.totals != null;
}
function totalsOf(payload) {
  const totals = payload && typeof payload === "object" ? payload.totals : void 0;
  return totals != null && typeof totals === "object" ? totals : void 0;
}
function usageFrom(rows) {
  const recs = rows.flatMap((e) => recordsOf(e.payload));
  const usage = dedupeUsage(usageRecordsOf(recs));
  return { costUsd: totalCost(usage), tokens: tokensOf(usage), split: splitTok(usage) };
}
function withTotals(e, totals) {
  return { ...e, payload: { ...e.payload, totals } };
}
function withRecords(e, records) {
  return { ...e, payload: { ...e.payload, records } };
}
function readableRows(events, agent) {
  const rows = [];
  for (let i = events.length - 1; i >= 0; i--) {
    const e = events[i];
    if (e.kind !== "transcript" || (e.agent ?? "") !== agent) continue;
    rows.push(e);
    if (readsFromStart(e.payload)) break;
  }
  return rows.reverse();
}
function transcriptDrops(events) {
  const drop = /* @__PURE__ */ new Set();
  const trimmed = /* @__PURE__ */ new Map();
  const keptRecords = /* @__PURE__ */ new Map();
  const keptEvents = /* @__PURE__ */ new Map();
  const pastReset = /* @__PURE__ */ new Set();
  const newestKept = /* @__PURE__ */ new Map();
  const newestTotals = /* @__PURE__ */ new Map();
  const losing = /* @__PURE__ */ new Set();
  const dispatches = /* @__PURE__ */ new Set();
  for (const e of events) {
    if (e.kind !== "transcript") continue;
    for (const rec of recordsOf(e.payload)) for (const id of dispatchIdsOf(rec)) dispatches.add(id);
  }
  const isAnchor = (rec) => planWriteOf(rec) !== void 0 || dispatchIdsOf(rec).length > 0 || resultIdsOf(rec).some((id) => dispatches.has(id));
  for (let i = events.length - 1; i >= 0; i--) {
    const e = events[i];
    if (e.kind !== "transcript") continue;
    const agent = e.agent ?? "";
    if (!newestTotals.has(agent) && carriesTotals(e.payload)) newestTotals.set(agent, e);
    if (pastReset.has(agent)) {
      drop.add(e);
      losing.add(agent);
      continue;
    }
    if (readsFromStart(e.payload)) pastReset.add(agent);
    const records = keptRecords.get(agent) ?? 0;
    const count = keptEvents.get(agent) ?? 0;
    if (records >= TRANSCRIPT_RECORDS_PER_AGENT || count >= TRANSCRIPT_EVENTS_PER_AGENT) {
      const anchors = recordsOf(e.payload).filter(isAnchor);
      if (anchors.length > 0) trimmed.set(e, withRecords(e, anchors));
      else drop.add(e);
      losing.add(agent);
      continue;
    }
    const all = recordsOf(e.payload);
    const held = all.length;
    const room = TRANSCRIPT_RECORDS_PER_AGENT - records;
    if (held > room) {
      const cut = all.length - room;
      trimmed.set(e, withRecords(e, [...all.slice(0, cut).filter(isAnchor), ...all.slice(cut)]));
      keptRecords.set(agent, TRANSCRIPT_RECORDS_PER_AGENT);
      losing.add(agent);
    } else {
      keptRecords.set(agent, records + held);
    }
    keptEvents.set(agent, count + 1);
    if (!newestKept.has(agent) && e.payload !== null && typeof e.payload === "object") {
      newestKept.set(agent, e);
    }
  }
  for (const agent of losing) {
    const survivor = newestKept.get(agent);
    if (!survivor) continue;
    const winner = newestTotals.get(agent);
    if (winner && !drop.has(winner)) continue;
    const carried = winner && totalsOf(winner.payload) || usageFrom(readableRows(events, agent));
    trimmed.set(survivor, withTotals(trimmed.get(survivor) ?? survivor, carried));
  }
  return { drop, trimmed };
}
function trim(events) {
  const newestDigest = /* @__PURE__ */ new Map();
  for (const e of events) {
    if (e.kind !== "subagent") continue;
    const id = toolUseIdOf(e.payload);
    if (id) newestDigest.set(id, e);
  }
  const pinned = new Set(newestDigest.values());
  const counts = /* @__PURE__ */ new Map();
  for (const e of events) if (!pinned.has(e)) counts.set(e.kind, (counts.get(e.kind) ?? 0) + 1);
  const excess = /* @__PURE__ */ new Map();
  for (const [kind, keep] of Object.entries(KIND_RETENTION)) {
    const over = (counts.get(kind) ?? 0) - keep;
    if (over > 0) excess.set(kind, over);
  }
  const { drop: transcripts, trimmed } = transcriptDrops(events);
  if (excess.size === 0 && transcripts.size === 0 && trimmed.size === 0) return events;
  const closedIds = /* @__PURE__ */ new Set();
  let closedOver = excess.get("needsyou-resolved") ?? 0;
  for (const e of events) {
    if (closedOver <= 0) break;
    if (e.kind !== "needsyou-resolved") continue;
    const id = needsYouId(e.payload);
    if (id) closedIds.add(id);
    closedOver--;
  }
  const kept = events.filter((e) => {
    if (transcripts.has(e)) return false;
    if (pinned.has(e)) return true;
    if (e.kind === "needsyou") {
      const id = needsYouId(e.payload);
      if (id && closedIds.has(id)) return false;
    }
    const over = excess.get(e.kind);
    if (!over) return true;
    excess.set(e.kind, over - 1);
    return false;
  });
  return trimmed.size === 0 ? kept : kept.map((e) => trimmed.get(e) ?? e);
}
function gcStaleLogs(dir, keep) {
  const cutoff = Date.now() - STALE_LOG_MS;
  let names;
  try {
    names = readdirSync(dir);
  } catch {
    return;
  }
  for (const name of names) {
    if (!name.endsWith(".jsonl") && !name.endsWith(".tmp")) continue;
    const candidate = path2.join(dir, name);
    if (candidate === keep) continue;
    try {
      if (statSync2(candidate).mtimeMs < cutoff) unlinkSync(candidate);
    } catch {
    }
  }
}
function sizeOf(file) {
  try {
    return statSync2(file).size;
  } catch {
    return 0;
  }
}
function rowKey(e) {
  return `${e.ts} ${e.kind} ${e.agent ?? ""} ${JSON.stringify(e.payload)}`;
}
function migrateLegacyLog(dbPath, runId) {
  let contents;
  try {
    contents = readFileSync2(dbPath, "utf8");
  } catch {
    return;
  }
  const byTeam = /* @__PURE__ */ new Map();
  for (const line of contents.split("\n")) {
    if (!line) continue;
    const record = decode(line);
    if (!record || !isTeamName(record.team)) continue;
    const rows = byTeam.get(record.team) ?? [];
    rows.push(record.event);
    byTeam.set(record.team, rows);
  }
  let recovered = 0;
  let touched = 0;
  let deferred = 0;
  for (const [team, legacy] of byTeam) {
    const file = logPathFor(dbPath, team);
    const before = sizeOf(file);
    const tmp = `${file}.${runId}.tmp`;
    try {
      const existing = [];
      if (before > 0) {
        for (const line of readFileSync2(file, "utf8").split("\n")) {
          if (!line) continue;
          const record = decode(line);
          if (record) existing.push(record.event);
        }
      }
      const have = new Set(existing.map(rowKey));
      const fresh = legacy.filter((e) => !have.has(rowKey(e)));
      if (fresh.length === 0) continue;
      const out = [];
      let l = 0;
      let n = 0;
      while (l < fresh.length || n < existing.length) {
        const takeLegacy = n >= existing.length || l < fresh.length && fresh[l].ts <= existing[n].ts;
        out.push(takeLegacy ? fresh[l++] : existing[n++]);
      }
      writeFileSync(tmp, out.map((e, i) => encode({ ...e, seq: i + 1 }, team)).join(""));
      if (sizeOf(file) !== before) {
        unlinkSync(tmp);
        deferred++;
        continue;
      }
      renameSync(tmp, file);
      recovered += fresh.length;
      touched++;
    } catch (err) {
      logError(`migrating ${team}`, err);
      deferred++;
    }
  }
  const base = path2.basename(dbPath);
  if (deferred > 0) {
    logInfo(
      `recovered ${recovered} row(s) from ${base} into ${touched} team log(s); ${deferred} team log(s) are open in another console, so ${base} is left in place and the next start retries`
    );
    return;
  }
  const aside = `${dbPath}.migrated-${Date.now()}`;
  try {
    renameSync(dbPath, aside);
  } catch (err) {
    if (err.code !== "ENOENT") logError(`renaming ${base} aside`, err);
    return;
  }
  logInfo(
    `recovered ${recovered} row(s) from ${base} into ${touched} team log(s); the original is at ${aside}`
  );
}
function ownerPathFor(file) {
  return `${file}.owner`;
}
function stampOwner(file) {
  const owner = ownerPathFor(file);
  try {
    const prev = JSON.parse(readFileSync2(owner, "utf8"));
    const pid = typeof prev.pid === "number" ? prev.pid : 0;
    if (pid && pid !== process.pid && isPidAlive(pid)) {
      logInfo(
        `${file} is already open in process ${pid} \u2014 two consoles on one team log double every ingested row, and each can only resolve its own permission cards`
      );
    }
  } catch {
  }
  try {
    writeFileSync(owner, `${JSON.stringify({ pid: process.pid, since: Date.now() })}
`);
  } catch (err) {
    logError(`stamping ${owner}`, err);
  }
}
function clearOwner(file) {
  const owner = ownerPathFor(file);
  try {
    const prev = JSON.parse(readFileSync2(owner, "utf8"));
    if (prev.pid !== process.pid) return;
    unlinkSync(owner);
  } catch {
  }
}
function openStore(dbPath, team = "") {
  const runId = `${process.pid}-${randomUUID().slice(0, 8)}`;
  let current = isTeamName(team) ? team : "";
  let file = current === "" ? scratchLogPath(dbPath, runId) : logPathFor(dbPath, current);
  const logsDir = path2.join(path2.dirname(dbPath), "logs");
  const runsDir = runsDirFor(dbPath);
  mkdirSync(runsDir, { recursive: true });
  migrateLegacyLog(dbPath, runId);
  gcStaleLogs(logsDir, file);
  gcStaleLogs(runsDir, file);
  if (current !== "") stampOwner(file);
  let sincePrune = 0;
  let nextSeq = 1;
  let events = [];
  let dirty = false;
  let accounted = 0;
  let warnedShared = false;
  const load = () => {
    events = [];
    nextSeq = 1;
    let buf;
    try {
      buf = readFileSync2(file);
    } catch {
      buf = Buffer.alloc(0);
    }
    accounted = buf.length;
    for (const line of buf.toString("utf8").split("\n")) {
      if (!line) continue;
      const record = decode(line);
      if (!record) {
        dirty = true;
        continue;
      }
      if (record.event.seq >= nextSeq) nextSeq = record.event.seq + 1;
      if (record.team === current) events.push(record.event);
    }
  };
  const rewrite = () => {
    const size = sizeOf(file);
    if (size !== accounted) {
      if (!warnedShared) {
        warnedShared = true;
        logInfo(
          `${file} holds ${size - accounted} bytes this run did not write \u2014 another console is writing the same team log, so this one will stop compacting it`
        );
      }
      return false;
    }
    const body = events.map((e) => encode(e, current)).join("");
    const tmp = `${file}.${runId}.tmp`;
    writeFileSync(tmp, body);
    renameSync(tmp, file);
    accounted = Buffer.byteLength(body);
    return true;
  };
  const discardScratch = (scratch) => {
    try {
      unlinkSync(scratch);
    } catch {
    }
  };
  load();
  const loaded = events;
  events = trim(events);
  if (dirty || events !== loaded) {
    if (rewrite()) dirty = false;
  }
  return {
    append(kind, payload, agent) {
      const ts = Date.now();
      const seq2 = nextSeq++;
      const event = { seq: seq2, ts, kind, agent, payload: payload ?? null };
      events.push(event);
      const encoded = encode(event, current);
      appendFileSync(file, encoded);
      accounted += Buffer.byteLength(encoded);
      if (++sincePrune >= PRUNE_EVERY) {
        sincePrune = 0;
        const before = events;
        events = trim(events);
        if (events !== before) rewrite();
      }
      return { seq: seq2, ts, kind, agent, payload };
    },
    // The array is a copy; the rows in it are not. project() memoises each
    // record's derived lines on the record object, so handing back copies here
    // would leave the console correct and silently 18x slower.
    replay() {
      return events.slice();
    },
    setTeam(next) {
      if (next === current || !isTeamName(next)) return;
      const wasScratch = current === "";
      const adopted = wasScratch ? events : [];
      const scratch = file;
      current = next;
      file = logPathFor(dbPath, current);
      stampOwner(file);
      load();
      for (const e of adopted) {
        const moved = { ...e, seq: nextSeq++ };
        events.push(moved);
        const encoded = encode(moved, current);
        appendFileSync(file, encoded);
        accounted += Buffer.byteLength(encoded);
      }
      const before = events;
      events = trim(events);
      if (dirty || events !== before) {
        if (rewrite()) dirty = false;
      }
      if (wasScratch) discardScratch(scratch);
      else clearOwner(scratch);
    },
    close() {
      if (current === "") discardScratch(file);
      else clearOwner(file);
    }
  };
}

// src/server/ingest/files.ts
import { promises as fs3 } from "node:fs";
import path6 from "node:path";

// src/server/watch/tail.ts
import { promises as fs } from "node:fs";
import path3 from "node:path";

// src/server/watch/root.ts
import { watch } from "node:fs";
function watchRoot(root, onEvent) {
  let watcher;
  try {
    watcher = watch(root, { recursive: true }, (eventType, filename) => {
      if (eventType !== "rename" && eventType !== "change") return;
      if (!filename) return;
      onEvent(filename.toString());
    });
  } catch (err) {
    if (err.code === "ENOENT") {
      logInfo(`no ${root} yet \u2014 the reconciliation sweep will pick it up if it appears`);
    } else {
      logError(`cannot watch ${root} \u2014 falling back to the reconciliation sweep`, err);
    }
    return { close() {
    } };
  }
  debug("watchRoot", `watching ${root}`);
  watcher.on("error", (err) => logError(`watcher for ${root} failed`, err));
  return {
    close() {
      watcher.close();
    }
  };
}

// src/server/watch/tail.ts
function emptyTailState() {
  return { inode: 0, offset: 0, partial: "", birthtimeMs: 0 };
}
async function drain(filePath, state) {
  let st;
  try {
    st = await fs.stat(filePath);
  } catch {
    return { lines: [], state, fromStart: false };
  }
  let next = state;
  if (st.ino !== state.inode || st.size < state.offset || st.birthtimeMs !== state.birthtimeMs) {
    next = { inode: st.ino, offset: 0, partial: "", birthtimeMs: st.birthtimeMs };
  }
  const fromStart = next.offset === 0;
  const mtimeMs = st.mtimeMs;
  const length = st.size - next.offset;
  if (length <= 0) return { lines: [], state: next, fromStart: false, mtimeMs };
  const buf = Buffer.alloc(length);
  let read = 0;
  const fh = await fs.open(filePath, "r");
  try {
    while (read < length) {
      const r = await fh.read(buf, read, length - read, next.offset + read);
      if (r.bytesRead === 0) break;
      read += r.bytesRead;
    }
  } finally {
    await fh.close();
  }
  const chunk = next.partial + buf.subarray(0, read).toString("utf8");
  const cut = chunk.lastIndexOf("\n");
  const offset = next.offset + read;
  if (cut === -1) {
    return {
      lines: [],
      state: { inode: next.inode, offset, partial: chunk, birthtimeMs: next.birthtimeMs },
      fromStart,
      mtimeMs
    };
  }
  const lines = chunk.slice(0, cut).split("\n").filter((l) => l.length > 0);
  return {
    lines,
    state: { inode: next.inode, offset, partial: chunk.slice(cut + 1), birthtimeMs: next.birthtimeMs },
    fromStart,
    mtimeMs
  };
}
function watchAppendOnly(root, onLines, seed) {
  const states = new Map(seed ?? []);
  const queues = /* @__PURE__ */ new Map();
  const queued = /* @__PURE__ */ new Set();
  let closed = false;
  const pump = (file) => {
    const tail = queues.get(file);
    if (tail && queued.has(file)) return tail;
    if (tail) queued.add(file);
    const next = (tail ?? Promise.resolve()).then(async () => {
      queued.delete(file);
      if (closed) return;
      const out = await drain(file, states.get(file) ?? emptyTailState());
      states.set(file, out.state);
      if (out.lines.length > 0) onLines(file, out.lines, out.fromStart, out.mtimeMs);
    }).catch((err) => logError(`tail ${file}`, err));
    queues.set(file, next);
    return next;
  };
  const watcher = watchRoot(root, (filename) => {
    if (!filename.endsWith(".jsonl")) return;
    void pump(path3.join(root, filename));
  });
  const forget = (file) => {
    const next = (queues.get(file) ?? Promise.resolve()).then(() => {
      states.delete(file);
    });
    queues.set(file, next);
    return next;
  };
  return {
    pump,
    forget,
    states: () => new Map(states),
    close() {
      closed = true;
      watcher.close();
    }
  };
}

// src/server/watch/jsonfile.ts
import { promises as fs2 } from "node:fs";
import path4 from "node:path";
var RETRY_DELAY_MS = 20;
var DEBOUNCE_MS = 15;
function delay(ms) {
  return new Promise((r) => setTimeout(r, ms));
}
async function readJsonSafe(filePath) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      return JSON.parse(await fs2.readFile(filePath, "utf8"));
    } catch {
      if (attempt === 0) await delay(RETRY_DELAY_MS);
    }
  }
  return null;
}
function watchJsonTree(root, onChange) {
  const timers = /* @__PURE__ */ new Map();
  let closed = false;
  const watcher = watchRoot(root, (filename) => {
    if (!filename.endsWith(".json")) return;
    const full = path4.join(root, filename);
    const pending = timers.get(full);
    if (pending) clearTimeout(pending);
    timers.set(
      full,
      setTimeout(() => {
        timers.delete(full);
        if (!closed) onChange(full);
      }, DEBOUNCE_MS)
    );
  });
  return {
    close() {
      closed = true;
      for (const t of timers.values()) clearTimeout(t);
      timers.clear();
      watcher.close();
    }
  };
}

// src/server/ingest/workflow-agents.ts
import path5 from "node:path";

// src/shared/providers/claude.ts
function parseLine(raw) {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  let parsed;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return null;
  }
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  return parsed;
}
function tokensOfUsage(usage) {
  const cacheWrite = usage.cache_creation_input_tokens ?? 0;
  const tokens = {
    input: usage.input_tokens ?? 0,
    output: usage.output_tokens ?? 0,
    cacheRead: usage.cache_read_input_tokens ?? 0,
    cacheWrite
  };
  const long = Math.min(usage.cache_creation?.ephemeral_1h_input_tokens ?? 0, cacheWrite);
  if (long > 0) tokens.cacheWriteLong = long;
  const searches = usage.server_tool_use?.web_search_requests ?? 0;
  if (searches > 0) tokens.webSearches = searches;
  return tokens;
}
var TOOL_INPUT_KEYS = [
  "command",
  "file_path",
  "path",
  "pattern",
  "query",
  "url",
  "prompt",
  "message",
  "subject",
  "description",
  "taskId"
];
var LEADING_CD = /^cd[^\S\n]+("[^"]*"|'[^']*'|\S+)[^\S\n]*(?:&&|;|\n)\s*/;
function describeTool(name, input) {
  if (!input || typeof input !== "object") return name;
  const fields = input;
  for (const key2 of TOOL_INPUT_KEYS) {
    const value = fields[key2];
    if (typeof value === "string" && value.trim()) {
      const shown = name === "Bash" ? value.replace(LEADING_CD, "") : value;
      return capText(`${name}(${tidy(shown)})`);
    }
  }
  return name;
}
function editsOf(name, input) {
  if (!input || typeof input !== "object") return void 0;
  const fields = input;
  const path14 = fields.file_path;
  if (typeof path14 !== "string" || !path14) return void 0;
  if (name === "Edit" && typeof fields.old_string === "string" && typeof fields.new_string === "string") {
    return [{ path: path14, before: fields.old_string, after: fields.new_string }];
  }
  if (name === "Write" && typeof fields.content === "string") return [{ path: path14, content: fields.content }];
  return void 0;
}
function str(value) {
  return typeof value === "string" && value !== "" ? value : void 0;
}
var SUBAGENT_TOOLS = /* @__PURE__ */ new Set(["Task", "Agent"]);
function dispatchOf(name, input) {
  if (!SUBAGENT_TOOLS.has(name)) return void 0;
  const fields = input && typeof input === "object" ? input : {};
  const dispatch = {};
  const dispatchName = str(fields.name);
  const description = str(fields.description);
  const agentType = str(fields.subagent_type);
  const model = str(fields.model);
  if (dispatchName) dispatch.name = dispatchName;
  if (description) dispatch.description = description;
  if (agentType) dispatch.agentType = agentType;
  if (model) dispatch.model = model;
  return dispatch;
}
function spawnOutcomeOf(result) {
  if (!result || typeof result !== "object") return void 0;
  const r = result;
  const outcome = {};
  const agentId = str(r.agentId);
  if (agentId) outcome.agentId = agentId;
  if (r.status === "async_launched" || r.isAsync === true) outcome.launched = true;
  if (r.status === "teammate_spawned" || typeof r.teammate_id === "string" || typeof r.runId === "string") {
    outcome.notSubagent = true;
  }
  return Object.keys(outcome).length > 0 ? outcome : void 0;
}
function answeredQuestions(result) {
  if (!result || typeof result !== "object") return void 0;
  const { questions, answers } = result;
  if (!Array.isArray(questions) || !answers || typeof answers !== "object") return void 0;
  return questions.map((q) => {
    const { question, header } = q ?? {};
    const answer = typeof question === "string" ? answers[question] : void 0;
    return { header: typeof header === "string" ? header : "", answer: typeof answer === "string" ? answer : "" };
  });
}
function resultTextOf(content) {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content.map((block) => {
      if (block && typeof block === "object") {
        const text = block.text;
        if (typeof text === "string") return text;
      }
      return JSON.stringify(block);
    }).join(" ");
  }
  return JSON.stringify(content ?? "");
}
var NOTIFICATION = /<task-notification>([\s\S]*?)<\/task-notification>/;
var NOTIFIED_TOOL_USE = /<tool-use-id>([\s\S]*?)<\/tool-use-id>/g;
var NOTIFIED_TASK_ID = /<task-id>([\s\S]*?)<\/task-id>/g;
var NOTIFIED_STATUS = /<status>([\s\S]*?)<\/status>/;
var NOTIFIED_SUMMARY = /<summary>([\s\S]*?)<\/summary>/;
function noticesOf(line) {
  const content = line.message?.content;
  const text = typeof content === "string" ? content : line.attachment?.prompt;
  if (typeof text !== "string" || !text.includes("<task-notification>")) return [];
  const body = NOTIFICATION.exec(text)?.[1];
  if (!body) return [];
  const status = NOTIFIED_STATUS.exec(body)?.[1]?.trim();
  const summary = str(NOTIFIED_SUMMARY.exec(body)?.[1]?.trim());
  const failed = status !== void 0 && status !== "completed";
  const callIds = [...body.matchAll(NOTIFIED_TOOL_USE)].map((m) => str(m[1]?.trim())).filter(Boolean);
  const agentIds = [...body.matchAll(NOTIFIED_TASK_ID)].map((m) => str(m[1]?.trim())).filter(Boolean);
  const named = callIds.length ? callIds.map((callId) => ({ callId })) : agentIds.map((agentId) => ({ agentId }));
  return named.map((n) => ({ ...n, ...summary ? { summary } : {}, ...failed ? { failed: true } : {} }));
}
function partsOf(line) {
  const content = line.message?.content;
  if (line.type === "user" && typeof content === "string") return [{ kind: "text", text: content, delivered: true }];
  if (line.type !== "user" && line.type !== "assistant" || !Array.isArray(content)) return [];
  const parts = [];
  for (const block of content) {
    if (!block || typeof block !== "object") continue;
    if (block.type === "text" && typeof block.text === "string") {
      parts.push({ kind: "text", text: block.text });
    } else if (line.type === "assistant" && block.type === "tool_use" && typeof block.name === "string") {
      const edits = editsOf(block.name, block.input);
      const dispatch = dispatchOf(block.name, block.input);
      parts.push({
        kind: "toolCall",
        callId: typeof block.id === "string" ? block.id : "",
        tool: block.name,
        label: describeTool(block.name, block.input),
        ...edits ? { edits } : {},
        ...dispatch ? { dispatch } : {}
      });
    } else if (line.type === "user" && block.type === "tool_result") {
      const answers = answeredQuestions(line.toolUseResult);
      const spawn = spawnOutcomeOf(line.toolUseResult);
      parts.push({
        kind: "toolResult",
        callId: typeof block.tool_use_id === "string" ? block.tool_use_id : "",
        text: resultTextOf(block.content),
        ...block.is_error === true ? { error: true } : {},
        ...answers ? { answers } : {},
        ...spawn ? { spawn } : {}
      });
    }
  }
  return parts;
}
var AFTER_STOP = /* @__PURE__ */ new Set(["stop_hook_summary", "turn_duration", "away_summary"]);
function convert(line) {
  const ts = line.timestamp ? Date.parse(line.timestamp) : NaN;
  const role = line.type === "user" || line.type === "assistant" || line.type === "system" ? line.type : "other";
  const rec = { id: typeof line.uuid === "string" ? line.uuid : "", role, parts: partsOf(line) };
  if (!Number.isNaN(ts)) rec.ts = ts;
  if (line.type === "assistant") {
    if (line.message?.model) rec.model = line.message.model;
    const usage = line.message?.usage;
    if (usage) rec.call = { id: line.message?.id ?? line.uuid ?? "", tokens: tokensOfUsage(usage) };
  }
  const flags = {};
  if (line.isApiErrorMessage) flags.apiError = true;
  if (line.isSidechain === true) flags.sidechain = true;
  if (line.type === "system" && AFTER_STOP.has(line.subtype ?? "") || line.attachment?.type === "hook_success") {
    flags.afterStop = true;
  }
  if (line.type === "user" && line.toolUseResult !== void 0) flags.toolDone = true;
  if (Object.keys(flags).length > 0) rec.flags = flags;
  if (line.type === "system" && line.subtype === "compact_boundary") {
    const postTokens = line.compactMetadata?.postTokens;
    rec.compaction = postTokens === void 0 ? {} : { postTokens };
  }
  if (rec.ts !== void 0) {
    const notices = noticesOf(line);
    if (notices.length > 0) rec.notices = notices;
  }
  return rec;
}
var converted = /* @__PURE__ */ new WeakMap();
function recordOf(line) {
  if (line === null || typeof line !== "object") return { id: "", role: "other", parts: [] };
  let rec = converted.get(line);
  if (!rec) {
    rec = convert(line);
    converted.set(line, rec);
  }
  return rec;
}
function createReader() {
  return {
    read(lines) {
      const records = [];
      for (const raw of lines) {
        const line = parseLine(raw);
        if (line) records.push(recordOf(line));
      }
      return records;
    }
  };
}

// src/shared/workflow-usage.ts
function emptyWorkflowUsageFold() {
  return { agents: /* @__PURE__ */ new Map() };
}
var WORKFLOW_AGENT_FILE = /^agent-(a[0-9a-f]{16})\.jsonl$/;
function workflowAgentIdOf(basename) {
  return WORKFLOW_AGENT_FILE.exec(basename)?.[1] ?? null;
}
function foldWorkflowAgentRecords(fold, agentId, records) {
  let turns = fold.agents.get(agentId);
  if (!turns) {
    turns = /* @__PURE__ */ new Map();
    fold.agents.set(agentId, turns);
  }
  for (const rec of records) {
    if (rec.role !== "assistant" || rec.flags?.apiError || !rec.call) continue;
    if (rec.ts === void 0) continue;
    const messageId = rec.call.id;
    if (!messageId) continue;
    const tokens = rec.call.tokens;
    const best = turns.get(messageId);
    if (best && best.tokens.output >= tokens.output) continue;
    turns.set(messageId, { ts: rec.ts, model: rec.model ?? "", tokens });
  }
}
var recordsOf2 = (turns) => [...turns].map(([messageId, t]) => ({ messageId, model: t.model, tokens: t.tokens }));
var TOTAL = (split) => split.in + split.out + split.cacheWrite + split.cacheRead;
var emptySplit = () => ({
  in: 0,
  out: 0,
  cacheWrite: 0,
  cacheWrite1h: 0,
  cacheRead: 0
});
function burnOf(turns) {
  const sorted = [...turns].sort((a, b) => a.ts - b.ts);
  if (sorted.length === 0) return { startedAt: 0, stepMs: 1, cumulative: [] };
  const startedAt = sorted[0]?.ts ?? 0;
  const endedAt = sorted[sorted.length - 1]?.ts ?? startedAt;
  const span = endedAt - startedAt;
  const stepMs = span <= 0 ? 1 : Math.ceil(span / WORKFLOW_BURN_SAMPLES);
  const buckets = span <= 0 ? 1 : Math.min(WORKFLOW_BURN_SAMPLES, Math.floor(span / stepMs) + 1);
  const perBucket = new Array(buckets).fill(0);
  for (const turn of sorted) {
    const at = Math.min(buckets - 1, Math.floor((turn.ts - startedAt) / stepMs));
    perBucket[at] += TOTAL(splitTok([{ messageId: "", model: turn.model, tokens: turn.tokens }]));
  }
  const cumulative = [];
  let running = 0;
  for (const tokens of perBucket) {
    running += tokens;
    cumulative.push(running);
  }
  return { startedAt, stepMs, cumulative };
}
function workflowUsageOf(runId, fold) {
  const agents = [];
  let split = emptySplit();
  const turns = [];
  for (const [agentId, byMessage] of fold.agents) {
    if (byMessage.size === 0) continue;
    const rows = recordsOf2(byMessage);
    const own = splitTok(rows);
    split = addSplits(split, own);
    for (const turn of byMessage.values()) turns.push(turn);
    const model = [...byMessage.values()].sort((a, b) => a.ts - b.ts).at(-1)?.model;
    agents.push({ agentId, split: own, ...model ? { model } : {} });
  }
  return { runId, agents, split, burn: burnOf(turns) };
}
function attachWorkflowUsage(agents, payload) {
  const byId = new Map(payload.agents.map((a) => [a.agentId, a]));
  const merged = agents.map((agent) => {
    const own = byId.get(agent.agentId);
    if (!own) return agent;
    return {
      ...agent,
      tokenSplit: own.split,
      // The snapshot's model wins when there is one: it is what the runtime
      // resolved, where the transcript reports what a given turn ran on.
      ...agent.model || !own.model ? {} : { model: own.model }
    };
  });
  const perPhase = /* @__PURE__ */ new Map();
  for (const agent of agents) {
    const own = byId.get(agent.agentId);
    if (!own || agent.phaseIndex === void 0) continue;
    perPhase.set(agent.phaseIndex, addSplits(perPhase.get(agent.phaseIndex) ?? emptySplit(), own.split));
  }
  return {
    usage: {
      split: payload.split,
      byPhase: [...perPhase].sort((a, b) => a[0] - b[0]).map(([phaseIndex, split]) => ({ phaseIndex, split })),
      burn: payload.burn,
      agentsMeasured: payload.agents.length
    },
    agents: merged
  };
}

// src/server/ingest/workflow-agents.ts
var RUN_ID = /^wf_.+$/;
function workflowAgentClaimOf(file) {
  const agentId = workflowAgentIdOf(path5.basename(file));
  if (!agentId) return null;
  const dir = path5.dirname(file);
  const runId = path5.basename(dir);
  if (!RUN_ID.test(runId)) return null;
  const up = (n) => {
    let at = dir;
    for (let i = 0; i < n; i++) at = path5.dirname(at);
    return path5.basename(at);
  };
  if (up(1) !== "workflows" || up(2) !== "subagents") return null;
  return { runId, sessionId: up(3), agentId };
}
function createWorkflowUsageIngest(store, inScope) {
  const runs = /* @__PURE__ */ new Map();
  const readers = /* @__PURE__ */ new Map();
  const publish = (runId) => {
    const held = runs.get(runId);
    if (!held || !inScope(held.sessionId)) return;
    const payload = workflowUsageOf(runId, held.fold);
    if (payload.agents.length === 0) return;
    store.append("workflow-usage", payload);
  };
  return {
    handle(file, lines, fromStart) {
      const claim = workflowAgentClaimOf(file);
      if (!claim) return false;
      if (fromStart) readers.delete(file);
      let reader = readers.get(file);
      if (!reader) {
        reader = createReader();
        readers.set(file, reader);
      }
      const records = reader.read(lines);
      if (records.length === 0) return true;
      let held = runs.get(claim.runId);
      if (!held) {
        held = { sessionId: claim.sessionId, fold: emptyWorkflowUsageFold() };
        runs.set(claim.runId, held);
      }
      if (fromStart) held.fold.agents.delete(claim.agentId);
      foldWorkflowAgentRecords(held.fold, claim.agentId, records);
      publish(claim.runId);
      return true;
    },
    flush() {
      for (const runId of runs.keys()) publish(runId);
    }
  };
}

// src/server/workflow.ts
var bagOf = (v) => v !== null && typeof v === "object" ? v : {};
var str2 = (v) => typeof v === "string" && v ? v : void 0;
var num = (v) => typeof v === "number" && Number.isFinite(v) ? v : void 0;
var arr = (v) => Array.isArray(v) ? v : [];
function resultText(v) {
  if (typeof v === "string") return v;
  if (v === null || v === void 0) return void 0;
  try {
    return JSON.stringify(v);
  } catch {
    return void 0;
  }
}
var RUN_STATUS = /* @__PURE__ */ new Set(["completed", "killed", "failed", "running"]);
function agentStateOf(rec) {
  if (rec.cached === true) return "cache";
  switch (str2(rec.state)) {
    case "done":
      return "done";
    case "progress":
      return "run";
    // One emitter covers both "queued for a concurrency slot" and "just
    // spawned"; `startedAt` is the only thing that separates them.
    case "start":
      return num(rec.startedAt) === void 0 ? "wait" : "run";
    // `error` is the runtime's one bucket for three different things: the
    // operator skipped it, the classifier refused it, or it threw. Only the
    // last is a failure, and it is the one the console must not bury.
    case "error":
      if (rec.skipped === true) return "null";
      return rec.blocked === true ? "block" : "fail";
    default:
      return "null";
  }
}
function agentOf(rec) {
  const agentId = str2(rec.agentId);
  if (!agentId) return null;
  return {
    agentId,
    state: agentStateOf(rec),
    ...opt("label", str2(rec.label)),
    ...opt("model", str2(rec.model)),
    ...opt("queuedAt", num(rec.queuedAt)),
    ...opt("tokens", num(rec.tokens)),
    ...opt("toolCalls", num(rec.toolCalls)),
    ...opt("attempt", num(rec.attempt)),
    ...opt("prompt", str2(rec.promptPreview)),
    ...opt("phaseIndex", num(rec.phaseIndex)),
    ...opt("phaseTitle", str2(rec.phaseTitle)),
    ...opt("startedAt", num(rec.startedAt)),
    ...opt("durationMs", num(rec.durationMs)),
    ...opt("result", str2(rec.resultPreview)),
    ...opt("lastTool", str2(rec.lastToolName)),
    ...opt("error", str2(rec.error)),
    ...opt("isolation", str2(rec.isolation)),
    ...opt("agentType", str2(rec.agentType))
  };
}
function opt(key2, value) {
  return value === void 0 ? {} : { [key2]: value };
}
function phasesOf(snapshot, progress) {
  const declared = arr(snapshot.phases).map(bagOf);
  return progress.filter((rec) => rec.type === "workflow_phase").map((rec, i) => {
    const title = str2(rec.title) ?? str2(declared[i]?.title) ?? "";
    return { index: num(rec.index) ?? i + 1, title, ...opt("detail", str2(declared[i]?.detail)) };
  });
}
function parseWorkflowJournal(runId, lines) {
  const byId = /* @__PURE__ */ new Map();
  const phases = [];
  for (const line of lines) {
    if (!line.trim()) continue;
    let rec;
    try {
      rec = bagOf(JSON.parse(line));
    } catch {
      continue;
    }
    const agentId = str2(rec.agentId);
    if (!agentId) continue;
    const existing = byId.get(agentId);
    if (rec.type === "result") {
      byId.set(agentId, { ...existing, agentId, state: "done", ...opt("result", resultText(rec.result)) });
    } else if (rec.type === "started" && !existing) {
      const title = str2(rec.phase);
      let phase = phases.find((p) => p.title === title);
      if (title && !phase) phases.push(phase = { index: phases.length + 1, title });
      byId.set(agentId, {
        agentId,
        state: "run",
        ...opt("label", str2(rec.label)),
        ...opt("phaseIndex", phase?.index),
        ...opt("phaseTitle", title)
      });
    }
  }
  return {
    runId,
    status: "running",
    live: true,
    agents: [...byId.values()],
    phases,
    logs: []
  };
}
function parseWorkflowRun(raw) {
  const snapshot = bagOf(raw);
  const runId = str2(snapshot.runId);
  const name = str2(snapshot.workflowName);
  if (!runId || !name) return null;
  const progress = arr(snapshot.workflowProgress).map(bagOf);
  const rawStatus = str2(snapshot.status);
  return {
    runId,
    name,
    status: rawStatus && RUN_STATUS.has(rawStatus) ? rawStatus : "completed",
    startedAt: num(snapshot.startTime) ?? 0,
    phases: phasesOf(snapshot, progress),
    agents: progress.filter((rec) => rec.type === "workflow_agent").map(agentOf).filter((a) => a !== null),
    logs: arr(snapshot.logs).filter((l) => typeof l === "string"),
    live: false,
    ...opt("taskId", str2(snapshot.taskId)),
    ...opt("description", str2(snapshot.summary)),
    ...opt("scriptPath", str2(snapshot.scriptPath)),
    ...opt("script", str2(snapshot.script)),
    ...opt("durationMs", num(snapshot.durationMs)),
    ...opt("agentCount", num(snapshot.agentCount)),
    ...opt("totalTokens", num(snapshot.totalTokens)),
    ...opt("totalToolCalls", num(snapshot.totalToolCalls)),
    ...opt("defaultModel", str2(snapshot.defaultModel)),
    ...opt("result", resultText(snapshot.result)),
    ...opt("error", str2(snapshot.error))
  };
}
function foldWorkflows(events) {
  const byRun = /* @__PURE__ */ new Map();
  const usage = /* @__PURE__ */ new Map();
  for (const event of events) {
    if (event.kind === "workflow-usage") {
      const payload = event.payload;
      if (payload?.runId) usage.set(payload.runId, payload);
      continue;
    }
    if (event.kind !== "workflow") continue;
    const run2 = event.payload;
    const runId = run2?.runId;
    if (!runId) continue;
    if (run2.live && byRun.get(runId)?.live === false) continue;
    byRun.set(runId, run2);
  }
  const runs = [...byRun.values()].map((run2) => {
    const measured = usage.get(run2.runId);
    if (!measured || measured.agents.length === 0) return run2;
    const { usage: rollup, agents } = attachWorkflowUsage(run2.agents, measured);
    return { ...run2, agents, usage: rollup };
  });
  return runs.sort((a, b) => (b.startedAt ?? -1) - (a.startedAt ?? -1));
}
function modeOf(teamAgents, runs) {
  return teamAgents < 2 && runs.length > 0 ? "workflow" : "team";
}
function leanRun(run2) {
  const { script: _script, ...lean } = run2;
  return lean;
}

// src/server/ingest/files.ts
var DEFAULT_SWEEP_MS = 5e3;
var TAIL_POLL_MS = 250;
var INGEST_BATCH_RECORDS = 200;
var PENDING_RECORDS = 6e3;
var SUBAGENT_FILE = /^agent-a(.+)-[0-9a-f]{16}\.jsonl$/;
var SUBAGENT_TRANSCRIPT = /^agent-(a(?:.+-)?[0-9a-f]{16})\.jsonl$/;
var WORKFLOW_SEGMENT = `${path6.sep}workflows${path6.sep}`;
function chainHas(chain, sessionId) {
  if (!chain) return false;
  return typeof chain === "string" ? chain === sessionId : chain.has(sessionId);
}
function chainKnown(chain) {
  if (!chain) return false;
  return typeof chain === "string" || chain.size > 0;
}
function claimOfTranscript(file, leadSessionId, leadName) {
  if (file.includes(WORKFLOW_SEGMENT)) return null;
  const base = path6.basename(file);
  const known = chainKnown(leadSessionId);
  if (known && base.endsWith(".jsonl") && chainHas(leadSessionId, base.slice(0, -".jsonl".length))) {
    return { agent: leadName, scoped: true };
  }
  const m = SUBAGENT_FILE.exec(base);
  if (!m) return null;
  if (!known) return { agent: m[1], scoped: false };
  if (!chainHas(leadSessionId, path6.basename(path6.dirname(path6.dirname(file))))) return null;
  return { agent: m[1], scoped: true };
}
function subagentIdOf(file, leadSessionId) {
  if (file.includes(WORKFLOW_SEGMENT)) return null;
  const m = SUBAGENT_TRANSCRIPT.exec(path6.basename(file));
  if (!m) return null;
  if (!chainHas(leadSessionId, path6.basename(path6.dirname(path6.dirname(file))))) return null;
  return m[1];
}
var RUN_ID2 = /^wf_.+$/;
function isWorkflowPath(file) {
  const base = path6.basename(file);
  const dir = path6.dirname(file);
  if (base === "journal.jsonl") return path6.basename(path6.dirname(dir)) === "workflows";
  return base.endsWith(".json") && path6.basename(dir) === "workflows" && RUN_ID2.test(base.slice(0, -".json".length));
}
function workflowClaimOf(file, leadSessionId) {
  const base = path6.basename(file);
  const dir = path6.dirname(file);
  const up = (n) => {
    let at = dir;
    for (let i = 0; i < n; i++) at = path6.dirname(at);
    return path6.basename(at);
  };
  if (base === "journal.jsonl" && up(1) === "workflows" && up(2) === "subagents") {
    const runId = path6.basename(dir);
    if (!RUN_ID2.test(runId)) return null;
    const sessionId = up(3);
    return chainHas(leadSessionId, sessionId) ? { kind: "journal", runId, sessionId } : null;
  }
  if (base.endsWith(".json") && path6.basename(dir) === "workflows" && up(1) !== "subagents") {
    const runId = base.slice(0, -".json".length);
    if (!RUN_ID2.test(runId)) return null;
    const sessionId = up(1);
    return chainHas(leadSessionId, sessionId) ? { kind: "snapshot", runId, sessionId } : null;
  }
  return null;
}
function liveTaskIds(events) {
  const ids = /* @__PURE__ */ new Set();
  for (const ev of events) {
    if (ev.kind === "task") ids.add(ev.payload.id);
    else if (ev.kind === "task-removed") ids.delete(ev.payload.id);
  }
  return ids;
}
async function walk(root) {
  const out = [];
  const stack = [root];
  while (stack.length > 0) {
    const dir = stack.pop();
    let entries;
    try {
      entries = await fs3.readdir(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const e of entries) {
      const full = path6.join(dir, e.name);
      if (e.isDirectory()) stack.push(full);
      else if (e.isFile()) out.push(full);
    }
  }
  return out.sort(
    (a, b) => (path6.basename(a) === "config.json" ? 0 : 1) - (path6.basename(b) === "config.json" ? 0 : 1) || a.localeCompare(b)
  );
}
var HEAD_BYTES = 64 * 1024;
async function readHeadLines(file) {
  const fh = await fs3.open(file, "r");
  try {
    const buf = Buffer.alloc(HEAD_BYTES);
    const { bytesRead } = await fh.read(buf, 0, HEAD_BYTES, 0);
    const lines = buf.subarray(0, bytesRead).toString("utf8").split("\n");
    if (bytesRead === HEAD_BYTES) lines.pop();
    return lines;
  } finally {
    await fh.close();
  }
}
var CONVERSATIONAL = /* @__PURE__ */ new Set(["user", "assistant", "attachment", "system"]);
function teammateIdentityOf(lines) {
  for (const line of lines) {
    let rec;
    try {
      rec = JSON.parse(line);
    } catch {
      continue;
    }
    if (!rec || typeof rec !== "object") continue;
    if (typeof rec.agentName === "string") {
      return {
        agentName: rec.agentName,
        teamName: typeof rec.teamName === "string" ? rec.teamName : void 0
      };
    }
    if (typeof rec.type === "string" && CONVERSATIONAL.has(rec.type)) return null;
  }
  return void 0;
}
function startFileIngest(store, config) {
  const { paths } = config;
  const leadName = config.leadName ?? "team-lead";
  let teamName = config.teamName;
  let leadSessionId = config.leadSessionId;
  const chain = new Set(leadSessionId ? [leadSessionId] : []);
  let leadProjectDir = null;
  const forkParent = /* @__PURE__ */ new Map();
  const forkChecked = /* @__PURE__ */ new Set();
  const tmuxTranscripts = /* @__PURE__ */ new Map();
  const claimOf = (file) => {
    const mate = tmuxTranscripts.get(file);
    return mate ? { agent: mate, scoped: true } : claimOfTranscript(file, chain, leadName);
  };
  let lastConfig = null;
  const sidecars = /* @__PURE__ */ new Map();
  const ownedFiles = /* @__PURE__ */ new Map();
  const marks = /* @__PURE__ */ new Map();
  const unresolvedSidecars = /* @__PURE__ */ new Map();
  const subagentOf = /* @__PURE__ */ new Map();
  const subagentFolds = /* @__PURE__ */ new Map();
  const workflowUsage = createWorkflowUsageIngest(store, (sessionId) => chainHas(chain, sessionId));
  const unresolvedWorkflows = /* @__PURE__ */ new Set();
  const transcriptPaths = /* @__PURE__ */ new Map();
  const notePath = (agent, file) => {
    const files = transcriptPaths.get(agent) ?? /* @__PURE__ */ new Set();
    files.add(file);
    transcriptPaths.set(agent, files);
  };
  const own = (agent, file) => {
    const files = ownedFiles.get(agent) ?? /* @__PURE__ */ new Set();
    files.add(file);
    ownedFiles.set(agent, files);
    notePath(agent, file);
  };
  let closed = false;
  const mark = async (file) => {
    try {
      marks.set(file, (await fs3.stat(file)).mtimeMs);
    } catch {
    }
  };
  const settle = (file) => (p) => p.then(() => mark(file)).catch((err) => logError(`ingest ${file}`, err));
  const appendRoster = () => {
    store.append("roster", {
      config: lastConfig,
      sidecars: [...sidecars].map(([transcriptPath, meta]) => ({ meta, transcriptPath }))
    });
  };
  const pending = /* @__PURE__ */ new Map();
  const PENDING_CAP = 500;
  let pendingRecords = 0;
  const dropPending = (file) => {
    const buf = pending.get(file);
    if (!buf) return;
    pendingRecords -= buf.records.length;
    pending.delete(file);
  };
  const evictPending = () => {
    while (pendingRecords > PENDING_RECORDS) {
      const oldest = pending.keys().next();
      if (oldest.done) return;
      dropPending(oldest.value);
    }
  };
  const usageLedger = new Map(config.usage ?? []);
  const readers = /* @__PURE__ */ new Map();
  const readRecords = (file, lines, fromStart) => {
    if (fromStart) readers.delete(file);
    let reader = readers.get(file);
    if (!reader) {
      reader = createReader();
      readers.set(file, reader);
    }
    return reader.read(lines);
  };
  const ledgerFiles = /* @__PURE__ */ new Map();
  const noteUsage = (file, agent, records) => {
    const ledger = usageLedger.get(file) ?? /* @__PURE__ */ new Map();
    for (const u of usageRecordsOf(records)) {
      const best = ledger.get(u.messageId);
      if (!best || u.tokens.output > best.tokens.output) ledger.set(u.messageId, u);
    }
    usageLedger.set(file, ledger);
    const files = ledgerFiles.get(agent) ?? /* @__PURE__ */ new Set();
    files.add(file);
    ledgerFiles.set(agent, files);
  };
  const totalsFor = (agent) => {
    const candidates = [...ledgerFiles.get(agent) ?? []];
    const owned = ownedFiles.get(agent);
    const attributable = candidates.filter((f) => owned?.has(f) === true);
    const files = attributable.length > 0 ? attributable : candidates;
    let all;
    if (files.length === 1) {
      all = [...(usageLedger.get(files[0]) ?? /* @__PURE__ */ new Map()).values()];
    } else {
      const best = /* @__PURE__ */ new Map();
      for (const f of files) {
        for (const [id, u] of usageLedger.get(f) ?? []) {
          const prev = best.get(id);
          if (!prev || u.tokens.output > prev.tokens.output) best.set(id, u);
        }
      }
      all = [...best.values()];
    }
    return { costUsd: totalCost(all), tokens: tokensOf(all), split: splitTok(all) };
  };
  const transcriptOfSidecar = (file) => file.replace(/\.meta\.json$/, ".jsonl");
  const disowned = /* @__PURE__ */ new Set();
  const deferred = /* @__PURE__ */ new Set();
  const forget = (transcript) => {
    disowned.add(transcript);
    dropPending(transcript);
    usageLedger.delete(transcript);
    readers.delete(transcript);
    for (const files of ledgerFiles.values()) files.delete(transcript);
    for (const files of transcriptPaths.values()) files.delete(transcript);
  };
  const appendTranscript = (agent, records, fromStart, mtimeMs) => {
    const totals = totalsFor(agent);
    for (let i = 0; i < records.length; i += INGEST_BATCH_RECORDS) {
      const payload = {
        agent,
        records: records.slice(i, i + INGEST_BATCH_RECORDS)
      };
      if (fromStart && i === 0) payload.fromStart = true;
      if (i + INGEST_BATCH_RECORDS >= records.length) {
        payload.totals = totals;
        if (mtimeMs !== void 0) payload.mtimeMs = mtimeMs;
      }
      store.append("transcript", payload, agent);
    }
    appendDrainedMail(agent, records);
  };
  const appendDrainedMail = (agent, records) => {
    for (const rec of records) {
      if (rec.role !== "user" || rec.ts === void 0) continue;
      const part = rec.parts[0];
      if (part?.kind !== "text" || !part.delivered || !part.text.includes("<teammate-message")) continue;
      store.append("mail", { source: "transcript", to: agent, text: part.text, deliveredAt: rec.ts }, agent);
    }
  };
  const appendSubagent = (transcript, records, fromStart = false) => {
    const known = subagentOf.get(transcript);
    if (!known) return;
    let fold = subagentFolds.get(transcript);
    if (!fold || fromStart) {
      fold = emptySubagentFold();
      subagentFolds.set(transcript, fold);
    }
    if (records.length > 0) foldSubagentRecords(fold, records);
    const payload = {
      toolUseId: known.toolUseId,
      agentId: known.agentId,
      meta: {
        name: known.meta.name,
        agentType: known.meta.agentType,
        model: known.meta.model,
        description: known.meta.description
      },
      digest: digestOf(fold)
    };
    store.append("subagent", payload);
  };
  const adoptSubagent = (transcript, meta) => {
    const toolUseId = meta.toolUseId;
    if (!toolUseId) return;
    const agentId = subagentIdOf(transcript, chain);
    if (!agentId) return;
    const first = !subagentOf.has(transcript);
    subagentOf.set(transcript, { toolUseId, agentId, meta });
    if (!first) return;
    const buffered = pending.get(transcript)?.records ?? [];
    dropPending(transcript);
    appendSubagent(transcript, buffered);
    if (deferred.delete(transcript)) void transcripts.forget(transcript);
    void transcripts.pump(transcript);
  };
  const handleSubagentLines = (transcript, lines, fromStart) => {
    const records = readRecords(transcript, lines, fromStart);
    if (records.length === 0) return;
    appendSubagent(transcript, records, fromStart);
  };
  const flushPending = (agent, transcript) => {
    const buf = pending.get(transcript);
    dropPending(transcript);
    if (buf && buf.records.length > 0) appendTranscript(agent, buf.records, false);
  };
  const handleLines = (file, lines, fromStart, mtimeMs) => {
    if (subagentOf.has(file)) {
      handleSubagentLines(file, lines, fromStart);
      return;
    }
    const claim = claimOf(file);
    if (!claim) {
      deferred.add(file);
      return;
    }
    if (disowned.has(file)) return;
    const meta = sidecars.get(file);
    const agent = meta?.name ?? claim.agent;
    notePath(agent, file);
    const records = readRecords(file, lines, fromStart);
    if (records.length === 0) return;
    noteUsage(file, agent, records);
    const lead = claim.scoped && claim.agent === leadName;
    if (lead) own(leadName, file);
    if (meta || lead || tmuxTranscripts.has(file)) {
      flushPending(agent, file);
      appendTranscript(agent, records, fromStart && (ownedFiles.get(agent)?.size ?? 1) <= 1, mtimeMs);
      return;
    }
    const buf = pending.get(file)?.records ?? [];
    dropPending(file);
    buf.push(...records);
    const kept = buf.slice(-PENDING_CAP);
    pending.set(file, { agent, records: kept });
    pendingRecords += kept.length;
    evictPending();
  };
  const readOwnInboxes = async () => {
    if (!teamName) return;
    const dir = path6.join(config.paths.teams, teamName, "inboxes");
    let names;
    try {
      names = await fs3.readdir(dir);
    } catch {
      return;
    }
    for (const name of names) {
      if (!name.endsWith(".json")) continue;
      const entries = await readJsonSafe(path6.join(dir, name));
      if (!Array.isArray(entries)) continue;
      const to = name.replace(/\.json$/, "");
      store.append("mail", { source: "inbox", to, entries }, to);
    }
  };
  const handleTeamsJson = async (file, bootSweep = false) => {
    const base = path6.basename(file);
    const dirName = path6.basename(path6.dirname(file));
    if (base === "config.json") {
      if (config.sessionOnly) return;
      if (teamName && dirName !== teamName) return;
      if (!teamName && bootSweep && config.adoptExistingTeams === false) return;
      const cfg = await readJsonSafe(file);
      if (!cfg) return;
      lastConfig = cfg;
      forkChecked.clear();
      const learned = teamName !== cfg.name || leadSessionId !== cfg.leadSessionId;
      teamName = cfg.name;
      leadSessionId = cfg.leadSessionId;
      if (learned) config.onTeam?.({ teamName: cfg.name, leadSessionId: cfg.leadSessionId });
      if (learned) {
        disowned.clear();
        chain.clear();
        if (leadSessionId) chain.add(leadSessionId);
        leadProjectDir = null;
        forkParent.clear();
        forkChecked.clear();
        tmuxTranscripts.clear();
        for (const f of [...pending.keys()]) {
          if (claimOfTranscript(f, chain, leadName)?.scoped !== true) forget(f);
        }
        for (const f of [...usageLedger.keys()]) {
          if (claimOfTranscript(f, chain, leadName)?.scoped !== true) forget(f);
        }
      }
      for (const [f, meta] of unresolvedSidecars) {
        if (meta.taskKind === "in_process_teammate") acceptSidecar(f, meta);
        else adoptSubagent(transcriptOfSidecar(f), meta);
      }
      unresolvedSidecars.clear();
      for (const f of [...unresolvedWorkflows]) await handleWorkflowFile(f);
      if (learned) workflowUsage.flush();
      if (learned) await readOwnInboxes();
      appendRoster();
      return;
    }
    if (dirName !== "inboxes") return;
    if (!teamName || path6.basename(path6.dirname(path6.dirname(file))) !== teamName) return;
    const to = base.replace(/\.json$/, "");
    const entries = await readJsonSafe(file);
    if (!Array.isArray(entries)) return;
    store.append("mail", { source: "inbox", to, entries }, to);
  };
  const isRosterMember = (name) => (lastConfig?.members ?? []).some((m) => m.name === name);
  const adoptLeadSessionOf = (transcriptPath) => {
    const sessionDir = path6.basename(path6.dirname(path6.dirname(transcriptPath)));
    if (sessionDir === "" || chain.has(sessionDir)) return;
    chain.add(sessionDir);
    config.onLeadSession?.(sessionDir);
  };
  const acceptSidecar = (file, meta) => {
    const transcriptPath = transcriptOfSidecar(file);
    if (meta.teamName === teamName && isRosterMember(meta.name)) adoptLeadSessionOf(transcriptPath);
    const claim = claimOfTranscript(transcriptPath, chain, leadName);
    if (meta.teamName !== teamName || claim?.scoped !== true) {
      forget(transcriptPath);
      return false;
    }
    sidecars.set(transcriptPath, meta);
    disowned.delete(transcriptPath);
    own(meta.name, transcriptPath);
    flushPending(meta.name, transcriptPath);
    return true;
  };
  const handleProjectsJson = async (file) => {
    if (!file.endsWith(".meta.json")) return;
    const meta = await readJsonSafe(file);
    if (!meta) return;
    if (meta.taskKind !== "in_process_teammate") {
      const transcript = transcriptOfSidecar(file);
      if (!chainKnown(chain)) unresolvedSidecars.set(file, meta);
      else adoptSubagent(transcript, meta);
      forget(transcript);
      return;
    }
    if (!teamName || !leadSessionId) {
      if (teamName && meta.teamName !== teamName) {
        forget(transcriptOfSidecar(file));
        return;
      }
      unresolvedSidecars.set(file, meta);
      return;
    }
    unresolvedSidecars.delete(file);
    if (acceptSidecar(file, meta)) appendRoster();
  };
  const taskDir = () => teamName ?? (config.sessionOnly && leadSessionId ? teamNameFromSessionId(leadSessionId) : void 0);
  const handleTaskJson = async (file) => {
    const dir = taskDir();
    if (dir && path6.basename(path6.dirname(file)) !== dir) return;
    const task = await readJsonSafe(file);
    if (task && typeof task.id === "string") store.append("task", task, task.owner);
  };
  const dropDeletedTasks = async (team) => {
    const known = liveTaskIds(store.replay());
    let names;
    try {
      names = await fs3.readdir(path6.join(paths.tasks, team));
    } catch {
      return;
    }
    const onDisk = new Set(names.filter((n) => n.endsWith(".json")).map((n) => path6.basename(n, ".json")));
    if (onDisk.size === 0) return;
    for (const id of known) if (!onDisk.has(id)) store.append("task-removed", { id });
  };
  const handleSessionJson = async (file) => {
    const doc = await readJsonSafe(file);
    const sid = typeof doc?.sessionId === "string" ? doc.sessionId : path6.basename(file, ".json");
    if (chain.size > 0 && !chain.has(sid)) return;
    const ours = chain.has(sid);
    const branch = doc?.gitBranch ?? doc?.branch;
    const sessionName = typeof doc?.name === "string" && doc.name ? doc.name : void 0;
    if (!branch && !(ours && sessionName)) return;
    store.append("statusline", { branch, sessionName: ours ? sessionName : void 0 }, leadName);
  };
  let lastBilled;
  const handleStatusLine = async (file) => {
    if (!chain.has(path6.basename(file, ".json"))) return;
    const doc = await readJsonSafe(file);
    const totalCostUsd = doc?.cost?.total_cost_usd;
    if (typeof totalCostUsd !== "number" || totalCostUsd === lastBilled) return;
    lastBilled = totalCostUsd;
    store.append("statusline", { totalCostUsd }, leadName);
  };
  const handleWorkflowFile = async (file) => {
    if (!chainKnown(chain)) {
      unresolvedWorkflows.add(file);
      return;
    }
    const claim = workflowClaimOf(file, chain);
    if (!claim) return;
    unresolvedWorkflows.delete(file);
    if (claim.kind === "snapshot") {
      const run2 = parseWorkflowRun(await readJsonSafe(file));
      if (run2) store.append("workflow", leanRun(run2));
      return;
    }
    let text;
    try {
      text = await fs3.readFile(file, "utf8");
    } catch {
      return;
    }
    store.append("workflow", parseWorkflowJournal(claim.runId, text.split("\n")));
  };
  const dispatchJson = async (file, root, bootSweep) => {
    if (root === paths.teams) await handleTeamsJson(file, bootSweep);
    else if (root === paths.projects) {
      if (isWorkflowPath(file)) await handleWorkflowFile(file);
      else await handleProjectsJson(file);
    } else if (root === paths.tasks) await handleTaskJson(file);
    else if (root === paths.sessions) await handleSessionJson(file);
    else if (root === paths.statusLines) await handleStatusLine(file);
  };
  const transcripts = watchAppendOnly(paths.projects, (file, lines, fromStart, mtimeMs) => {
    if (isWorkflowPath(file)) {
      void handleWorkflowFile(file).catch((err) => logError(`ingest ${file}`, err));
      return;
    }
    try {
      if (workflowUsage.handle(file, lines, fromStart)) return;
      handleLines(file, lines, fromStart, mtimeMs);
    } catch (err) {
      logError(`ingest ${file}`, err);
    }
    if (deferred.has(file)) return;
    void fs3.stat(file).then(
      (st) => marks.set(file, st.mtimeMs),
      () => void 0
    );
  }, config.tails);
  const sweepTranscript = async (file) => {
    if (isWorkflowPath(file)) {
      await handleWorkflowFile(file);
      return;
    }
    if (subagentOf.has(file) || workflowAgentClaimOf(file)) {
      await transcripts.pump(file);
      return;
    }
    const claim = claimOf(file);
    if (!claim || disowned.has(file)) return;
    notePath(sidecars.get(file)?.name ?? claim.agent, file);
    if (deferred.delete(file)) await transcripts.forget(file);
    await transcripts.pump(file);
  };
  const drainAgent = async (agent) => {
    for (const file of transcriptPaths.get(agent) ?? []) await transcripts.pump(file);
  };
  const pollTails = async () => {
    const files = /* @__PURE__ */ new Set();
    for (const set of transcriptPaths.values()) for (const file of set) files.add(file);
    await Promise.all([...files].map((file) => transcripts.pump(file)));
  };
  const adoptTmuxTranscript = async (file, agent) => {
    if (tmuxTranscripts.get(file) === agent) return;
    tmuxTranscripts.set(file, agent);
    disowned.delete(file);
    own(agent, file);
    if (deferred.delete(file)) await transcripts.forget(file);
    await transcripts.pump(file);
  };
  const growForkChain = async (files) => {
    if (!leadSessionId) return;
    if (!leadProjectDir) {
      const own2 = files.find((f) => path6.basename(f) === `${leadSessionId}.jsonl`);
      if (own2) leadProjectDir = path6.dirname(own2);
    }
    if (!leadProjectDir) return;
    for (const file of files) {
      if (!file.endsWith(".jsonl") || path6.dirname(file) !== leadProjectDir) continue;
      const stem = path6.basename(file, ".jsonl");
      if (forkChecked.has(stem) || SUBAGENT_FILE.test(path6.basename(file))) continue;
      let lines;
      try {
        lines = await readHeadLines(file);
      } catch {
        continue;
      }
      let parsed;
      try {
        parsed = JSON.parse(lines[0] ?? "");
      } catch {
        continue;
      }
      const parent = parsed.forkedFrom?.sessionId;
      if (parent) forkParent.set(stem, parent);
      const identity = teammateIdentityOf(lines);
      if (identity === void 0) continue;
      forkChecked.add(stem);
      if (identity && teamName && identity.teamName === teamName && isRosterMember(identity.agentName)) {
        await adoptTmuxTranscript(file, identity.agentName);
      }
    }
    let changed = true;
    while (changed) {
      changed = false;
      for (const [id, parent] of forkParent) {
        if (chain.has(parent) && !chain.has(id)) {
          chain.add(id);
          changed = true;
        }
      }
    }
  };
  let swept = false;
  const sweep = async () => {
    const bootSweep = !swept;
    swept = true;
    for (const root of [paths.teams, paths.projects, paths.tasks, paths.sessions, paths.statusLines]) {
      const files = await walk(root);
      if (root === paths.projects) await growForkChain(files);
      const drains = [];
      for (const file of files) {
        if (closed) return;
        let st;
        try {
          st = await fs3.stat(file);
        } catch {
          continue;
        }
        if ((marks.get(file) ?? -1) >= st.mtimeMs) continue;
        marks.set(file, st.mtimeMs);
        if (file.endsWith(".jsonl")) drains.push({ file, mtimeMs: st.mtimeMs });
        else if (file.endsWith(".json")) await dispatchJson(file, root, bootSweep);
      }
      const tasksOf = root === paths.tasks ? taskDir() : void 0;
      if (tasksOf) await dropDeletedTasks(tasksOf);
      drains.sort((a, b) => a.mtimeMs - b.mtimeMs);
      for (const drain2 of drains) {
        if (closed) return;
        await sweepTranscript(drain2.file);
      }
    }
  };
  const watchers = [
    transcripts,
    watchJsonTree(paths.projects, (file) => {
      void settle(file)(isWorkflowPath(file) ? handleWorkflowFile(file) : handleProjectsJson(file));
    }),
    watchJsonTree(paths.teams, (file) => {
      void settle(file)(handleTeamsJson(file));
    }),
    watchJsonTree(paths.tasks, (file) => {
      void settle(file)(handleTaskJson(file));
    }),
    watchJsonTree(paths.sessions, (file) => {
      void settle(file)(handleSessionJson(file));
    }),
    watchJsonTree(paths.statusLines, (file) => {
      void settle(file)(handleStatusLine(file));
    })
  ];
  const interval = config.sweepIntervalMs ?? DEFAULT_SWEEP_MS;
  let sweeping = null;
  const timer = interval > 0 ? setInterval(() => {
    if (sweeping) return;
    sweeping = sweep().catch((err) => logError("reconciliation sweep", err)).finally(() => {
      sweeping = null;
    });
  }, interval) : null;
  timer?.unref?.();
  const pollMs = config.tailPollMs ?? TAIL_POLL_MS;
  const poll = pollMs > 0 ? setInterval(() => {
    void pollTails().catch((err) => logError("tail poll", err));
  }, pollMs) : null;
  poll?.unref?.();
  return {
    sweep,
    drainAgent,
    close() {
      closed = true;
      if (timer) clearInterval(timer);
      if (poll) clearInterval(poll);
      const tails = transcripts.states();
      for (const f of [...deferred, ...pending.keys(), ...subagentOf.keys()]) tails.delete(f);
      for (const f of tails.keys()) if (workflowAgentClaimOf(f)) tails.delete(f);
      for (const w of watchers) w.close();
      return { tails, usage: usageLedger };
    }
  };
}

// src/server/control/permits.ts
import { randomUUID as randomUUID2 } from "node:crypto";
var AUTO_DENY_FACTOR = 0.9;
function holdMsFor(timeoutMs) {
  return Math.floor(timeoutMs * AUTO_DENY_FACTOR);
}
function autoDenyReason(timeoutMs) {
  return `auto-denied after ${holdMsFor(timeoutMs)}ms with no operator response`;
}
function createPermits() {
  const held = /* @__PURE__ */ new Map();
  const take = (id) => {
    const entry = held.get(id);
    if (!entry) return void 0;
    clearTimeout(entry.timer);
    held.delete(id);
    return entry;
  };
  return {
    hold(agent, toolName, input, timeoutMs, foreign) {
      const id = randomUUID2();
      const holdMs = holdMsFor(timeoutMs);
      let settle;
      const promise = new Promise((res) => {
        settle = res;
      });
      const timer = setTimeout(() => {
        held.delete(id);
        settle(foreign ? { decision: "withdrawn" } : { decision: "deny", reason: autoDenyReason(timeoutMs) });
      }, holdMs);
      timer.unref?.();
      held.set(id, {
        permit: {
          id,
          agent,
          toolName,
          input,
          expiresAt: Date.now() + holdMs,
          ...foreign ? { session: foreign.session, card: { id, ...foreign.card } } : {}
        },
        timer,
        settle
      });
      return { id, promise };
    },
    resolve(id, decision, reason, updatedInput) {
      const entry = take(id);
      if (!entry) return false;
      entry.settle({ decision, reason, updatedInput });
      return true;
    },
    withdraw(id) {
      const entry = take(id);
      if (!entry) return false;
      entry.settle({ decision: "withdrawn" });
      return true;
    },
    list() {
      return [...held.values()].map((e) => e.permit);
    }
  };
}

// src/server/ingest/ask-context.ts
import { promises as fs4 } from "node:fs";
var TAIL_BYTES = 256 * 1024;
var ASK_FLUSH_WAIT_MS = 2e3;
var ASK_FLUSH_POLL_MS = 100;
var blocksOf = (rec) => rec.type === "assistant" && Array.isArray(rec.message?.content) ? rec.message.content : [];
var parseRecs = (lines) => lines.map(parseLine).filter((r) => r !== null);
function pendingAsk(recs) {
  const answered = /* @__PURE__ */ new Set();
  for (const rec of recs) {
    const content = rec.type === "user" ? rec.message?.content : void 0;
    if (Array.isArray(content)) {
      for (const b of content) if (b?.type === "tool_result") answered.add(b.tool_use_id);
    }
  }
  for (let i = recs.length - 1; i >= 0; i--) {
    const blocks = blocksOf(recs[i]);
    for (let k = blocks.length - 1; k >= 0; k--) {
      if (blocks[k]?.type === "tool_use" && blocks[k].name === "AskUserQuestion" && !answered.has(blocks[k].id)) {
        return { at: i, blockAt: k };
      }
    }
  }
  return void 0;
}
function contextOf(recs) {
  if (recs.length === 0) return void 0;
  const call = pendingAsk(recs);
  const at = call?.at ?? recs.length - 1;
  const blockAt = call?.blockAt ?? blocksOf(recs[at]).length;
  for (let i = at; i >= 0; i--) {
    if (recs[i].type === "user") return void 0;
    const blocks = blocksOf(recs[i]);
    for (let k = (i === at ? blockAt : blocks.length) - 1; k >= 0; k--) {
      const b = blocks[k];
      if (b?.type === "text" && typeof b.text === "string" && b.text.trim()) return b.text.trim();
    }
  }
  return void 0;
}
async function readTailLines(file, maxBytes = TAIL_BYTES) {
  const fh = await fs4.open(file, "r");
  try {
    const { size } = await fh.stat();
    const start = Math.max(0, size - maxBytes);
    const buf = Buffer.alloc(size - start);
    await fh.read(buf, 0, buf.length, start);
    const lines = buf.toString("utf8").split("\n");
    return start > 0 ? lines.slice(1) : lines;
  } finally {
    await fh.close();
  }
}
async function readAskContext(file, waitMs = ASK_FLUSH_WAIT_MS, everyMs = ASK_FLUSH_POLL_MS) {
  if (!file) return void 0;
  try {
    const until = Date.now() + waitMs;
    for (; ; ) {
      const recs = parseRecs(await readTailLines(file));
      if (pendingAsk(recs) || Date.now() >= until) return contextOf(recs);
      await new Promise((r) => setTimeout(r, everyMs));
    }
  } catch {
    return void 0;
  }
}

// src/server/ingest/hooks.ts
var DEFAULT_PERMISSION_TIMEOUT_MS = 6e5;
var SUBAGENT_ID = /^a(.+)-[0-9a-f]{16}$/;
var PROGRESS_STALL_MS = 12e4;
var bagOf2 = (v) => v !== null && typeof v === "object" ? v : {};
var str3 = (v) => typeof v === "string" ? v : void 0;
var num2 = (v) => typeof v === "number" && Number.isFinite(v) ? v : void 0;
function agentNameFrom(raw, leadName = "team-lead") {
  const id = str3(raw);
  if (!id) return leadName;
  const at = id.indexOf("@");
  if (at > 0) return id.slice(0, at);
  const m = SUBAGENT_ID.exec(id);
  return m ? m[1] : id;
}
function pctOf(raw) {
  const n = num2(raw);
  if (n !== void 0) return n;
  const b = bagOf2(raw);
  return num2(b.used_pct) ?? num2(b.utilization) ?? num2(b.percent);
}
function resetOf(raw) {
  const b = bagOf2(raw);
  return str3(b.resets_at) ?? str3(b.reset_at) ?? str3(b.resetsAt);
}
function stalledTask(events, agent, now) {
  const tasks = /* @__PURE__ */ new Map();
  for (const ev of events) {
    if (ev.kind === "task-removed") tasks.delete(ev.payload.id);
    if (ev.kind !== "task") continue;
    const task = ev.payload;
    const prev = tasks.get(task.id);
    const moved = !prev || prev.task.status !== task.status || prev.task.metadata?.progress !== task.metadata?.progress;
    tasks.set(task.id, { task, since: moved ? ev.ts : prev.since });
  }
  for (const { task, since } of tasks.values()) {
    if (task.owner === agent && task.status === "in_progress" && now - since >= PROGRESS_STALL_MS) return task;
  }
  return void 0;
}
function createHookHandlers(deps) {
  const { store, permits } = deps;
  const leadName = deps.leadName ?? "team-lead";
  const remindedAt = /* @__PURE__ */ new Map();
  const ownsHold = (p, agent, sid) => p.agent === agent && (p.session === void 0 || p.session === sid);
  const touched = (agent) => {
    try {
      deps.onAgentActivity?.(agent);
    } catch (err) {
      logError("drain on hook", err);
    }
  };
  const holdPermission = async (b, agent, toolName, signal, session) => {
    if (deps.readOnly) return { status: 200, body: {} };
    const timeoutMs = num2(b.timeout) ?? deps.permissionTimeoutMs ?? DEFAULT_PERMISSION_TIMEOUT_MS;
    const questions = toolName === "AskUserQuestion" && Array.isArray(bagOf2(b.tool_input).questions) ? bagOf2(b.tool_input).questions : void 0;
    const transcriptPath = str3(b.transcript_path);
    const context = questions && transcriptPath ? await readAskContext(transcriptPath) : void 0;
    const card = {
      kind: "permission",
      agent,
      reason: "permission",
      detail: questions ? `AskUserQuestion \u2014 ${questions.length} question(s) for you` : `${toolName ?? "unknown"} \u2014 awaiting your decision`,
      expiresAt: Date.now() + holdMsFor(timeoutMs),
      ...questions ? { questions } : {},
      ...context ? { context } : {}
    };
    const held = permits.hold(agent, toolName ?? "unknown", b.tool_input, timeoutMs, session ? { session, card } : void 0);
    if (session) deps.publish?.();
    else store.append("needsyou", { id: held.id, ...card }, agent);
    const onGone = () => permits.withdraw(held.id);
    signal?.addEventListener("abort", onGone, { once: true });
    if (signal?.aborted) onGone();
    const decided = await held.promise;
    signal?.removeEventListener("abort", onGone);
    if (session) deps.publish?.();
    else store.append("needsyou-resolved", { id: held.id }, agent);
    if (decided.decision === "withdrawn") return { status: 200, body: {} };
    return {
      status: 200,
      body: {
        hookSpecificOutput: {
          hookEventName: "PermissionRequest",
          decision: decided.decision === "allow" ? { behavior: "allow", ...decided.updatedInput ? { updatedInput: decided.updatedInput } : {} } : { behavior: "deny", message: decided.reason ?? "" }
        }
      }
    };
  };
  return {
    async hook(body, signal) {
      try {
        const b = bagOf2(body);
        const event = str3(b.hook_event_name) ?? "";
        const sid = str3(b.session_id);
        const lead = deps.leadSessionId?.();
        const foreign = !str3(b.agent_id) && !!lead && !!sid && sid !== lead;
        const agent = agentNameFrom(b.agent_id, leadName);
        const toolName = str3(b.tool_name);
        if (toolName === "TaskList" && !str3(b.agent_id)) return { status: 200, body: {} };
        if (foreign && event === "PermissionRequest") return holdPermission(b, agent, toolName, signal, sid);
        if (foreign && event !== "SessionEnd") return { status: 200, body: {} };
        const text = str3(b.message) ?? str3(b.prompt);
        store.append("hook", { event, agent, toolName, text }, agent);
        if (event === "SessionEnd" && sid) deps.onSessionEnd?.(sid);
        touched(agent);
        if (event === "PostToolUse") {
          for (const permit of permits.list()) {
            if (ownsHold(permit, agent, sid) && permit.toolName === toolName) permits.resolve(permit.id, "allow");
          }
          const now = Date.now();
          const stalled = str3(b.agent_id) && !deps.readOnly && now - (remindedAt.get(agent) ?? -Infinity) >= PROGRESS_STALL_MS ? stalledTask(store.replay(), agent, now) : void 0;
          if (stalled) {
            remindedAt.set(agent, now);
            const progress = stalled.metadata?.progress ?? 0;
            return {
              status: 200,
              body: {
                hookSpecificOutput: {
                  hookEventName: "PostToolUse",
                  additionalContext: `team8: Task ${stalled.id} has been at ${progress}% for over two minutes. If a step of your plan has landed since, TaskUpdate its metadata.progress to round(100 \xD7 steps done \xF7 steps); otherwise carry on.`
                }
              }
            };
          }
        }
        const sessionOver = event === "SessionEnd" && (str3(b.agent_id) !== void 0 || !lead || sid === lead);
        if (event === "UserPromptSubmit" || sessionOver) {
          for (const permit of permits.list()) if (ownsHold(permit, agent, sid)) permits.withdraw(permit.id);
        }
        if (event !== "PermissionRequest") return { status: 200, body: {} };
        return holdPermission(b, agent, toolName, signal);
      } catch (err) {
        logError("hook", err);
        return { status: 200, body: {} };
      }
    },
    async statusline(body) {
      try {
        const b = bagOf2(body);
        const cost = bagOf2(b.cost);
        const window = bagOf2(b.context_window);
        const limits = bagOf2(b.rate_limits);
        const agent = agentNameFrom(b.agent_id, leadName);
        store.append(
          "statusline",
          {
            totalCostUsd: num2(cost.total_cost_usd),
            contextTokens: num2(window.used_tokens) ?? num2(window.input_tokens),
            contextWindow: num2(window.max_tokens) ?? num2(window.context_window_size),
            branch: str3(b.gitBranch) ?? str3(b.branch),
            fiveHourPct: pctOf(limits.five_hour),
            sevenDayPct: pctOf(limits.seven_day),
            resetsAt: resetOf(limits.five_hour)
          },
          agent
        );
        touched(agent);
      } catch (err) {
        logError("statusline hook", err);
      }
      return { status: 200, body: {} };
    },
    async substatus(body) {
      try {
        const b = bagOf2(body);
        const tasks = Array.isArray(b.tasks) ? b.tasks : [];
        for (const raw of tasks) {
          const t = bagOf2(raw);
          if (str3(t.type) !== "in_process_teammate") continue;
          const agent = agentNameFrom(t.agentId ?? t.agent_id ?? t.name, leadName);
          store.append(
            "substatus",
            {
              agent,
              tokenCount: num2(t.tokenCount),
              contextWindowSize: num2(t.contextWindowSize),
              status: str3(t.status),
              model: str3(t.model)
            },
            agent
          );
          touched(agent);
        }
      } catch (err) {
        logError("substatus hook", err);
      }
      return { status: 200, body: {} };
    }
  };
}

// src/server/control/outbox.ts
import { randomUUID as randomUUID3 } from "node:crypto";
var HEARTBEAT_MS = 15e3;
var DROP_AFTER_MS = 6e4;
function createOutbox() {
  const queued = /* @__PURE__ */ new Map();
  const polledAt = /* @__PURE__ */ new Map();
  const prune = (session, now) => {
    const last = polledAt.get(session);
    if (last === void 0 || now - last < DROP_AFTER_MS) return;
    queued.delete(session);
    polledAt.delete(session);
  };
  return {
    send(session, text, now = Date.now()) {
      prune(session, now);
      const msg = { id: randomUUID3(), session, text, ts: now };
      queued.set(session, [...queued.get(session) ?? [], msg]);
      return { msgId: msg.id };
    },
    take(session, now = Date.now()) {
      prune(session, now);
      polledAt.set(session, now);
      return [...queued.get(session) ?? []];
    },
    ack(id) {
      for (const [session, list] of queued) {
        const rest = list.filter((m) => m.id !== id);
        if (rest.length === list.length) continue;
        if (rest.length === 0) queued.delete(session);
        else queued.set(session, rest);
        return true;
      }
      return false;
    },
    reachable(session, now = Date.now()) {
      const last = polledAt.get(session);
      return last !== void 0 && now - last < HEARTBEAT_MS;
    }
  };
}

// src/server/control/mailbox.ts
var import_proper_lockfile = __toESM(require_proper_lockfile(), 1);
import { promises as fs5 } from "node:fs";
import { randomUUID as randomUUID4 } from "node:crypto";
import os from "node:os";
import path7 from "node:path";
var teamsRoot = path7.join(os.homedir(), ".claude", "teams");
function setTeamsRoot(root) {
  teamsRoot = root;
}
async function atomicWrite(filePath, data) {
  const tmp = `${filePath}.${process.pid}.${randomUUID4()}.tmp`;
  await fs5.writeFile(tmp, data, "utf8");
  await fs5.rename(tmp, filePath);
}
async function colorOf(teamName, agent) {
  const config = await readJsonSafe(path7.join(teamsRoot, teamName, "config.json"));
  return config?.members.find((m) => m.name === agent)?.color;
}
var SAFE_NAME = /^[A-Za-z0-9_-]+$/;
async function sendToInbox(teamName, toAgent, body) {
  if (!SAFE_NAME.test(teamName) || !SAFE_NAME.test(toAgent)) {
    throw new Error(`refusing to write an inbox for ${JSON.stringify(`${teamName}/${toAgent}`)}`);
  }
  const from = body.from ?? "team-lead";
  const dir = path7.join(teamsRoot, teamName, "inboxes");
  const file = path7.join(dir, `${toAgent}.json`);
  if (!path7.resolve(file).startsWith(path7.resolve(dir) + path7.sep)) {
    throw new Error(`refusing to write ${file} outside ${dir}`);
  }
  await fs5.mkdir(dir, { recursive: true });
  const color = await colorOf(teamName, from);
  const msgId = randomUUID4();
  const release = await import_proper_lockfile.default.lock(file, {
    lockfilePath: `${file}.lock`,
    realpath: false,
    retries: { retries: 20, minTimeout: 10, maxTimeout: 200 }
  });
  try {
    const existing = await readJsonSafe(file) ?? [];
    const entry = {
      from,
      text: body.text,
      summary: body.summary,
      timestamp: (/* @__PURE__ */ new Date()).toISOString(),
      color,
      msgV: 1,
      msg_id: msgId,
      type: "message",
      read: false
    };
    await atomicWrite(file, JSON.stringify([...Array.isArray(existing) ? existing : [], entry], null, 2));
  } finally {
    await release();
  }
  return { msgId };
}

// src/server/brief.ts
import { execFile as execFile2 } from "node:child_process";

// src/shared/brief.ts
var BRIEF_WINDOW_MIN = 5;
var BRIEF_HEADS = ["NOW", "WAITING", "NEXT"];
var BRIEF_PROMPT_CAP = 24e3;
var INSTRUCTIONS = `You are writing the standing brief for an operator watching a team of Claude Code agents.

Write exactly three paragraphs, each on its own line, in this form and nothing else:

NOW: what is being worked on right now and what has been found.
WAITING: what waits on the operator, who is idle, who failed.
NEXT: what unblocks what, and whose move it is.

Rules: two or three sentences per paragraph. If the material below is empty or says nothing happened, write that plainly in one short sentence per paragraph \u2014 never ask for more material, never address the reader, never speculate about what might be happening. You are writing for a screen, not answering a request. Plain past/present tense, no headings beyond the three labels, no bullet lists, no preamble, no closing remark. Name agents and task ids as they appear below. State only what the material supports \u2014 this is a reading of the transcripts, not a guess about intent.`;
function taskBlock(tasks) {
  if (tasks.length === 0) return "TASK LIST\n(empty)";
  const lines = tasks.map((t) => {
    const owner = t.owner ? `owner ${t.owner}` : "unclaimed";
    const open = (t.openBlockedBy ?? t.blockedBy).filter(Boolean);
    const blocked = open.length > 0 ? ` \xB7 blocked by ${open.join(", ")}` : "";
    return `- ${t.id} [${t.state}] ${owner}${blocked} \u2014 ${t.subject}`;
  });
  return `TASK LIST
${lines.join("\n")}`;
}
function agentBlock(agent, since) {
  const head = `## ${agent.name} \u2014 ${agent.agentType || "teammate"} \xB7 ${agent.model} \xB7 ${agent.status}`;
  const recent = agent.transcript.filter((l) => l.ts >= since);
  const body = recent.length === 0 ? "(nothing in the window)" : recent.map((l) => `${l.marker} ${l.text}`).join("\n");
  return `${head}
${body}`;
}
function briefPrompt(agents, tasks, now, windowMin = BRIEF_WINDOW_MIN) {
  const since = now - windowMin * 6e4;
  const fixed = `${INSTRUCTIONS}

${taskBlock(tasks)}

TRANSCRIPTS \u2014 the last ${windowMin} minutes
`;
  const budget = Math.max(0, BRIEF_PROMPT_CAP - fixed.length);
  const blocks = [];
  let used = 0;
  for (const agent of agents) {
    const block = agentBlock(agent, since);
    const trimmed = block.length > budget - used ? `${block.slice(0, Math.max(0, budget - used))}\u2026` : block;
    if (trimmed.length === 0) break;
    blocks.push(trimmed);
    used += trimmed.length + 2;
    if (used >= budget) break;
  }
  return `${fixed}${blocks.join("\n\n")}`;
}
function markOf(text, head) {
  const re = new RegExp(`(?:^|\\n)[ \\t]*[*_#>]{0,4}[ \\t]*${head}[*_]{0,2}[ \\t]*[:\\-\\u2014]?[ \\t]*`, "i");
  const m = re.exec(text);
  return m ? { start: m.index, body: m.index + m[0].length } : null;
}
function parseBrief(raw) {
  const text = raw.trim();
  const marks = BRIEF_HEADS.map((head) => ({ head, mark: markOf(text, head) }));
  if (marks.every((m) => m.mark === null)) {
    return BRIEF_HEADS.map((head) => ({ head, text: head === "NOW" ? text : "" }));
  }
  return marks.map(({ head, mark }, i) => {
    if (!mark) return { head, text: "" };
    const next = marks.slice(i + 1).find((m) => m.mark !== null && m.mark.start > mark.start);
    const body = text.slice(mark.body, next?.mark?.start);
    return { head, text: body.trim().replace(/\s+/g, " ") };
  });
}
function taskSignature(tasks) {
  return tasks.map((t) => `${t.id}:${t.state}:${t.owner ?? ""}`).sort().join("|");
}
function briefSignature(agents, tasks) {
  const roster = agents.map((a) => `${a.name}:${a.status}:${a.transcript.filter((l) => l.marker === "!").length}`).sort().join("|");
  return `${taskSignature(tasks)}#${roster}`;
}
function briefHasMaterial(agents, tasks, now, windowMin = BRIEF_WINDOW_MIN) {
  if (tasks.length > 0) return true;
  const since = now - windowMin * 6e4;
  return agents.some((a) => a.transcript.some((l) => l.ts >= since));
}

// src/server/brief.ts
var BRIEF_MODEL = "haiku";
var TIMEOUT_MS = 9e4;
var MIN_GAP_MS = 6e4;
async function runClaude(prompt) {
  const stdout = await new Promise((resolve, reject) => {
    const child = execFile2(
      "claude",
      [
        "-p",
        prompt,
        "--model",
        BRIEF_MODEL,
        "--tools",
        "",
        "--output-format",
        "json",
        // Without it every brief is saved as a session in the folder the console
        // runs from, and fills that folder's picker with one-shot runs.
        "--no-session-persistence"
      ],
      {
        timeout: TIMEOUT_MS,
        maxBuffer: 4 * 1024 * 1024,
        // Measured: extended thinking spends ~445 tokens and 4.4s of API time
        // deliberating over three paragraphs, for no gain in the text. Off, the
        // call drops from 6.8s to 2.4s and from $0.015 to $0.005 warm.
        env: { ...process.env, MAX_THINKING_TOKENS: "0" }
      },
      (err, out) => err ? reject(err) : resolve(out)
    );
    child.stdin?.end();
  });
  const raw = JSON.parse(stdout);
  const text = typeof raw.result === "string" ? raw.result : "";
  if (raw.is_error === true || text === "") throw new Error("claude -p returned no text");
  const num3 = (v) => typeof v === "number" && Number.isFinite(v) ? v : 0;
  return {
    text,
    model: Object.keys(raw.modelUsage ?? {})[0] ?? BRIEF_MODEL,
    // Every class of input token, not the bare `input_tokens`: the CLI's own
    // system prompt arrives as cache traffic, so a run that read 44k reports 10
    // on that field alone — a wrong readout rather than a terse one.
    in: num3(raw.usage?.input_tokens) + num3(raw.usage?.cache_creation_input_tokens) + num3(raw.usage?.cache_read_input_tokens),
    out: num3(raw.usage?.output_tokens),
    costUsd: num3(raw.total_cost_usd)
  };
}
function createBriefs(deps) {
  const run2 = deps.run ?? runClaude;
  const now = deps.now ?? Date.now;
  const minGapMs = deps.minGapMs ?? MIN_GAP_MS;
  let brief;
  let inFlight = null;
  let lastRunAt = 0;
  const generate = (input) => {
    if (inFlight) return inFlight;
    const signature = briefSignature(input.agents, input.tasks);
    const started = now();
    lastRunAt = started;
    brief = {
      model: brief?.model ?? BRIEF_MODEL,
      generatedAt: brief?.generatedAt ?? started,
      inputs: { transcripts: input.agents.length, tasks: input.tasks.length, windowMin: BRIEF_WINDOW_MIN },
      paragraphs: brief?.paragraphs ?? [],
      usage: brief?.usage ?? { in: 0, out: 0, costUsd: 0 },
      pending: true,
      signature: brief?.signature ?? signature
    };
    deps.publish();
    inFlight = (async () => {
      try {
        const out = await run2(briefPrompt(input.agents, input.tasks, started));
        brief = {
          model: out.model,
          generatedAt: now(),
          inputs: { transcripts: input.agents.length, tasks: input.tasks.length, windowMin: BRIEF_WINDOW_MIN },
          paragraphs: parseBrief(out.text),
          usage: { in: out.in, out: out.out, costUsd: out.costUsd },
          pending: false,
          signature
        };
      } catch (err) {
        logError("brief", err);
        brief = {
          ...brief,
          pending: false,
          // The signature rides along in the spread, so it stays the one the
          // paragraphs on screen were written against — a failed run read
          // nothing and must not claim the task list it was asked about.
          error: err.message
        };
      } finally {
        inFlight = null;
        deps.publish();
      }
      return brief;
    })();
    return inFlight;
  };
  return {
    current: () => brief,
    generate,
    observe(input, watched) {
      if (!watched) return;
      if (!brief) {
        if (briefHasMaterial(input.agents, input.tasks, now())) void generate(input);
        return;
      }
      if (brief.pending) return;
      if (brief.signature === briefSignature(input.agents, input.tasks)) return;
      if (now() - lastRunAt < minGapMs) return;
      void generate(input);
    }
  };
}

// src/server/stream.ts
var COALESCE_MS = 250;
var HEARTBEAT_MS2 = 15e3;
function frame(event, state) {
  return `event: ${event}
data: ${JSON.stringify(state)}

`;
}
function createStream(snapshot, coalesceMs = COALESCE_MS) {
  const clients = /* @__PURE__ */ new Map();
  let timer = null;
  let lastFlush = 0;
  let closed = false;
  const flush = () => {
    if (clients.size === 0) return;
    try {
      const payload = frame("state", snapshot());
      for (const res of clients.keys()) res.write(payload);
    } catch (err) {
      logError("stream flush", err);
    }
  };
  const heartbeat = setInterval(() => {
    for (const res of clients.keys()) res.write(": keepalive\n\n");
  }, HEARTBEAT_MS2);
  heartbeat.unref?.();
  return {
    subscribe(res, tag) {
      if (closed) {
        res.end();
        return;
      }
      const first = frame("snapshot", snapshot());
      res.writeHead(200, {
        "content-type": "text/event-stream",
        "cache-control": "no-cache, no-transform",
        connection: "keep-alive",
        "x-accel-buffering": "no"
      });
      res.write(first);
      clients.set(res, tag);
      res.on("close", () => clients.delete(res));
    },
    release(keep) {
      const out = [];
      for (const [res, tag] of clients) {
        if (keep(tag)) continue;
        clients.delete(res);
        out.push({ res, tag });
      }
      return out;
    },
    adopt(res, tag) {
      if (closed) {
        res.end();
        return;
      }
      try {
        res.write(frame("snapshot", snapshot()));
      } catch (err) {
        logError("stream adopt", err);
        res.end();
        return;
      }
      clients.set(res, tag);
      res.on("close", () => clients.delete(res));
    },
    publish() {
      if (closed || timer) return;
      const wait = Math.max(0, coalesceMs - (Date.now() - lastFlush));
      timer = setTimeout(() => {
        timer = null;
        lastFlush = Date.now();
        flush();
      }, wait);
      timer.unref?.();
    },
    close() {
      closed = true;
      if (timer) clearTimeout(timer);
      clearInterval(heartbeat);
      for (const res of clients.keys()) res.end();
      clients.clear();
    },
    get clients() {
      return clients.size;
    }
  };
}

// src/server/http.ts
import http from "node:http";
import { promises as fs6 } from "node:fs";
import path8 from "node:path";
var READ_ONLY_BODY = {
  error: "read-only",
  message: "the console was started with --read-only; control routes are disabled"
};
var NO_BUNDLE_BODY = {
  error: "no build",
  message: "dist/web is missing \u2014 run `npm run build` first"
};
var FORBIDDEN_BODY = {
  error: "forbidden",
  message: "the console only answers same-origin requests from this machine"
};
var UNSUPPORTED_MEDIA_BODY = {
  error: "unsupported media type",
  message: "content-type: application/json is required"
};
var BAD_SEGMENT_BODY = {
  error: "bad request",
  message: "name must match /^[A-Za-z0-9_-]+$/"
};
var DEFAULT_WEB_DIST = path8.join(PLUGIN_DIR, "dist", "web");
var MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2"
};
function contentTypeFor(file) {
  return MIME_TYPES[path8.extname(file).toLowerCase()] ?? "application/octet-stream";
}
async function serveWebBundle(res, webDist, route) {
  const isAsset = route.startsWith("/assets/");
  const target = path8.join(webDist, isAsset ? route : "index.html");
  if (!target.startsWith(path8.join(webDist, path8.sep))) {
    json(res, 404, { error: "not found", message: `no route for GET ${route}` });
    return;
  }
  try {
    const data = await fs6.readFile(target);
    res.writeHead(200, {
      "content-type": contentTypeFor(target),
      "content-length": data.length
    });
    res.end(data);
  } catch {
    if (isAsset) {
      json(res, 404, { error: "not found", message: `no route for GET ${route}` });
    } else {
      json(res, 503, NO_BUNDLE_BODY);
    }
  }
}
var AGENT_ROUTE = /^\/api\/agents\/([^/]+)\/(message|interrupt|stop|respawn)$/;
var PLAN_ROUTE = /^\/api\/plans\/([^/]+)\/(approve|reject)$/;
var PERMIT_ROUTE = /^\/api\/permits\/([^/]+)\/(allow|deny)$/;
var OUTBOX_ROUTE = /^\/api\/outbox\/([^/]+)$/;
var OUTBOX_ACK_ROUTE = /^\/api\/outbox\/([^/]+)\/ack$/;
var WORKFLOW_SCRIPT_ROUTE = /^\/api\/workflow\/([^/]+)\/script$/;
var TEAM_SELECT_ROUTE = /^\/api\/teams\/([^/]+)\/select$/;
var SESSION_SELECT_ROUTE = /^\/api\/select-session\/([^/]+)$/;
var SESSION_BRIEF_ROUTE = /^\/api\/sessions\/([^/]+)\/brief$/;
var SAFE_SEGMENT = /^[A-Za-z0-9_-]+$/;
function decodeSegment(raw) {
  let decoded;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    return null;
  }
  return SAFE_SEGMENT.test(decoded) ? decoded : null;
}
var LOCAL_HOSTS = /* @__PURE__ */ new Set(["127.0.0.1", "localhost", "::1", "[::1]"]);
function isLocalHost(host) {
  if (!host) return false;
  try {
    return LOCAL_HOSTS.has(new URL(`http://${host}`).hostname);
  } catch {
    return false;
  }
}
function isLocalOrigin(origin) {
  if (origin === void 0) return true;
  try {
    return LOCAL_HOSTS.has(new URL(origin).hostname);
  } catch {
    return false;
  }
}
function isJsonBody(contentType) {
  return (contentType ?? "").split(";")[0].trim().toLowerCase() === "application/json";
}
async function readBody(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const raw = Buffer.concat(chunks).toString("utf8");
  if (raw.length === 0) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed !== null && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}
function json(res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, { "content-type": "application/json", "content-length": Buffer.byteLength(payload) });
  res.end(payload);
}
var str4 = (v) => typeof v === "string" ? v : void 0;
var isPlainObject = (v) => typeof v === "object" && v !== null && !Array.isArray(v);
function answersFor(heldInput, rawAnswers) {
  if (!isPlainObject(heldInput) || !Array.isArray(heldInput.questions) || !isPlainObject(rawAnswers)) return void 0;
  const questionTexts = new Set(
    heldInput.questions.map((q) => isPlainObject(q) ? str4(q.question) : void 0).filter((q) => q !== void 0)
  );
  const answers = {};
  for (const [key2, value] of Object.entries(rawAnswers)) {
    if (typeof value === "string" && questionTexts.has(key2)) answers[key2] = value;
  }
  return Object.keys(answers).length > 0 ? answers : void 0;
}
function createHttpHandler(deps) {
  const leadName = deps.leadName ?? "team-lead";
  const webDist = deps.webDist ?? DEFAULT_WEB_DIST;
  const team = () => deps.state().teamName;
  return (req, res) => {
    void (async () => {
      try {
        const method = req.method ?? "GET";
        const url = new URL(req.url ?? "/", "http://127.0.0.1");
        const route = url.pathname;
        if (!isLocalHost(req.headers.host)) {
          json(res, 403, FORBIDDEN_BODY);
          return;
        }
        if (method === "POST") {
          if (!isLocalOrigin(req.headers.origin)) {
            json(res, 403, FORBIDDEN_BODY);
            return;
          }
          if (!isJsonBody(req.headers["content-type"])) {
            json(res, 415, UNSUPPORTED_MEDIA_BODY);
            return;
          }
        }
        if (method === "GET" && route === "/stream") {
          const session = url.searchParams.get("session");
          const target = session && deps.streamFor ? await deps.streamFor(session) : deps.stream;
          if (!target) {
            json(res, 404, { error: "not found", message: `no session ${session}` });
            return;
          }
          target.subscribe(res, session ?? void 0);
          return;
        }
        if (method === "GET" && route === "/health") {
          const s = deps.state();
          json(res, 200, {
            ok: true,
            team: s.teamName,
            agents: s.agents.length,
            version: s.build?.version,
            build: s.build?.kind,
            sha: s.build?.sha,
            watching: s.watching,
            tabs: deps.stream.clients
          });
          return;
        }
        if (method === "GET" && route === "/api/history" && deps.history) {
          const agent = url.searchParams.get("agent") ?? "";
          if (!agent) {
            json(res, 400, { error: "bad request", message: "agent is required" });
            return;
          }
          json(res, 200, { agent, lines: deps.history(agent) });
          return;
        }
        if (method === "GET" && route === "/api/line" && deps.lineText) {
          const agent = url.searchParams.get("agent") ?? "";
          const id = url.searchParams.get("id") ?? "";
          if (!agent || !id) {
            json(res, 400, { error: "bad request", message: "agent and id are required" });
            return;
          }
          const text = deps.lineText(agent, id);
          if (text === void 0) {
            json(res, 404, { error: "not found", message: "no stored record for that line" });
            return;
          }
          json(res, 200, { id, text });
          return;
        }
        if (method === "GET" && route === "/api/plan-task" && deps.planTask) {
          const n = Number(url.searchParams.get("n"));
          if (!Number.isInteger(n) || n < 1) {
            json(res, 400, { error: "bad request", message: "n must be a task number" });
            return;
          }
          const text = deps.planTask(n);
          if (text === void 0) {
            json(res, 404, { error: "not found", message: "no plan, or no such task in it" });
            return;
          }
          json(res, 200, { n, text });
          return;
        }
        if (method === "GET" && deps.workflowScript && WORKFLOW_SCRIPT_ROUTE.test(route)) {
          const runId = decodeSegment(WORKFLOW_SCRIPT_ROUTE.exec(route)[1]);
          if (!runId) {
            json(res, 400, BAD_SEGMENT_BODY);
            return;
          }
          const found = await deps.workflowScript(runId);
          if (!found) {
            json(res, 404, { error: "not found", message: `no source on disk for ${runId}` });
            return;
          }
          json(res, 200, { runId, ...found });
          return;
        }
        if (method === "POST" && (route === "/hook" || route === "/statusline" || route === "/substatus")) {
          const body2 = await readBody(req);
          const gone = new AbortController();
          res.on("close", () => {
            if (!res.writableEnded) gone.abort();
          });
          const out = route === "/hook" ? await deps.hooks.hook(body2, gone.signal) : route === "/statusline" ? await deps.hooks.statusline(body2) : await deps.hooks.substatus(body2);
          deps.stream.publish();
          json(res, out.status, out.body);
          return;
        }
        const outboxMatch = method === "GET" ? OUTBOX_ROUTE.exec(route) : null;
        if (outboxMatch) {
          const session = decodeSegment(outboxMatch[1]);
          if (session === null) {
            json(res, 400, BAD_SEGMENT_BODY);
            return;
          }
          const was = deps.outbox.reachable(session);
          const messages = deps.outbox.take(session).map(({ id, text, ts }) => ({ id, text, ts }));
          if (!was) deps.stream.publish();
          json(res, 200, { messages });
          return;
        }
        if (method === "GET" && !route.startsWith("/api/")) {
          await serveWebBundle(res, webDist, route);
          return;
        }
        if (method !== "POST" || !route.startsWith("/api/")) {
          json(res, 404, { error: "not found", message: `no route for ${method} ${route}` });
          return;
        }
        const selectMatch = TEAM_SELECT_ROUTE.exec(route);
        const sessionMatch = SESSION_SELECT_ROUTE.exec(route);
        const select = selectMatch && deps.selectTeam ? { raw: selectMatch[1], key: "team", run: deps.selectTeam } : sessionMatch && deps.selectSession ? { raw: sessionMatch[1], key: "session", run: deps.selectSession } : null;
        if (select) {
          const name = decodeSegment(select.raw);
          if (name === null) {
            json(res, 400, BAD_SEGMENT_BODY);
            return;
          }
          const out = await select.run(name);
          if (out.ok) {
            json(res, 200, { ok: true, [select.key]: name, changed: out.changed });
          } else if (out.reason === "busy") {
            json(res, 409, { error: "switch in progress", message: out.message });
          } else {
            json(res, 404, { error: "not found", message: out.message });
          }
          return;
        }
        if (deps.readOnly) {
          json(res, 409, READ_ONLY_BODY);
          return;
        }
        const briefMatch = SESSION_BRIEF_ROUTE.exec(route);
        if (briefMatch && deps.generateBrief) {
          const id = decodeSegment(briefMatch[1]);
          if (id === null) {
            json(res, 400, BAD_SEGMENT_BODY);
            return;
          }
          const out = await deps.generateBrief(id);
          if (!out) {
            json(res, 404, { error: "not found", message: `no session ${id} on this console` });
            return;
          }
          json(res, 200, out);
          return;
        }
        if (route === "/api/shutdown") {
          json(res, 200, {});
          setTimeout(() => deps.onShutdown?.(), 50).unref?.();
          return;
        }
        const body = await readBody(req);
        const timestamp = (/* @__PURE__ */ new Date()).toISOString();
        const ackMatch = OUTBOX_ACK_ROUTE.exec(route);
        if (ackMatch) {
          const id = decodeSegment(ackMatch[1]);
          if (id === null) {
            json(res, 400, BAD_SEGMENT_BODY);
            return;
          }
          if (!deps.outbox.ack(id)) {
            json(res, 404, { error: "not found", message: `no queued message ${id}` });
            return;
          }
          json(res, 200, {});
          return;
        }
        const agentMatch = AGENT_ROUTE.exec(route);
        if (agentMatch) {
          const name = decodeSegment(agentMatch[1]);
          if (name === null) {
            json(res, 400, BAD_SEGMENT_BODY);
            return;
          }
          const action = agentMatch[2];
          if (action === "message") {
            const text = str4(body.text);
            if (!text) {
              json(res, 400, { error: "bad request", message: "text is required" });
              return;
            }
            const session = deps.leadSessionId?.();
            if (name === leadName && session && deps.outbox.reachable(session)) {
              const out3 = deps.outbox.send(session, text);
              deps.stream.publish();
              json(res, 200, out3);
              return;
            }
            const out2 = await sendToInbox(team(), name, {
              text,
              summary: str4(body.summary),
              from: name === leadName ? CONSOLE_SENDER : leadName
            });
            deps.stream.publish();
            json(res, 200, out2);
            return;
          }
          if (action === "respawn") {
            const out2 = await sendToInbox(team(), leadName, {
              text: `Teammate ${name} needs respawning. Re-spawn it with the same role and prompt.`,
              summary: `respawn ${name}`,
              from: leadName
            });
            deps.stream.publish();
            json(res, 200, out2);
            return;
          }
          const out = await sendToInbox(team(), name, {
            text: JSON.stringify({ type: "shutdown_request", reason: action, from: leadName, timestamp }),
            summary: `${action} ${name}`,
            from: leadName
          });
          deps.stream.publish();
          json(res, 200, out);
          return;
        }
        const planMatch = PLAN_ROUTE.exec(route);
        if (planMatch) {
          const requestId = decodeSegment(planMatch[1]);
          if (requestId === null) {
            json(res, 400, BAD_SEGMENT_BODY);
            return;
          }
          const approved = planMatch[2] === "approve";
          const card = deps.state().needsYou.find((n) => n.id === requestId);
          if (!card) {
            json(res, 404, { error: "not found", message: `no pending plan ${requestId}` });
            return;
          }
          if (card.kind !== "plan") {
            json(res, 404, {
              error: "not found",
              message: `${requestId} is a ${card.kind} card, not a plan`
            });
            return;
          }
          if (!SAFE_SEGMENT.test(card.agent)) {
            json(res, 400, BAD_SEGMENT_BODY);
            return;
          }
          const out = await sendToInbox(team(), card.agent, {
            text: JSON.stringify({
              type: "plan_approval_response",
              requestId,
              approved,
              feedback: str4(body.feedback),
              timestamp
            }),
            summary: `plan ${approved ? "approved" : "rejected"}`,
            from: leadName
          });
          deps.stream.publish();
          json(res, 200, out);
          return;
        }
        const permitMatch = PERMIT_ROUTE.exec(route);
        if (permitMatch) {
          const id = decodeSegment(permitMatch[1]);
          if (id === null) {
            json(res, 400, BAD_SEGMENT_BODY);
            return;
          }
          const decision = permitMatch[2] === "allow" ? "allow" : "deny";
          let updatedInput;
          if (decision === "allow") {
            const held = deps.permits.list().find((p) => p.id === id);
            const answers = held?.toolName === "AskUserQuestion" ? answersFor(held.input, body.answers) : void 0;
            if (answers) updatedInput = { ...held.input, answers };
          }
          const ok = deps.permits.resolve(id, decision, str4(body.reason), updatedInput);
          if (!ok) {
            json(res, 404, { error: "not found", message: `no held permit ${id}` });
            return;
          }
          deps.stream.publish();
          json(res, 200, {});
          return;
        }
        json(res, 404, { error: "not found", message: `no route for ${method} ${route}` });
      } catch (err) {
        json(res, 500, { error: "server error", message: err.message });
      }
    })();
  };
}
function createBootingServer() {
  return http.createServer((_req, res) => {
    res.writeHead(503, { "content-type": "application/json" });
    res.end("{}");
  });
}
function listen(server, port) {
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => resolve(server.address().port));
  });
}

// src/server/watch.ts
function teamOfSession(teams, drivers, chain) {
  const ids = new Set(chain);
  return teams.filter((t) => ids.has(t.leadSessionId) || ids.has(drivers.get(t.name) ?? "")).sort((a, b) => b.members - a.members)[0];
}
function autoTeam(teams) {
  const live = teams.filter((t) => t.live);
  const real = live.filter((t) => t.members >= 2);
  return [...real.length > 0 ? real : live].sort(
    (a, b) => Number(b.leadAlive) - Number(a.leadAlive) || b.createdAt - a.createdAt
  )[0];
}

// src/server/build-info.ts
import { promises as fs7 } from "node:fs";
import path9 from "node:path";
function isOlderBuild(running, candidate) {
  const a = running.split(".").map(Number);
  const b = candidate.split(".").map(Number);
  for (let i = 0; i < 3; i++) {
    if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) < (b[i] ?? 0);
  }
  return false;
}
function pluginRootOf(entry) {
  const up = path9.resolve(path9.dirname(entry), "..");
  return path9.basename(up) === "dist" ? path9.dirname(up) : path9.resolve(up, "..", "plugin");
}
async function installedVersion(claudeHome) {
  const doc = await readJsonSafe(
    path9.join(claudeHome, "plugins", "installed_plugins.json")
  );
  let newest;
  for (const [key2, installs] of Object.entries(doc?.plugins ?? {})) {
    if (!key2.startsWith("team8@") || !Array.isArray(installs)) continue;
    for (const install of installs) {
      const v = install?.version;
      if (typeof v === "string" && (newest === void 0 || isOlderBuild(newest, v))) newest = v;
    }
  }
  return newest;
}
async function shaOf(repo) {
  try {
    const head = (await fs7.readFile(path9.join(repo, ".git", "HEAD"), "utf8")).trim();
    const ref = /^ref: (.+)$/.exec(head)?.[1];
    const sha = ref ? (await fs7.readFile(path9.join(repo, ".git", ref), "utf8")).trim() : head;
    return /^[0-9a-f]{7,}$/.test(sha) ? sha.slice(0, 7) : void 0;
  } catch {
    return void 0;
  }
}
function withInstalled(info, installed) {
  return {
    ...info,
    installed,
    stale: info.kind === "installed" && installed !== void 0 && isOlderBuild(info.version, installed)
  };
}
async function readBuildInfo(entry, claudeHome) {
  const root = pluginRootOf(entry);
  const manifest = await readJsonSafe(path9.join(root, ".claude-plugin", "plugin.json"));
  const version = typeof manifest?.version === "string" ? manifest.version : "0.0.0";
  const kind = root.startsWith(path9.join(claudeHome, "plugins", "cache") + path9.sep) ? "installed" : "dev";
  const sha = kind === "dev" ? await shaOf(path9.dirname(root)) : void 0;
  return withInstalled({ version, kind, ...sha ? { sha } : {}, stale: false }, await installedVersion(claudeHome));
}

// src/server/console-record.ts
import { promises as fs8 } from "node:fs";
import path10 from "node:path";
function recordPathFor(dbPath, port) {
  return path10.join(path10.dirname(dbPath), `console-${port}.json`);
}
var seq = 0;
async function writeConsoleRecord(file, record) {
  await fs8.mkdir(path10.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${++seq}.tmp`;
  await fs8.writeFile(tmp, JSON.stringify(record));
  await fs8.rename(tmp, file);
}

// src/server/setup.ts
import { promises as fs9 } from "node:fs";
import path11 from "node:path";
import { execFile as execFile3 } from "node:child_process";
import { promisify as promisify2 } from "node:util";
var run = promisify2(execFile3);
var PINNED_CLAUDE_VERSION = "2.1.231";
var HOOK_TIMEOUT_SECONDS = 5;
var PERMISSION_HOOK_TIMEOUT_SECONDS = DEFAULT_PERMISSION_TIMEOUT_MS / 1e3;
var LAUNCH_HOOK_TIMEOUT_SECONDS = 5;
var TASK_GATE_SCRIPT = path11.join(PLUGIN_DIR, "bin", "task-gate.sh");
var AGENT_GATE_SCRIPT = path11.join(PLUGIN_DIR, "bin", "agent-gate.sh");
var INBOX_DELIVER_SCRIPT = path11.join(PLUGIN_DIR, "dist", "hooks", "inbox-deliver.js");
var BACKUP_FILE = "team8.backup.json";
var SUBAGENT_PROMPT_CACHE_TTL = "1h";
var MODEL_FORCE_WARNING = "CLAUDE_CODE_SUBAGENT_MODEL_FORCE=1 overrides every per-task model team8 assigns";
var AGENT_ENV_VARS = [
  "CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS",
  "CLAUDE_CODE_ENABLE_TODO_TOOLS"
];
var HOOK_EVENTS = [
  "PreToolUse",
  "PostToolUse",
  "PermissionRequest",
  "UserPromptSubmit",
  "Notification",
  "Stop",
  "SubagentStop",
  "SessionStart",
  "SessionEnd",
  "PreCompact"
];
var MATCHER_EVENTS = /* @__PURE__ */ new Set(["PreToolUse", "PostToolUse", "PermissionRequest"]);
var CONSOLE_HOOK_URL = /^http:\/\/127\.0\.0\.1:\d+\/hook$/;
var CONSOLE_HOOK_COMMAND_URL = /http:\/\/127\.0\.0\.1:\d+\/hook\b/;
function post(port, route) {
  return `curl -sS -m 2 -X POST -H 'content-type: application/json' --data-binary @- http://127.0.0.1:${port}/${route} >/dev/null 2>&1; printf ''`;
}
function observe(port, timeoutSeconds) {
  return `curl -sS -m ${timeoutSeconds} -X POST -H 'content-type: application/json' --data-binary @- http://127.0.0.1:${port}/hook 2>/dev/null || OCTO_PORT=${port} '${RESTART_SCRIPT}'; exit 0`;
}
function inboxDeliverCommand(scriptPath) {
  return `input=$(cat); id=\${input%%'"tool_input":'*}; id=\${id#*'"agent_id":"'}; id=\${id%%'"'*}; case "$id" in *@*|*-*) printf '%s' "$input" | node '${scriptPath}' 2>/dev/null;; esac; exit 0`;
}
function hookBlock(port) {
  const hooks = {};
  for (const event of HOOK_EVENTS) {
    const timeout = event === "PermissionRequest" ? PERMISSION_HOOK_TIMEOUT_SECONDS : HOOK_TIMEOUT_SECONDS;
    const command = observe(port, timeout);
    const entry = {
      hooks: [{ type: "command", command, timeout }]
    };
    if (MATCHER_EVENTS.has(event)) entry.matcher = "*";
    hooks[event] = [entry];
  }
  const launcher = {
    matcher: "Agent",
    hooks: [
      {
        type: "command",
        // The launcher defaults OCTO_PORT to 4823, so `setup --port 5000`
        // used to write hooks pointing at 5000 while the launcher started
        // the server on 4823. Carry the port across the language boundary.
        command: `OCTO_PORT=${port} '${LAUNCH_SCRIPT}'`,
        timeout: LAUNCH_HOOK_TIMEOUT_SECONDS
      }
    ]
  };
  const workflowLauncher = { ...launcher, matcher: "Workflow" };
  const taskGate = {
    matcher: "TaskCreate|TaskUpdate",
    hooks: [{ type: "command", command: `'${TASK_GATE_SCRIPT}'`, timeout: HOOK_TIMEOUT_SECONDS }]
  };
  const agentGate = {
    matcher: "Agent",
    hooks: [{ type: "command", command: `'${AGENT_GATE_SCRIPT}'`, timeout: HOOK_TIMEOUT_SECONDS }]
  };
  hooks.PreToolUse = [...hooks.PreToolUse ?? [], launcher, workflowLauncher, taskGate, agentGate];
  const inboxDeliver = {
    hooks: [{ type: "command", command: inboxDeliverCommand(INBOX_DELIVER_SCRIPT), timeout: HOOK_TIMEOUT_SECONDS }],
    matcher: "*"
  };
  hooks.PostToolUse = [...hooks.PostToolUse ?? [], inboxDeliver, { ...launcher }, { ...workflowLauncher }];
  hooks.SessionStart[0].hooks.push({
    type: "command",
    command: `'${HINT_SCRIPT}'`,
    timeout: LAUNCH_HOOK_TIMEOUT_SECONDS
  });
  return {
    hooks,
    statusLine: { type: "command", command: post(port, "statusline"), refreshInterval: 5 },
    subagentStatusLine: { type: "command", command: post(port, "substatus") },
    env: Object.fromEntries(AGENT_ENV_VARS.map((name) => [name, "1"]))
  };
}
function isConsoleEntry(entry) {
  const hooks = entry?.hooks;
  if (!Array.isArray(hooks)) return false;
  return hooks.some(
    (h) => h?.type === "http" && typeof h.url === "string" && CONSOLE_HOOK_URL.test(h.url) || h?.type === "command" && typeof h.command === "string" && (h.command.includes("console-launch.sh") || h.command.includes("task-gate.sh") || h.command.includes("agent-gate.sh") || // The two gates earlier versions wrote, so an upgrade strips them.
    h.command.includes("task-created.sh") || h.command.includes("task-completed.sh") || h.command.includes("inbox-deliver.js") || CONSOLE_HOOK_COMMAND_URL.test(h.command))
  );
}
function isConsoleStatusLine(value, route) {
  const command = value?.command;
  return typeof command === "string" && command.includes(`127.0.0.1:`) && command.includes(`/${route}`);
}
function mergeHookBlock(settings, port) {
  const block = hookBlock(port);
  const existing = settings.hooks ?? {};
  const hooks = {};
  for (const [event, entries] of Object.entries(existing)) {
    const kept = (Array.isArray(entries) ? entries : []).filter((e) => !isConsoleEntry(e));
    if (kept.length > 0 || !["TaskCreated", "TaskCompleted"].includes(event)) hooks[event] = kept;
  }
  for (const event of HOOK_EVENTS) {
    hooks[event] = [...hooks[event] ?? [], ...block.hooks[event]];
  }
  return {
    ...settings,
    hooks,
    statusLine: keptStatusLine(settings.statusLine, block.statusLine, "statusline"),
    subagentStatusLine: keptStatusLine(settings.subagentStatusLine, block.subagentStatusLine, "substatus"),
    env: { ...settings.env ?? {}, ...block.env }
  };
}
function keptStatusLine(existing, ours, route) {
  if (existing === void 0 || isConsoleStatusLine(existing, route)) return ours;
  return existing;
}
function removeHookBlock(settings) {
  const out = { ...settings };
  const existing = settings.hooks;
  if (existing) {
    const hooks = {};
    for (const [event, entries] of Object.entries(existing)) {
      const kept = (Array.isArray(entries) ? entries : []).filter((e) => !isConsoleEntry(e));
      if (kept.length > 0) hooks[event] = kept;
    }
    if (Object.keys(hooks).length > 0) out.hooks = hooks;
    else delete out.hooks;
  }
  if (isConsoleStatusLine(out.statusLine, "statusline")) delete out.statusLine;
  if (isConsoleStatusLine(out.subagentStatusLine, "substatus")) delete out.subagentStatusLine;
  if (out.subagentPromptCacheTtl === SUBAGENT_PROMPT_CACHE_TTL) delete out.subagentPromptCacheTtl;
  const env = settings.env;
  if (env) {
    const kept = Object.fromEntries(
      Object.entries(env).filter(([key2, value]) => !(AGENT_ENV_VARS.includes(key2) && value === "1"))
    );
    if (Object.keys(kept).length > 0) out.env = kept;
    else delete out.env;
  }
  return out;
}
function checkClaudeVersion(raw) {
  const version = raw ? /(\d+\.\d+\.\d+)/.exec(raw)?.[1] : void 0;
  if (!version) {
    return {
      ok: false,
      message: `could not read \`claude --version\`; the console needs ${PINNED_CLAUDE_VERSION} or newer`
    };
  }
  if (!isOlderBuild(version, PINNED_CLAUDE_VERSION)) {
    return { ok: true, message: `claude ${version} is at or above ${PINNED_CLAUDE_VERSION}` };
  }
  return {
    ok: false,
    message: `claude ${version} is older than ${PINNED_CLAUDE_VERSION}; the control plane writes internal protocols and may be wrong`
  };
}
async function readClaudeVersion() {
  try {
    const { stdout } = await run("claude", ["--version"], { timeout: 5e3 });
    return stdout.trim();
  } catch {
    return null;
  }
}
function envBackup(settings) {
  const env = settings.env ?? {};
  return Object.fromEntries(
    AGENT_ENV_VARS.map((name) => [name, typeof env[name] === "string" ? env[name] : null])
  );
}
function backupPathFor(settingsPath) {
  return path11.join(path11.dirname(settingsPath), BACKUP_FILE);
}
async function runSetup(opts) {
  const block = hookBlock(opts.port);
  const lines = [];
  if (!opts.uninstall) {
    lines.push(`This block goes into ${opts.settingsPath}:`, "", JSON.stringify(block, null, 2), "");
  } else {
    lines.push(
      `This removes the console's hooks and its own status lines from ${opts.settingsPath},`,
      `and puts ${AGENT_ENV_VARS.join(" and ")} back the way you had them.`,
      ""
    );
  }
  let current = {};
  try {
    current = JSON.parse(await fs9.readFile(opts.settingsPath, "utf8"));
  } catch {
    current = {};
  }
  const settingsEnv = current.env;
  if (process.env.CLAUDE_CODE_SUBAGENT_MODEL_FORCE === "1" || settingsEnv?.CLAUDE_CODE_SUBAGENT_MODEL_FORCE === "1") {
    lines.push(MODEL_FORCE_WARNING, "");
  }
  if (!opts.confirm) {
    lines.push("nothing was written \u2014 re-run with --yes to apply.");
    return lines.join("\n");
  }
  const next = opts.uninstall ? removeHookBlock(current) : mergeHookBlock(current, opts.port);
  await fs9.mkdir(path11.dirname(opts.settingsPath), { recursive: true });
  const backupPath = backupPathFor(opts.settingsPath);
  const saved = await readJsonSafe(backupPath);
  if (opts.uninstall) {
    if (saved?.env) {
      const env = { ...next.env ?? {} };
      for (const [name, value] of Object.entries(saved.env)) {
        if (typeof value === "string") env[name] = value;
      }
      if (Object.keys(env).length > 0) next.env = env;
      else delete next.env;
      lines.push(`put ${AGENT_ENV_VARS.join(" and ")} back the way you had them.`);
    }
    if (typeof saved?.subagentPromptCacheTtl === "string") {
      next.subagentPromptCacheTtl = saved.subagentPromptCacheTtl;
      lines.push("put your prompt-cache TTL back the way you had it.");
    }
    await fs9.rm(backupPath, { force: true });
  } else {
    if (saved === null) {
      await atomicWrite(
        backupPath,
        `${JSON.stringify(
          { env: envBackup(current) },
          null,
          2
        )}
`
      );
    }
    if (current.statusLine && !isConsoleStatusLine(current.statusLine, "statusline")) {
      lines.push("left your own status line alone \u2014 no rate-limit gauge or lead cost readout.");
    }
    lines.push(`${AGENT_ENV_VARS.join(" and ")} are on \u2014 restart Claude Code for the task tools to load.`);
  }
  await atomicWrite(opts.settingsPath, `${JSON.stringify(next, null, 2)}
`);
  lines.push(opts.uninstall ? "removed." : "written.");
  return lines.join("\n");
}

// src/server/measure/cli.ts
import { execFile as execFile4 } from "node:child_process";
import { promisify as promisify3 } from "node:util";

// src/server/measure/load.ts
import { promises as fs10 } from "node:fs";
import path12 from "node:path";

// src/server/measure/classify.ts
var BASH_RULES = [
  ["expensive check", /npm run package|electron-builder|codesign|lsregister|hdiutil|notarytool|xcodebuild\s+(archive|-exportArchive)|docker build|pkgbuild|productbuild/],
  ["build", /electron-vite build|vite build|esbuild|webpack|npm run build\b|cargo build|go build|tsc -b\b|xcodebuild\b/],
  ["app launch", /remote-debugging|screencapture|osascript|open -[an]\b|\.app\/Contents\/MacOS\/|playwright|puppeteer|npx electron\b/],
  ["tests", /vitest|\bjest\b|pytest|mocha|npm (run )?test\b|go test|cargo test/],
  ["typecheck", /typecheck|tsc --noEmit|\bmypy\b|pyright/],
  ["sleep/poll", /(^|[;&|(\s])sleep \d|\buntil\b.*\bsleep\b|\bwhile\b.*\bsleep\b/],
  ["git/gh", /^\s*(cd [^;&]+(&&|;)\s*)?(\w+=\S+\s+)*(git|gh)\b/],
  ["files", /^\s*(cd [^;&]+(&&|;)\s*)?(cat|sed|grep|rg|find|ls|head|tail|wc|awk|jq|diff|stat|du|tree|sort|uniq|cut|echo|printf)\b/]
];
var TOOL_CATEGORY = {
  Read: "files",
  Edit: "files",
  Write: "files",
  MultiEdit: "files",
  NotebookEdit: "files",
  Grep: "files",
  Glob: "files",
  TaskGet: "task tools",
  TaskUpdate: "task tools",
  TaskList: "task tools",
  TaskCreate: "task tools",
  TodoWrite: "task tools",
  SendMessage: "messaging",
  Monitor: "sleep/poll",
  BashOutput: "sleep/poll",
  TaskOutput: "sleep/poll",
  KillShell: "sleep/poll",
  TaskStop: "sleep/poll",
  Agent: "subagent",
  Task: "subagent"
};
function classifyTool(name, input) {
  if (name !== "Bash") return TOOL_CATEGORY[name] ?? "other";
  const command = input?.command;
  if (typeof command !== "string") return "other";
  for (const [category, rule] of BASH_RULES) if (rule.test(command)) return category;
  return "other";
}

// src/server/measure/trace.ts
var BACKGROUND_ID = /running in background with ID: (\w+)/;
var BACKGROUND_POLL = /tasks\/(\w+)\.output/;
var CREATED_TASK = /Task #(\d+) created/;
var NOT_A_MESSAGE = /^<(system-reminder|local-command|command-)/;
var str5 = (v) => typeof v === "string" ? v : void 0;
function textOf2(content) {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content.map((b) => b?.type === "text" ? b.text ?? "" : b?.type === "tool_result" ? textOf2(b.content) : "").join("\n");
}
function readTrace(name, role, lines) {
  const records = lines.map(parseLine).filter((r) => r !== null);
  const trace = { name, role, firstAt: Infinity, lastAt: -Infinity, calls: [], tools: [], incoming: [], sends: [], taskEvents: [], costUsd: 0 };
  const callsById = /* @__PURE__ */ new Map();
  const tools = /* @__PURE__ */ new Map();
  const background = /* @__PURE__ */ new Map();
  const creates = /* @__PURE__ */ new Set();
  let lastUserAt = -Infinity;
  records.forEach((r, i) => {
    const at = r.timestamp ? Date.parse(r.timestamp) : NaN;
    if (Number.isNaN(at)) return;
    trace.firstAt = Math.min(trace.firstAt, at);
    trace.lastAt = Math.max(trace.lastAt, at);
    if (r.type === "attachment") {
      const a = r.attachment;
      if (a?.type !== "hook_additional_context") return;
      for (const text2 of Array.isArray(a.content) ? a.content : [a.content]) {
        if (typeof text2 !== "string") continue;
        for (const f of parseTeammateFrames(text2, at, name)) {
          trace.incoming.push({ at, kind: f.protocol?.type === "idle_notification" ? "idle" : "message", from: f.from, text: f.text });
        }
      }
      return;
    }
    if (r.type === "assistant") {
      const m = r.message ?? {};
      if (m.model === "<synthetic>") return;
      const id = m.id ?? r.requestId ?? `line:${i}`;
      let call = callsById.get(id);
      if (!call) {
        const previous = trace.calls[trace.calls.length - 1];
        const requestedAt = Math.max(lastUserAt, previous?.lastAt ?? -Infinity);
        call = { id, model: m.model ?? "unknown", effort: r.effort, requestedAt: Number.isFinite(requestedAt) ? requestedAt : at, firstAt: at, lastAt: at, outputTokens: 0, toolIds: [] };
        callsById.set(id, call);
        trace.calls.push(call);
      }
      call.lastAt = Math.max(call.lastAt, at);
      call.outputTokens = Math.max(call.outputTokens, m.usage?.output_tokens ?? 0);
      if (m.stop_reason) call.stopReason = m.stop_reason;
      for (const b of Array.isArray(m.content) ? m.content : []) {
        if (b?.type !== "tool_use" || !b.id || !b.name) continue;
        const input = b.input ?? {};
        const command = str5(input.command);
        const polled = command ? BACKGROUND_POLL.exec(command)?.[1] : void 0;
        const category = polled && background.get(polled) || classifyTool(b.name, input);
        tools.set(b.id, { id: b.id, name: b.name, category, command, startAt: at, endAt: at, unfinished: true });
        call.toolIds.push(b.id);
        if (b.name === "SendMessage" && typeof input.to === "string") {
          trace.sends.push({ at, from: name, to: input.to, text: typeof input.message === "string" ? input.message : JSON.stringify(input.message ?? "") });
        }
        if (b.name === "TaskUpdate" && input.taskId != null) {
          trace.taskEvents.push({
            at,
            by: name,
            taskId: String(input.taskId),
            status: str5(input.status),
            owner: str5(input.owner),
            addBlockedBy: Array.isArray(input.addBlockedBy) ? input.addBlockedBy.map(String) : void 0
          });
        }
        if (b.name === "TaskCreate") creates.add(b.id);
      }
      return;
    }
    if (r.type !== "user") return;
    lastUserAt = at;
    const content = r.message?.content;
    const results = (Array.isArray(content) ? content : []).filter((b) => b?.type === "tool_result");
    for (const b of results) {
      const span = b.tool_use_id ? tools.get(b.tool_use_id) : void 0;
      if (!span || !span.unfinished) continue;
      span.endAt = at;
      span.unfinished = false;
      const output = textOf2(b.content);
      const backgroundId = BACKGROUND_ID.exec(output)?.[1];
      if (backgroundId) background.set(backgroundId, span.category);
      if (creates.delete(span.id)) {
        const taskId = CREATED_TASK.exec(output)?.[1];
        if (taskId) trace.taskEvents.push({ at, by: name, taskId, status: "pending" });
      }
    }
    if (results.length || r.isMeta) return;
    const text = textOf2(content);
    if (!text.trim() || NOT_A_MESSAGE.test(text.trim())) return;
    const frames = parseTeammateFrames(text, at, name);
    if (frames.length) {
      for (const f of frames) trace.incoming.push({ at, kind: f.protocol?.type === "idle_notification" ? "idle" : "message", from: f.from, text: f.text });
    } else {
      trace.incoming.push({ at, kind: text.includes("<task-notification") ? "task-notification" : "user", text });
    }
  });
  trace.tools = [...tools.values()];
  trace.costUsd = totalCost(usageRecordsOf(records.map(recordOf)));
  if (!Number.isFinite(trace.firstAt)) trace.firstAt = trace.lastAt = 0;
  return trace;
}

// src/server/measure/load.ts
var SUBAGENT_FILE2 = /^agent-a(.+)-[0-9a-f]{16}\.jsonl$/;
var roleOf2 = (type) => /executor/.test(type) ? "executor" : /reviewer/.test(type) ? "reviewer" : "other";
function rolesFromLead(lines) {
  const roles = /* @__PURE__ */ new Map();
  for (const line of lines) {
    const r = parseLine(line);
    const content = r?.type === "assistant" ? r.message?.content : void 0;
    if (!Array.isArray(content)) continue;
    for (const b of content) {
      if (b?.type !== "tool_use" || b.name !== "Agent" || typeof b.input?.name !== "string") continue;
      roles.set(b.input.name, roleOf2(typeof b.input.subagent_type === "string" ? b.input.subagent_type : ""));
    }
  }
  return roles;
}
async function readLines(file) {
  return (await fs10.readFile(file, "utf8")).split("\n");
}
async function firstTimestamp(file) {
  for (const line of await readLines(file)) {
    const at = Date.parse(parseLine(line)?.timestamp ?? "");
    if (!Number.isNaN(at)) return at;
  }
  return Infinity;
}
var HEAD_BYTES2 = 256 * 1024;
async function teamsLedBy(claudeHome, sessionId) {
  const names = /* @__PURE__ */ new Set([`session-${sessionId.slice(0, 8)}`]);
  const teams = path12.join(claudeHome, "teams");
  let dirs = [];
  try {
    dirs = await fs10.readdir(teams);
  } catch {
  }
  for (const dir of dirs) {
    try {
      const roster = JSON.parse(await fs10.readFile(path12.join(teams, dir, "config.json"), "utf8"));
      if (roster.leadSessionId === sessionId) names.add(dir);
    } catch {
    }
  }
  return names;
}
async function paneTeammate(file, teams) {
  const fh = await fs10.open(file, "r");
  try {
    const head = Buffer.alloc(HEAD_BYTES2);
    const { bytesRead } = await fh.read(head, 0, HEAD_BYTES2, 0);
    for (const line of head.toString("utf8", 0, bytesRead).split("\n")) {
      let r;
      try {
        r = JSON.parse(line);
      } catch {
        continue;
      }
      if (typeof r?.teamName !== "string") continue;
      return teams.has(r.teamName) && typeof r.agentName === "string" ? r.agentName : null;
    }
  } finally {
    await fh.close();
  }
  return null;
}
async function findSession(claudeHome, sessionId) {
  const projects = path12.join(claudeHome, "projects");
  let dirs;
  try {
    dirs = await fs10.readdir(projects);
  } catch {
    return null;
  }
  for (const dir of dirs) {
    const lead = path12.join(projects, dir, `${sessionId}.jsonl`);
    try {
      await fs10.access(lead);
    } catch {
      continue;
    }
    const roles = rolesFromLead(await readLines(lead));
    const subdir = path12.join(projects, dir, sessionId, "subagents");
    let files = [];
    try {
      files = (await fs10.readdir(subdir)).filter((f) => f.endsWith(".jsonl")).sort();
    } catch {
    }
    const found = [];
    for (const file of files) {
      let name = SUBAGENT_FILE2.exec(file)?.[1] ?? file.replace(/\.jsonl$/, "");
      let agentType = "";
      try {
        const meta = JSON.parse(await fs10.readFile(path12.join(subdir, file.replace(/\.jsonl$/, ".meta.json")), "utf8"));
        if (typeof meta.name === "string") name = meta.name;
        if (typeof meta.agentType === "string") agentType = meta.agentType;
      } catch {
      }
      found.push({ name, agentType, path: path12.join(subdir, file) });
    }
    const teams = await teamsLedBy(claudeHome, sessionId);
    for (const file of (await fs10.readdir(path12.join(projects, dir))).sort()) {
      const sibling = path12.join(projects, dir, file);
      if (!file.endsWith(".jsonl") || sibling === lead) continue;
      const name = await paneTeammate(sibling, teams);
      if (name) found.push({ name, agentType: "", path: sibling });
    }
    const firstAt = /* @__PURE__ */ new Map();
    for (const f of found) firstAt.set(f.path, await firstTimestamp(f.path));
    found.sort((a, b) => firstAt.get(a.path) - firstAt.get(b.path) || 0);
    const seen = /* @__PURE__ */ new Map();
    const agents = [];
    for (const f of found) {
      const role = roles.get(f.name) ?? roleOf2(f.agentType);
      const n = (seen.get(f.name) ?? 0) + 1;
      seen.set(f.name, n);
      agents.push({ name: n > 1 ? `${f.name}#${n}` : f.name, role, path: f.path });
    }
    return { sessionId, lead, agents };
  }
  return null;
}
async function withoutCopiedHistory(lead, lines) {
  const ids = lines.map((l) => parseLine(l)?.uuid);
  const uuids = ids.filter((u) => !!u);
  if (!uuids.length) return lines;
  const dir = path12.dirname(lead);
  const copied = /* @__PURE__ */ new Set();
  for (const file of await fs10.readdir(dir)) {
    const sibling = path12.join(dir, file);
    if (!file.endsWith(".jsonl") || sibling === lead) continue;
    const bytes = await fs10.readFile(sibling);
    if (!bytes.includes(uuids[0])) continue;
    const theirs = new Set(bytes.toString("utf8").split("\n").map((l) => parseLine(l)?.uuid));
    const own = uuids.findIndex((u) => !theirs.has(u));
    if (own <= 0 || uuids.slice(own).some((u) => theirs.has(u))) continue;
    for (const u of uuids.slice(0, own)) copied.add(u);
  }
  return lines.filter((_, i) => !copied.has(ids[i] ?? ""));
}
async function loadTraces(files) {
  const traces = [readTrace("team-lead", "lead", await withoutCopiedHistory(files.lead, await readLines(files.lead)))];
  for (const a of files.agents) traces.push(readTrace(a.name, a.role, await readLines(a.path)));
  return traces;
}

// src/server/measure/lag.ts
var LEAD_ALIASES = /* @__PURE__ */ new Set(["team-lead", "lead", "main"]);
var bare = (n) => n.replace(/#\d+$/, "");
var key = (text) => text.replace(/\W+/g, "").slice(0, 40);
function percentile(sorted, p) {
  if (!sorted.length) return 0;
  return sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))];
}
function messageLags(traces) {
  const lags = [];
  const consumed = /* @__PURE__ */ new Set();
  for (const t of traces) {
    for (const send of t.sends) {
      const to = LEAD_ALIASES.has(send.to) ? "team-lead" : send.to;
      const from = bare(send.from);
      const want = key(send.text);
      let seen;
      for (const candidate of traces) {
        if (bare(candidate.name) !== to) continue;
        const match = candidate.incoming.find((m) => !consumed.has(m) && m.from === from && m.at >= send.at - 2e3 && key(m.text) === want);
        if (match && (!seen || match.at < seen.at)) seen = match;
      }
      if (seen) consumed.add(seen);
      lags.push({ from, to, sentAt: send.at, seenAt: seen?.at, lagMs: seen ? Math.max(0, seen.at - send.at) : void 0, text: send.text });
    }
  }
  return lags;
}
function summarizeLags(lags) {
  const ms = lags.flatMap((l) => l.lagMs === void 0 ? [] : [l.lagMs]).sort((a, b) => a - b);
  return {
    sent: lags.length,
    delivered: ms.length,
    medianMs: percentile(ms, 0.5),
    p90Ms: percentile(ms, 0.9),
    maxMs: ms[ms.length - 1] ?? 0,
    over5Min: ms.filter((m) => m > 3e5).length
  };
}

// src/server/measure/sweep.ts
function lastEndedBy(callsByEnd, t) {
  let found;
  for (const c of callsByEnd) {
    if (c.lastAt > t) break;
    found = c;
  }
  return found;
}
function attribute(trace, sleeps, window) {
  const from = Math.max(trace.firstAt, window?.startAt ?? -Infinity);
  const to = Math.min(trace.lastAt, window?.endAt ?? Infinity);
  const calls = trace.calls.filter((c) => c.lastAt >= c.requestedAt);
  const spans = [
    ...sleeps.map((s) => ({ startAt: s.startAt, endAt: s.endAt, owner: "asleep" })),
    ...calls.map((c) => ({ startAt: c.requestedAt, endAt: c.lastAt, owner: "model" })),
    ...trace.tools.filter((t) => t.endAt > t.startAt).map((t) => ({ startAt: t.startAt, endAt: t.endAt, owner: t.category }))
  ].filter((s) => s.endAt > from && s.startAt < to);
  const bounds = [.../* @__PURE__ */ new Set([from, to, ...spans.flatMap((s) => [s.startAt, s.endAt])])].filter((b) => b >= from && b <= to).sort((a, b) => a - b);
  const callsByEnd = [...calls].sort((a, b) => a.lastAt - b.lastAt);
  const byOwner = {};
  const segments = [];
  for (let k = 0; k + 1 < bounds.length; k++) {
    const s = bounds[k];
    const e = bounds[k + 1];
    const live = spans.filter((x) => x.startAt <= s && x.endAt > s);
    let owner;
    if (live.some((x) => x.owner === "asleep")) owner = "asleep";
    else if (live.some((x) => x.owner === "model")) owner = "model";
    else if (live.length) owner = live.reduce((a, b) => b.startAt < a.startAt || b.startAt === a.startAt && b.endAt < a.endAt ? b : a).owner;
    else {
      const last = lastEndedBy(callsByEnd, s);
      owner = !last || last.stopReason === "end_turn" || last.toolIds.length === 0 ? "idle" : "gap";
    }
    byOwner[owner] = (byOwner[owner] ?? 0) + (e - s);
    const previous = segments[segments.length - 1];
    if (previous && previous.owner === owner && previous.endAt === s) previous.endAt = e;
    else segments.push({ startAt: s, endAt: e, owner });
  }
  return { byOwner, segments };
}

// src/server/measure/tasks.ts
var TRACK_CLEAR = /track is clear|track's clear/i;
function reviewTails(traces) {
  const tails = [];
  for (const lead of traces.filter((t) => t.role === "lead")) {
    for (const send of lead.sends) {
      if (!TRACK_CLEAR.test(send.text)) continue;
      const executor = bare(send.to);
      const completed = traces.filter((t) => bare(t.name) === executor).flatMap((t) => t.taskEvents).filter((e) => e.status === "completed" && e.at <= send.at).map((e) => e.at);
      if (!completed.length) continue;
      const lastCompletedAt = Math.max(...completed);
      tails.push({ executor, lastCompletedAt, clearedAt: send.at, tailMs: send.at - lastCompletedAt });
    }
  }
  return tails;
}
function currentGeneration(gens, t) {
  let found;
  for (const g of gens ?? []) {
    if (g.createdAt > t) break;
    found = g;
  }
  return found;
}
function idleWithWork(traces, attributions) {
  const generations = /* @__PURE__ */ new Map();
  for (const e of traces.flatMap((t) => t.taskEvents).sort((a, b) => a.at - b.at)) {
    if (e.status === "pending") {
      const gens = generations.get(e.taskId) ?? [];
      gens.push({ createdAt: e.at, blockers: [] });
      generations.set(e.taskId, gens);
    }
    if (e.addBlockedBy) currentGeneration(generations.get(e.taskId), e.at)?.blockers.push(...e.addBlockedBy);
    if (e.status === "completed") {
      const gen = currentGeneration(generations.get(e.taskId), e.at);
      if (gen && gen.completedAt === void 0) gen.completedAt = e.at;
    }
  }
  const readyAt = (taskId, t, claimedAt) => {
    const gen = currentGeneration(generations.get(taskId), t);
    if (!gen || gen !== currentGeneration(generations.get(taskId), claimedAt)) return false;
    return gen.blockers.every((b) => {
      const blockerGen = currentGeneration(generations.get(b), t);
      return blockerGen?.completedAt !== void 0 && blockerGen.completedAt <= t;
    });
  };
  const out = [];
  for (const trace of traces.filter((t) => t.role === "executor")) {
    const idle = (attributions.get(trace.name)?.segments ?? []).filter((s) => s.owner === "idle");
    const counted = /* @__PURE__ */ new Set();
    for (const claim of trace.taskEvents.filter((e) => e.status === "in_progress")) {
      const before = idle.filter((s) => s.endAt <= claim.at).pop();
      if (!before || counted.has(before) || !readyAt(claim.taskId, before.startAt, claim.at)) continue;
      counted.add(before);
      out.push({ executor: trace.name, taskId: claim.taskId, idleFrom: before.startAt, idleTo: before.endAt, claimedAt: claim.at, ms: before.endAt - before.startAt });
    }
  }
  return out;
}

// src/server/measure/report.ts
var overlaps = (a, b) => a.startAt < b.endAt && b.startAt < a.endAt;
var mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
function buildReport(sessionId, traces, sleeps, since) {
  const from = since ?? -Infinity;
  const window = since === void 0 ? void 0 : { startAt: since, endAt: Infinity };
  const live = traces.filter((t) => t.lastAt >= from);
  const attributions = new Map(live.map((t) => [t.name, attribute(t, sleeps, window)]));
  const agents = live.map((t) => {
    const firstAt = Math.max(t.firstAt, from);
    return {
      name: t.name,
      role: t.role,
      firstAt,
      lastAt: t.lastAt,
      wallMs: t.lastAt - firstAt,
      byOwner: attributions.get(t.name).byOwner,
      calls: t.calls.filter((c) => c.requestedAt >= from).length,
      costUsd: t.costUsd
      // the whole transcript: usage isn't kept per call
    };
  });
  const groups = /* @__PURE__ */ new Map();
  for (const c of live.flatMap((t) => t.calls)) {
    if (c.requestedAt < from || c.lastAt < c.requestedAt || sleeps.some((s) => overlaps(s, { startAt: c.requestedAt, endAt: c.lastAt }))) continue;
    const effort = c.effort ?? "unknown";
    const group = groups.get(`${c.model}|${effort}`) ?? { model: c.model, effort, ms: [], out: [] };
    group.ms.push(c.lastAt - c.requestedAt);
    group.out.push(c.outputTokens);
    groups.set(`${c.model}|${effort}`, group);
  }
  const efforts = [...groups.values()].map((g) => {
    const ms = [...g.ms].sort((a, b) => a - b);
    return { model: g.model, effort: g.effort, calls: ms.length, medianMs: percentile(ms, 0.5), p90Ms: percentile(ms, 0.9), meanMs: mean(ms), meanOutputTokens: mean(g.out) };
  }).sort((a, b) => b.calls - a.calls);
  const lags = messageLags(live).filter((l) => l.sentAt >= from);
  const span = { startAt: Math.min(...agents.map((a) => a.firstAt)), endAt: Math.max(...agents.map((a) => a.lastAt)) };
  return {
    sessionId,
    since,
    agents,
    efforts,
    lags: summarizeLags(lags),
    slowestLags: lags.filter((l) => l.lagMs !== void 0).sort((a, b) => b.lagMs - a.lagMs).slice(0, 5),
    tails: reviewTails(live).filter((t) => t.clearedAt >= from),
    idleWithWork: idleWithWork(live, attributions).filter((x) => x.claimedAt >= from),
    asleepMs: sleeps.reduce((sum, s) => sum + Math.max(0, Math.min(s.endAt, span.endAt) - Math.max(s.startAt, span.startAt)), 0)
  };
}
var min = (ms) => (ms / 6e4).toFixed(1);
var sec = (ms) => (ms / 1e3).toFixed(1);
var clock = (t) => new Date(t).toTimeString().slice(0, 5);
var NOT_TOOLS = /* @__PURE__ */ new Set(["model", "idle", "gap", "asleep"]);
var IDLE_ROW_MIN_MS = 6e4;
function renderMarkdown(r) {
  const out = [`# team8 measure: session ${r.sessionId}`, ""];
  if (r.since !== void 0) out.push(`Since ${new Date(r.since).toISOString()}.`, "");
  out.push(
    "## Agents",
    "",
    "Minutes. Each moment has one owner: asleep, model, a tool category, idle (the turn had ended) or gap. Cost covers each agent's whole transcript.",
    "",
    "| Agent | Role | Wall | Model | Top tools | Idle | Asleep | Calls | Cost |",
    "|---|---|---|---|---|---|---|---|---|"
  );
  for (const a of r.agents) {
    const tools = Object.entries(a.byOwner).filter(([owner]) => !NOT_TOOLS.has(owner)).sort((x, y) => (y[1] ?? 0) - (x[1] ?? 0)).slice(0, 3).map(([owner, ms]) => `${owner} ${min(ms ?? 0)}`).join(", ");
    out.push(`| ${a.name} | ${a.role} | ${min(a.wallMs)} | ${min(a.byOwner.model ?? 0)} | ${tools || "-"} | ${min(a.byOwner.idle ?? 0)} | ${min(a.byOwner.asleep ?? 0)} | ${a.calls} | $${a.costUsd.toFixed(2)} |`);
  }
  out.push("", "## Model time per call", "", "| Model | Effort | Calls | Median s | p90 s | Mean s | Mean output tokens |", "|---|---|---|---|---|---|---|");
  for (const e of r.efforts) out.push(`| ${e.model} | ${e.effort} | ${e.calls} | ${sec(e.medianMs)} | ${sec(e.p90Ms)} | ${sec(e.meanMs)} | ${Math.round(e.meanOutputTokens)} |`);
  const l = r.lags;
  out.push("", "## Message lag", "", `${l.delivered} of ${l.sent} messages delivered. Median ${min(l.medianMs)} min, p90 ${min(l.p90Ms)}, max ${min(l.maxMs)}; ${l.over5Min} over 5 min.`);
  if (r.slowestLags.length) {
    out.push("", "| From | To | Sent | Seen | Minutes |", "|---|---|---|---|---|");
    for (const x of r.slowestLags) out.push(`| ${x.from} | ${x.to} | ${clock(x.sentAt)} | ${clock(x.seenAt)} | ${min(x.lagMs)} |`);
  }
  out.push("", "## Review tails", "");
  if (r.tails.length) {
    out.push("| Executor | Last task done | Track clear | Minutes |", "|---|---|---|---|");
    for (const t of r.tails) out.push(`| ${t.executor} | ${clock(t.lastCompletedAt)} | ${clock(t.clearedAt)} | ${min(t.tailMs)} |`);
  } else out.push("None.");
  out.push("", "## Idle with work waiting", "");
  const long = r.idleWithWork.filter((x) => x.ms >= IDLE_ROW_MIN_MS);
  const short = r.idleWithWork.filter((x) => x.ms < IDLE_ROW_MIN_MS);
  if (long.length) {
    out.push("| Executor | Task | Idle from | Claimed | Minutes |", "|---|---|---|---|---|");
    for (const x of long) out.push(`| ${x.executor} | #${x.taskId} | ${clock(x.idleFrom)} | ${clock(x.claimedAt)} | ${min(x.ms)} |`);
  }
  if (short.length) out.push(`and ${short.length} shorter stretch${short.length === 1 ? "" : "es"} (total ${min(short.reduce((sum, x) => sum + x.ms, 0))} min).`);
  if (!long.length && !short.length) out.push("None.");
  out.push("", `Mac asleep: ${min(r.asleepMs)} min.`);
  return out.join("\n");
}

// src/server/measure/sleep.ts
var EVENT = /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2}) ([+-]\d{2})(\d{2}) (?:Sleep\s+Entering Sleep|(?:Dark)?Wake\s+(?:Dark)?Wake from)/;
function parsePmsetLog(text) {
  const out = [];
  let asleepAt;
  for (const line of text.split("\n")) {
    const m = EVENT.exec(line);
    if (!m) continue;
    const at = Date.parse(`${m[1]}T${m[2]}${m[3]}:${m[4]}`);
    if (line.includes("Entering Sleep")) asleepAt ??= at;
    else if (asleepAt !== void 0) {
      out.push({ startAt: asleepAt, endAt: at });
      asleepAt = void 0;
    }
  }
  return out;
}

// src/server/measure/cli.ts
async function macSleeps() {
  if (process.platform !== "darwin") return [];
  try {
    const { stdout } = await promisify3(execFile4)("pmset", ["-g", "log"], { maxBuffer: 64 * 1024 * 1024 });
    return parsePmsetLog(stdout);
  } catch {
    return [];
  }
}
async function runMeasure(opts, out) {
  const since = opts.since === void 0 ? void 0 : Date.parse(opts.since);
  if (since !== void 0 && Number.isNaN(since)) {
    out(`--since needs an ISO time, got "${opts.since}"`);
    return 1;
  }
  const files = await findSession(opts.claudeHome, opts.sessionId);
  if (!files) {
    out(`No transcript for session ${opts.sessionId} under ${opts.claudeHome}/projects`);
    return 1;
  }
  const report = buildReport(opts.sessionId, await loadTraces(files), await macSleeps(), since);
  out(opts.json ? JSON.stringify(report, null, 2) : renderMarkdown(report));
  return 0;
}

// src/server/index.ts
var execFileAsync2 = promisify4(execFile5);
var DEFAULT_PORT = 4823;
var IDLE_GRACE_MS = 10 * 60 * 1e3;
var FOLLOW_INTERVAL_MS = 3e3;
var SECONDARY_IDLE_MS = 3e4;
var IDLE_EXIT_TICKS = 10;
function parseArgs(argv) {
  let command = "run";
  let port = DEFAULT_PORT;
  let readOnly = false;
  let confirm = false;
  let claudeHome = process.env.CLAUDE_CONFIG_DIR || path13.join(os2.homedir(), ".claude");
  let team;
  let session;
  let cwd = process.cwd();
  let json2 = false;
  let since;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "setup" || arg === "uninstall" || arg === "measure") command = arg;
    else if (arg === "--read-only") readOnly = true;
    else if (arg === "--yes") confirm = true;
    else if (arg === "--cwd") cwd = argv[++i];
    else if (arg.startsWith("--cwd=")) cwd = arg.slice("--cwd=".length);
    else if (arg === "--port") port = Number(argv[++i]);
    else if (arg.startsWith("--port=")) port = Number(arg.slice("--port=".length));
    else if (arg === "--claude-home") claudeHome = argv[++i];
    else if (arg.startsWith("--claude-home=")) claudeHome = arg.slice("--claude-home=".length);
    else if (arg === "--team") team = argv[++i];
    else if (arg.startsWith("--team=")) team = arg.slice("--team=".length);
    else if (arg === "--session") session = argv[++i];
    else if (arg.startsWith("--session=")) session = arg.slice("--session=".length);
    else if (arg === "--json") json2 = true;
    else if (arg === "--since") since = argv[++i];
    else if (arg.startsWith("--since=")) since = arg.slice("--since=".length);
    else if (command === "measure" && !arg.startsWith("-")) session = arg;
  }
  return {
    command,
    port,
    readOnly,
    confirm,
    claudeHome,
    settingsPath: path13.join(claudeHome, "settings.json"),
    dbPath: path13.join(claudeHome, "team8", "events.db"),
    team,
    session,
    cwd,
    json: json2,
    since
  };
}
function toDiscovered(config) {
  const leadCwd = config.members.find((m) => m.agentId === config.leadAgentId)?.cwd ?? "";
  return {
    teamName: config.name,
    leadSessionId: config.leadSessionId,
    projectSlug: leadCwd.replace(/[^a-zA-Z0-9]/g, "-")
  };
}
async function discoverTeam(teamsRoot2, sessionsRoot, explicitTeam, opts = {}) {
  if (explicitTeam) {
    const config2 = await readJsonSafe(path13.join(teamsRoot2, explicitTeam, "config.json"));
    return config2 ? toDiscovered(config2) : null;
  }
  const walk2 = await walkTeams(teamsRoot2, sessionsRoot, "", opts.projectsRoot);
  const best = opts.session ? teamOfSession(walk2.teams, walk2.drivers, await forkChainOf(opts.projectsRoot, opts.session)) : autoTeam(walk2.teams);
  if (!best) return null;
  const config = await readJsonSafe(path13.join(teamsRoot2, best.name, "config.json"));
  return config ? toDiscovered(config) : null;
}
async function readSessions(sessionsRoot) {
  const facts = { live: /* @__PURE__ */ new Set(), busy: /* @__PURE__ */ new Set(), names: /* @__PURE__ */ new Map(), cwds: /* @__PURE__ */ new Map() };
  let entries;
  try {
    entries = await fs11.readdir(sessionsRoot);
  } catch {
    return facts;
  }
  const docs = [];
  for (const entry of entries) {
    if (!entry.endsWith(".json")) continue;
    const doc = await readJsonSafe(path13.join(sessionsRoot, entry));
    if (typeof doc?.sessionId !== "string") continue;
    docs.push({ sessionId: doc.sessionId, pid: doc.pid, name: doc.name, cwd: doc.cwd, status: doc.status });
  }
  const spares = await recycledSpares(
    docs.map((d) => d.pid).filter((p) => typeof p === "number")
  );
  for (const doc of docs) {
    if (typeof doc.pid === "number" && isPidAlive(doc.pid) && !spares.has(doc.pid)) {
      facts.live.add(doc.sessionId);
    }
    if (doc.status !== "idle") facts.busy.add(doc.sessionId);
    if (typeof doc.name === "string" && doc.name !== "") facts.names.set(doc.sessionId, doc.name);
    if (typeof doc.cwd === "string" && doc.cwd !== "") facts.cwds.set(doc.sessionId, doc.cwd);
  }
  return facts;
}
var transcriptFacts = /* @__PURE__ */ new Map();
function lastRecordField(buf, type, key2) {
  const marker = `"type":"${type}"`;
  for (let at = buf.lastIndexOf(marker); at >= 0; at = at > 0 ? buf.lastIndexOf(marker, at - 1) : -1) {
    const start = buf.lastIndexOf(10, at) + 1;
    const end = buf.indexOf(10, at);
    try {
      const record = JSON.parse(buf.subarray(start, end < 0 ? buf.length : end).toString("utf8"));
      const value = record[key2];
      if (record.type === type && typeof value === "string" && value !== "") return value;
    } catch {
    }
  }
  return void 0;
}
function firstEntrypoint(buf) {
  const marker = '"entrypoint":"';
  const at = buf.indexOf(marker);
  if (at < 0) return void 0;
  const from = at + marker.length;
  const end = buf.indexOf(34, from);
  return end > from ? buf.subarray(from, end).toString("utf8") : void 0;
}
function lastBranch(buf) {
  const marker = '"gitBranch":"';
  const at = buf.lastIndexOf(marker);
  if (at < 0) return void 0;
  const from = at + marker.length;
  const end = buf.indexOf(34, from);
  const branch = end > from ? buf.subarray(from, end).toString("utf8") : void 0;
  return branch === "HEAD" ? null : branch;
}
function lastCwds(buf, slug) {
  const marker = '"cwd":"';
  let last;
  for (let at = buf.lastIndexOf(marker); at >= 0; at = at > 0 ? buf.lastIndexOf(marker, at - 1) : -1) {
    const from = at + marker.length;
    const end = buf.indexOf(34, from);
    if (end <= from) continue;
    const cwd = buf.subarray(from, end).toString("utf8");
    last ??= cwd;
    if (cwd.replace(/[^a-zA-Z0-9]/g, "-") === slug) return { last, filedUnder: cwd };
  }
  return { last };
}
var DECIDED_MODE = /mode: (subagents|teammates|workflow) —/g;
function lastDecidedMode(buf) {
  const marker = "docs/team8/runs/";
  let at = buf.lastIndexOf(marker);
  while (at >= 0) {
    const start = buf.lastIndexOf(10, at) + 1;
    const end = buf.indexOf(10, at);
    const line = buf.subarray(start, end < 0 ? buf.length : end).toString("utf8");
    if (line.includes('"tool_use"')) {
      let found;
      for (const m of line.matchAll(DECIDED_MODE)) found = m[1];
      if (found) return found;
    }
    at = start > 0 ? buf.lastIndexOf(marker, start - 1) : -1;
  }
  return void 0;
}
var TAIL_WINDOW = 256 * 1024;
var HEAD_WINDOW = 64 * 1024;
async function transcriptMeta(file) {
  let size;
  try {
    size = (await fs11.stat(file)).size;
  } catch {
    return {};
  }
  const known = transcriptFacts.get(file);
  const first = !known || known.offset > size;
  let offset = first ? Math.max(0, size - TAIL_WINDOW) : known.offset;
  const facts = first ? {} : { ...known.facts };
  if (size > offset) {
    const handle = await fs11.open(file, "r");
    try {
      if (first && offset > 0) {
        const head = Buffer.alloc(Math.min(HEAD_WINDOW, size));
        await handle.read(head, 0, head.length, 0);
        facts.entrypoint = firstEntrypoint(head);
      }
      let read = Buffer.alloc(size - offset);
      await handle.read(read, 0, read.length, offset);
      if (first && offset > 0) {
        const cut = read.indexOf(10) + 1;
        offset += cut;
        read = read.subarray(cut);
      }
      const whole = read.subarray(0, read.lastIndexOf(10) + 1);
      facts.customTitle = lastRecordField(whole, "custom-title", "customTitle") ?? facts.customTitle;
      facts.aiTitle = lastRecordField(whole, "ai-title", "aiTitle") ?? facts.aiTitle;
      const foundBranch = lastBranch(whole);
      facts.branch = foundBranch === null ? void 0 : foundBranch ?? facts.branch;
      facts.mode = lastDecidedMode(whole) ?? facts.mode;
      const cwds = lastCwds(whole, path13.basename(path13.dirname(file)));
      facts.cwd = cwds.filedUnder ?? facts.cwd;
      facts.lastCwd = cwds.last ?? facts.lastCwd;
      if (first && offset === 0) facts.entrypoint = firstEntrypoint(whole);
      transcriptFacts.set(file, { offset: offset + whole.length, facts });
    } finally {
      await handle.close();
    }
  }
  return {
    title: facts.customTitle ?? facts.aiTitle,
    branch: facts.branch,
    entrypoint: facts.entrypoint,
    mode: facts.mode,
    cwd: facts.cwd,
    lastCwd: facts.lastCwd
  };
}
async function branchOf(cwd) {
  if (!cwd) return void 0;
  try {
    const head = await fs11.readFile(path13.join(cwd, ".git", "HEAD"), "utf8");
    const ref = /^ref:\s+refs\/heads\/(.+)$/m.exec(head.trim());
    return ref ? ref[1] : void 0;
  } catch {
    return void 0;
  }
}
var GIT_TIMEOUT_MS = 2e3;
async function diffstatOf(cwd) {
  if (!cwd) return void 0;
  try {
    const { stdout } = await execFileAsync2("git", ["diff", "--shortstat", "HEAD"], {
      cwd,
      timeout: GIT_TIMEOUT_MS,
      maxBuffer: 64 * 1024
    });
    return parseShortstat(stdout);
  } catch {
    return void 0;
  }
}
function parseShortstat(out) {
  const added = Number(/(\d+) insertions?\(\+\)/.exec(out)?.[1] ?? 0);
  const removed = Number(/(\d+) deletions?\(-\)/.exec(out)?.[1] ?? 0);
  return added === 0 && removed === 0 ? void 0 : { added, removed };
}
async function lastActivityOf(teamDir, configMtimeMs) {
  let latest = configMtimeMs;
  let entries;
  try {
    entries = await fs11.readdir(path13.join(teamDir, "inboxes"));
  } catch {
    return latest;
  }
  for (const entry of entries) {
    if (!entry.endsWith(".json")) continue;
    try {
      const st = await fs11.stat(path13.join(teamDir, "inboxes", entry));
      if (st.mtimeMs > latest) latest = st.mtimeMs;
    } catch {
    }
  }
  return latest;
}
async function subagentCountOf(sessionDir) {
  if (!sessionDir) return 0;
  try {
    const entries = await fs11.readdir(path13.join(sessionDir, "subagents"));
    return entries.filter((e) => /^agent-.*\.jsonl$/.test(e)).length;
  } catch {
    return 0;
  }
}
async function workflowOf(sessionDir, now) {
  if (!sessionDir) return void 0;
  const runsDir = path13.join(sessionDir, "subagents", "workflows");
  let entries;
  try {
    entries = await fs11.readdir(runsDir);
  } catch {
    return void 0;
  }
  let runId = "";
  let journalMtimeMs = 0;
  for (const entry of entries) {
    try {
      const st = await fs11.stat(path13.join(runsDir, entry, "journal.jsonl"));
      if (st.mtimeMs > journalMtimeMs) {
        journalMtimeMs = st.mtimeMs;
        runId = entry;
      }
    } catch {
    }
  }
  if (!runId) return void 0;
  const snapshot = path13.join(sessionDir, "workflows", `${runId}.json`);
  let ended = false;
  try {
    ended = (await fs11.stat(snapshot)).isFile();
  } catch {
  }
  const name = ended ? await workflowNameOf(snapshot) : void 0;
  return {
    runId,
    ...name ? { name } : {},
    live: !ended && now - journalMtimeMs < IDLE_GRACE_MS
  };
}
async function workflowNameOf(snapshot) {
  try {
    const raw = JSON.parse(await fs11.readFile(snapshot, "utf8"));
    return typeof raw.workflowName === "string" && raw.workflowName ? raw.workflowName : void 0;
  } catch {
    return void 0;
  }
}
async function entryIn(dir, match) {
  try {
    const entry = (await fs11.readdir(dir)).find(match);
    return entry === void 0 ? null : path13.join(dir, entry);
  } catch {
    return null;
  }
}
async function workflowScriptOf(sessionDir, runId, knownRuns) {
  if (!knownRuns.has(runId)) return null;
  const workflows = path13.join(sessionDir, "workflows");
  const asExecuted = await entryIn(path13.join(workflows, "scripts"), (e) => e.endsWith(`-${runId}.js`));
  if (asExecuted) {
    try {
      return { source: "as-executed", path: asExecuted, script: await fs11.readFile(asExecuted, "utf8") };
    } catch {
    }
  }
  const snapshot = await entryIn(workflows, (e) => e === `${runId}.json`);
  if (!snapshot) return null;
  const raw = await readJsonSafe(snapshot);
  const script = typeof raw?.script === "string" && raw.script ? raw.script : null;
  return script === null ? null : { source: "snapshot", path: snapshot, script };
}
async function teamsOfLiveSessions(projectsRoot, sessions) {
  const teams = /* @__PURE__ */ new Map();
  for (const sessionId of sessions.live) {
    const sessionDir = await sessionProjectDir(projectsRoot, sessionId, sessions.cwds.get(sessionId));
    if (!sessionDir) continue;
    const dir = path13.join(sessionDir, "subagents");
    let entries;
    try {
      entries = await fs11.readdir(dir);
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (!entry.endsWith(".meta.json")) continue;
      const meta = await readJsonSafe(
        path13.join(dir, entry)
      );
      if (meta?.taskKind !== "in_process_teammate") continue;
      if (typeof meta.teamName === "string" && meta.teamName !== "") {
        teams.set(meta.teamName, sessionId);
      }
    }
  }
  return teams;
}
async function sessionProjectDir(projectsRoot, sessionId, cwd) {
  const isDir = async (dir) => {
    try {
      return (await fs11.stat(dir)).isDirectory();
    } catch {
      return false;
    }
  };
  const isFile = async (file) => {
    try {
      return (await fs11.stat(file)).isFile();
    } catch {
      return false;
    }
  };
  const found = async (slug) => {
    const dir = path13.join(projectsRoot, slug, sessionId);
    if (await isDir(dir)) return dir;
    return await isFile(`${dir}.jsonl`) ? dir : null;
  };
  if (cwd) {
    const hit = await found(cwd.replace(/[^a-zA-Z0-9]/g, "-"));
    if (hit) return hit;
  }
  let slugs;
  try {
    slugs = await fs11.readdir(projectsRoot);
  } catch {
    return null;
  }
  for (const slug of slugs) {
    const hit = await found(slug);
    if (hit) return hit;
  }
  return null;
}
async function forkParentOf(transcript) {
  let head;
  try {
    const fh = await fs11.open(transcript, "r");
    try {
      const buf = Buffer.alloc(65536);
      const { bytesRead } = await fh.read(buf, 0, buf.length, 0);
      head = buf.subarray(0, bytesRead).toString("utf8");
    } finally {
      await fh.close();
    }
  } catch {
    return void 0;
  }
  try {
    const first = JSON.parse(head.split("\n", 1)[0]);
    const parent = first.forkedFrom?.sessionId;
    return typeof parent === "string" && parent !== "" ? parent : void 0;
  } catch {
    return void 0;
  }
}
async function forkChainOf(projectsRoot, sessionId) {
  const chain = [sessionId];
  if (!projectsRoot) return chain;
  while (chain.length <= 20) {
    const dir = await sessionProjectDir(projectsRoot, chain[chain.length - 1]);
    const parent = dir ? await forkParentOf(`${dir}.jsonl`) : void 0;
    if (!parent || chain.includes(parent)) break;
    chain.push(parent);
  }
  return chain;
}
function toSessionRow(team, driver, facts) {
  return {
    id: driver || team.leadSessionId,
    team: team.name,
    title: team.goal ?? team.name,
    members: team.members,
    folder: facts.folder,
    busy: facts.busy,
    current: team.current,
    ...team.branch ? { branch: team.branch } : {},
    ...team.mode ? { mode: team.mode } : {},
    ...team.workflow ? { workflow: team.workflow } : {},
    ...team.subagents ? { subagents: team.subagents } : {},
    ...facts.diffstat ? { diffstat: facts.diffstat } : {}
  };
}
async function listLive(teamsRoot2, sessionsRoot, projectsRoot, current) {
  const walk2 = await walkTeams(teamsRoot2, sessionsRoot, current, projectsRoot);
  const { sessions, now, leadSessions, adopted } = walk2;
  const diffstats = /* @__PURE__ */ new Map();
  const diffstatOfCached = async (folder) => {
    if (!diffstats.has(folder)) diffstats.set(folder, await diffstatOf(folder));
    return diffstats.get(folder);
  };
  const rows = [];
  for (const team of walk2.teams) {
    if (!team.leadAlive) continue;
    const driver = leadSessions.get(team.name) ?? team.leadSessionId;
    const folder = team.folder ?? sessions.cwds.get(driver) ?? walk2.needsDiffstat.get(team.name) ?? "";
    rows.push(
      toSessionRow(team, driver, {
        busy: sessions.busy.has(driver),
        folder,
        diffstat: folder ? await diffstatOfCached(folder) : void 0
      })
    );
  }
  const covered = /* @__PURE__ */ new Set([
    ...walk2.teams.map((t) => t.leadSessionId),
    ...walk2.teams.flatMap((t) => leadSessions.get(t.name) ?? []),
    ...adopted
  ]);
  for (const sessionId of sessions.live) {
    if (covered.has(sessionId)) continue;
    const cwd = sessions.cwds.get(sessionId);
    const dir = await sessionProjectDir(projectsRoot, sessionId, cwd);
    if (!dir) continue;
    const transcript = await transcriptMeta(`${dir}.jsonl`);
    if (transcript.entrypoint === "sdk-cli") continue;
    const folder = transcript.lastCwd ?? cwd;
    if (!folder) continue;
    const workflow = await workflowOf(dir, now);
    const subagents = await subagentCountOf(dir);
    const diffstat = await diffstatOfCached(folder);
    const branch = transcript.branch ?? await branchOf(folder);
    rows.push({
      id: sessionId,
      title: sessions.names.get(sessionId) ?? transcript.title ?? `session-${sessionId.slice(0, 8)}`,
      members: 1,
      folder,
      busy: sessions.busy.has(sessionId),
      current: sessionId === current,
      ...branch ? { branch } : {},
      ...transcript.mode ? { mode: transcript.mode } : {},
      ...workflow ? { workflow } : {},
      ...subagents > 0 ? { subagents } : {},
      ...diffstat ? { diffstat } : {}
    });
  }
  return { rows, walk: walk2 };
}
async function walkTeams(teamsRoot2, sessionsRoot, current, projectsRoot) {
  let entries = [];
  try {
    entries = await fs11.readdir(teamsRoot2);
  } catch {
  }
  const sessions = await readSessions(sessionsRoot);
  const liveTeams = projectsRoot ? await teamsOfLiveSessions(projectsRoot, sessions) : /* @__PURE__ */ new Map();
  const liveCwds = new Set(
    [...sessions.live].map((id) => sessions.cwds.get(id)).filter((c) => Boolean(c))
  );
  const now = Date.now();
  const teams = [];
  const leadCwds = /* @__PURE__ */ new Map();
  const leadSessions = /* @__PURE__ */ new Map();
  const needsDiffstat = /* @__PURE__ */ new Map();
  for (const name of entries) {
    const teamDir = path13.join(teamsRoot2, name);
    let configMtimeMs;
    try {
      const st = await fs11.stat(path13.join(teamDir, "config.json"));
      if (!st.isFile()) continue;
      configMtimeMs = st.mtimeMs;
    } catch {
      continue;
    }
    const config = await readJsonSafe(path13.join(teamDir, "config.json"));
    if (!config || typeof config.name !== "string" || !Array.isArray(config.members)) continue;
    const leadSessionId = typeof config.leadSessionId === "string" ? config.leadSessionId : "";
    const leadSession = liveTeams.get(name) ?? leadSessionId;
    const leadAlive = liveTeams.has(name) || leadSessionId !== "" && sessions.live.has(leadSessionId);
    const lead = config.members.find((m) => m.agentId === config.leadAgentId) ?? config.members[0];
    const leadCwd = lead?.cwd ?? "";
    if (!leadAlive && !liveCwds.has(leadCwd)) {
      leadSessions.set(name, leadSession);
      teams.push({
        name,
        members: config.members.length,
        createdAt: typeof config.createdAt === "number" ? config.createdAt : 0,
        leadSessionId,
        leadAlive: false,
        lastActivityAt: configMtimeMs,
        // For boot discovery only, never a row: recency off the stat already
        // taken lets `autoTeam` pick a just-written team before its lead's
        // sidecar exists. `listLive` filters on `leadAlive`, which stays false.
        live: now - configMtimeMs < IDLE_GRACE_MS,
        current: false,
        state: "done"
      });
      continue;
    }
    const lastActivityAt = await lastActivityOf(teamDir, configMtimeMs);
    leadCwds.set(name, leadCwd);
    leadSessions.set(name, leadSession);
    const leadDir = projectsRoot && leadSession ? await sessionProjectDir(projectsRoot, leadSession, sessions.cwds.get(leadSession) ?? lead?.cwd) : null;
    const workflow = await workflowOf(leadDir, now);
    const subagents = await subagentCountOf(leadDir);
    const state = !leadAlive ? "done" : sessions.busy.has(leadSession) ? "live" : "idle";
    needsDiffstat.set(name, leadCwd);
    const leadTranscript = leadDir ? await transcriptMeta(`${leadDir}.jsonl`) : {};
    teams.push({
      // The DIRECTORY name, not config.name: the ingest gates its own team's
      // config.json on the directory, so a mismatch would make the team
      // unselectable in practice.
      name,
      members: config.members.length,
      createdAt: typeof config.createdAt === "number" ? config.createdAt : 0,
      leadSessionId,
      leadAlive,
      lastActivityAt,
      live: leadAlive || now - lastActivityAt < IDLE_GRACE_MS,
      current: false,
      branch: leadTranscript.branch ?? await branchOf(lead?.cwd),
      // Named after the session actually driving the team. Keyed on
      // config.leadSessionId this was blank for every re-keyed team — the live
      // one showed no name while a four-hour-dead one showed its own.
      goal: sessions.names.get(leadSession) ?? leadTranscript.title,
      state,
      // Where the lead last worked — never members[].cwd, which a re-keyed
      // team leaves naming the folder its stale lead joined from.
      ...leadTranscript.lastCwd ? { folder: leadTranscript.lastCwd } : {},
      ...leadTranscript.mode ? { mode: leadTranscript.mode } : {},
      ...workflow ? { workflow } : {},
      ...subagents > 0 ? { subagents } : {}
    });
  }
  const drivers = new Map(leadSessions);
  const adopted = adoptByCwd(teams, leadCwds, leadSessions, sessions, now);
  for (const t of teams) {
    t.current = current !== "" && (t.name === current || t.leadSessionId === current || drivers.get(t.name) === current);
  }
  return { sessions, now, teams, leadSessions, drivers, needsDiffstat, adopted };
}
function adoptByCwd(teams, leadCwds, leadSessions, sessions, now) {
  const adopted = /* @__PURE__ */ new Set();
  const byCwd = /* @__PURE__ */ new Map();
  const ambiguous = /* @__PURE__ */ new Set();
  for (const sessionId of sessions.live) {
    const cwd = sessions.cwds.get(sessionId);
    if (!cwd) continue;
    if (byCwd.has(cwd)) ambiguous.add(cwd);
    else byCwd.set(cwd, sessionId);
  }
  for (const cwd of ambiguous) byCwd.delete(cwd);
  if (byCwd.size === 0) return adopted;
  const claimed = new Set(teams.filter((t) => t.leadAlive).map((t) => t.name));
  const driving = new Set([...claimed].map((name) => leadSessions.get(name)));
  for (const [cwd, sessionId] of byCwd) {
    if (driving.has(sessionId)) continue;
    const best = teams.filter(
      (t) => !claimed.has(t.name) && leadCwds.get(t.name) === cwd && // Bounded, and this bound is the whole point. Sharing a working
      // directory is weak evidence — two sessions open on the same repo is
      // ordinary — so without it a live session with no team of its own
      // adopts the most recent LEFTOVER team in that directory and reports
      // it as live. Observed: a session adopting a team last touched 26
      // hours earlier, which then showed as `1 agent live` in the picker.
      // A session genuinely driving a re-keyed team is writing to it, so
      // requiring recent movement keeps the `/branch` case and drops the
      // corpses.
      now - t.lastActivityAt < IDLE_GRACE_MS
    ).sort((a, b) => b.lastActivityAt - a.lastActivityAt)[0];
    if (!best) continue;
    claimed.add(best.name);
    adopted.add(sessionId);
    leadSessions.set(best.name, sessionId);
    best.leadAlive = true;
    best.live = true;
    best.state = "live";
    best.goal = sessions.names.get(sessionId) ?? best.goal;
  }
  return adopted;
}
function fencedSink(live, generation, current) {
  const mine = () => generation === current();
  return {
    // No caller reads this event back; the return only satisfies the contract.
    append: (kind, payload, agent) => mine() ? live.append(kind, payload, agent) : { seq: 0, ts: Date.now(), kind, agent, payload },
    replay: () => live.replay(),
    setTeam: (name) => {
      if (mine()) live.setTeam(name);
    },
    close: () => {
    }
  };
}
async function main(argv) {
  const cli = parseArgs(argv);
  if (cli.command === "measure") {
    if (!cli.session) {
      console.error("usage: measure <session-id> [--since <ISO time>] [--json]");
      return 1;
    }
    return runMeasure({ claudeHome: cli.claudeHome, sessionId: cli.session, json: cli.json, since: cli.since }, (text) => console.log(text));
  }
  if (cli.command === "setup" || cli.command === "uninstall") {
    const guard2 = checkClaudeVersion(await readClaudeVersion());
    if (!guard2.ok) console.warn(`warning: ${guard2.message}`);
    console.log(
      await runSetup({
        settingsPath: cli.settingsPath,
        port: cli.port,
        confirm: cli.confirm,
        uninstall: cli.command === "uninstall"
      })
    );
    return 0;
  }
  process.on("unhandledRejection", (err) => logError("unhandled rejection", err));
  process.on("uncaughtException", (err) => logError("uncaught exception", err));
  const guard = checkClaudeVersion(await readClaudeVersion());
  console.log(guard.ok ? guard.message : `warning: ${guard.message}`);
  const server = createBootingServer();
  let port;
  try {
    port = await listen(server, cli.port);
  } catch (err) {
    logError(`port ${cli.port} unavailable, exiting`, err);
    process.exit(1);
  }
  const teamsRoot2 = path13.join(cli.claudeHome, "teams");
  const sessionsRoot = path13.join(cli.claudeHome, "sessions");
  const projectsRoot = path13.join(cli.claudeHome, "projects");
  setTeamsRoot(teamsRoot2);
  const discovered = await discoverTeam(teamsRoot2, sessionsRoot, cli.team, { session: cli.session, projectsRoot });
  const teamName = discovered?.teamName ?? cli.team;
  let leadSessionId = discovered?.leadSessionId ?? cli.session;
  const store = openStore(cli.dbPath, teamName ?? "");
  const permits = createPermits();
  const outbox = createOutbox();
  const briefs = createBriefs({ publish: () => hub.publish() });
  const plans = createPlanReader();
  let switching = false;
  let build = await readBuildInfo(fileURLToPath2(import.meta.url), cli.claudeHome);
  let watching = cli.session ? { kind: "session", id: cli.session } : cli.team ? { kind: "team", name: cli.team } : { kind: "auto" };
  const record = recordPathFor(cli.dbPath, port);
  let recording = Promise.resolve();
  const watch2 = (next) => {
    watching = next;
    const entry = { pid: process.pid, port, version: build.version, watching };
    recording = recording.then(() => writeConsoleRecord(record, entry)).catch((err) => logError("console record", err));
  };
  watch2(watching);
  const publish = () => {
    const events = store.replay();
    const team = project(events, cli.readOnly);
    const workflows = foldWorkflows(events);
    const lead = (team.agents.find((a) => a.isLead) ?? team.agents[0])?.name;
    briefs.observe({ agents: team.agents, tasks: team.tasks }, hub.clients > 0);
    const foreign = permits.list().filter((p) => p.session !== void 0);
    return {
      ...team,
      needsYou: [...team.needsYou, ...foreign.flatMap((p) => p.session === leadSessionId && p.card ? [p.card] : [])],
      // Hook-supplied values win; the disk-derived ones are the floor, so the
      // header is right whether or not the status line is installed.
      sessionName: team.sessionName ?? leadFacts.sessionName,
      branch: team.branch ?? leadFacts.branch,
      // A session with no team config projects '' here; the picker needs the id
      // to name and mark the session on screen.
      leadSessionId: team.leadSessionId || (leadSessionId ?? ""),
      mode: modeOf(team.agents.length, workflows),
      decidedMode: leadFacts.mode,
      ...liveRows ? { sessions: liveRows.map((r) => foreign.some((p) => p.session === r.id) ? { ...r, needsYou: true } : r) } : {},
      switching,
      leadReachable: leadSessionId !== void 0 && outbox.reachable(leadSessionId),
      watching,
      build,
      workflows,
      brief: briefs.current(),
      // Keyed on the server's own lead session, not team.leadSessionId: a
      // session with no team config projects that as '' for every session.
      plan: lead ? plans.read(events, lead) : void 0
    };
  };
  const hub = createStream(publish);
  const live = {
    append(kind, payload, agent) {
      const ev = store.append(kind, payload, agent);
      hub.publish();
      return ev;
    },
    replay: () => store.replay(),
    setTeam: (name) => store.setTeam(name),
    close: () => store.close()
  };
  let generation = 0;
  let currentTeam = teamName ?? "";
  let currentSession = teamName ? "" : leadSessionId ?? "";
  let liveRows;
  let liveRowsJson = "";
  const carryByTarget = /* @__PURE__ */ new Map();
  const ingestPaths = {
    projects: projectsRoot,
    teams: teamsRoot2,
    tasks: path13.join(cli.claudeHome, "tasks"),
    sessions: sessionsRoot,
    statusLines: path13.join(cli.claudeHome, "session-deck", "status")
  };
  const startIngest = (gen, team, lead, carry) => startFileIngest(fencedSink(live, gen, () => generation), {
    paths: ingestPaths,
    teamName: team,
    leadSessionId: lead,
    sessionOnly: team === void 0 && lead !== void 0,
    adoptExistingTeams: false,
    ...carry,
    onTeam: (info) => {
      if (gen !== generation) return;
      store.setTeam(info.teamName);
      currentTeam = info.teamName;
      leadSessionId = info.leadSessionId;
    },
    onLeadSession: (id) => {
      if (gen === generation) leadSessionId = id;
    }
  });
  let ingest = startIngest(generation, teamName, leadSessionId);
  await ingest.sweep();
  let leadFacts = {};
  const leadFactsOf = async (id) => {
    if (!id) return {};
    const sessions = await readSessions(sessionsRoot);
    const dir = await sessionProjectDir(projectsRoot, id, sessions.cwds.get(id));
    const meta = dir ? await transcriptMeta(`${dir}.jsonl`) : {};
    return { sessionName: sessions.names.get(id) ?? meta.title, branch: meta.branch, mode: meta.mode };
  };
  const secondaries = /* @__PURE__ */ new Map();
  const openSecondary = async (sessionId) => {
    const walk2 = await walkTeams(teamsRoot2, sessionsRoot, sessionId, projectsRoot);
    const team = teamOfSession(walk2.teams, walk2.drivers, await forkChainOf(projectsRoot, sessionId));
    if (!team && !await sessionProjectDir(projectsRoot, sessionId, walk2.sessions.cwds.get(sessionId))) return null;
    const own = openStore(cli.dbPath, "");
    const snapshot = () => {
      const events = own.replay();
      const state = project(events, true);
      const workflows = foldWorkflows(events);
      return {
        ...state,
        leadSessionId: state.leadSessionId || (team?.leadSessionId || sessionId),
        mode: modeOf(state.agents.length, workflows),
        workflows,
        build,
        watching,
        leadReachable: false,
        ...liveRows ? { sessions: liveRows } : {}
      };
    };
    const secHub = createStream(snapshot);
    const sink = {
      append(kind, payload, agent) {
        const ev = own.append(kind, payload, agent);
        secHub.publish();
        return ev;
      },
      replay: () => own.replay(),
      setTeam: () => {
      },
      close: () => {
      }
    };
    const secIngest = startFileIngest(sink, {
      paths: ingestPaths,
      teamName: team?.name,
      leadSessionId: team ? team.leadSessionId || sessionId : sessionId,
      sessionOnly: !team,
      adoptExistingTeams: false
    });
    await secIngest.sweep();
    return {
      hub: secHub,
      close() {
        secIngest.close();
        secHub.close();
        own.close();
      }
    };
  };
  const secondaryFor = (sessionId) => {
    let pending = secondaries.get(sessionId);
    if (!pending) {
      pending = openSecondary(sessionId);
      secondaries.set(sessionId, pending);
      pending.then((s) => {
        if (!s) secondaries.delete(sessionId);
      }, () => secondaries.delete(sessionId));
    }
    return pending;
  };
  const showing = (sessionId) => sessionId === leadSessionId || sessionId === currentSession;
  const streamFor = async (sessionId) => {
    if (showing(sessionId)) return hub;
    if (hub.clients === 0 && !switching) {
      const outcome = await selectSession(sessionId);
      if (outcome.ok) return hub;
      if (outcome.reason === "missing") return null;
    }
    return (await secondaryFor(sessionId))?.hub ?? null;
  };
  const rehome = async (target) => {
    const strays = hub.release((tag) => tag === void 0 || tag === target);
    const promoted = secondaries.get(target);
    if (promoted) {
      secondaries.delete(target);
      const sec2 = await promoted.catch(() => null);
      if (sec2) {
        for (const { res, tag } of sec2.hub.release(() => false)) hub.adopt(res, tag);
        sec2.close();
      }
    }
    for (const { res, tag } of strays) {
      const sec2 = tag === void 0 ? null : await secondaryFor(tag).catch(() => null);
      if (sec2) sec2.hub.adopt(res, tag);
      else res.end();
    }
  };
  const idleSince = /* @__PURE__ */ new Map();
  const reapSecondaries = () => {
    for (const [id, pending] of secondaries) {
      void pending.then((sec2) => {
        if (!sec2 || secondaries.get(id) !== pending) return;
        if (sec2.hub.clients > 0) {
          idleSince.delete(id);
          return;
        }
        const since = idleSince.get(id) ?? Date.now();
        idleSince.set(id, since);
        if (Date.now() - since < SECONDARY_IDLE_MS) return;
        secondaries.delete(id);
        idleSince.delete(id);
        sec2.close();
      }, () => {
      });
    }
  };
  const retarget = async (team, lead) => {
    hub.publish();
    const gen = ++generation;
    carryByTarget.set(currentTeam || currentSession, ingest.close());
    store.setTeam(team);
    leadSessionId = lead;
    currentTeam = team;
    currentSession = "";
    leadFacts = {};
    ingest = startIngest(gen, team, lead, carryByTarget.get(team));
    await ingest.sweep();
    await rehome(lead);
    hub.publish();
  };
  const selectTeam = async (team) => {
    if (team === currentTeam) {
      watch2({ kind: "team", name: team });
      return { ok: true, changed: false };
    }
    if (switching) {
      return { ok: false, reason: "busy", message: `a team switch is already running \u2014 retry ${team}` };
    }
    switching = true;
    try {
      let exists = false;
      try {
        exists = (await fs11.stat(path13.join(teamsRoot2, team))).isDirectory();
      } catch {
      }
      if (!exists) return { ok: false, reason: "missing", message: `no team ${team}` };
      const config = await readJsonSafe(path13.join(teamsRoot2, team, "config.json"));
      if (!config || typeof config.name !== "string" || !Array.isArray(config.members)) {
        logError(`select ${team}`, new Error("config.json is missing or unreadable"));
        return {
          ok: false,
          reason: "missing",
          message: `teams/${team}/config.json is missing or unreadable`
        };
      }
      await retarget(team, typeof config.leadSessionId === "string" ? config.leadSessionId : "");
      watch2({ kind: "team", name: team });
      return { ok: true, changed: true };
    } finally {
      switching = false;
      hub.publish();
    }
  };
  const retargetSession = async (sessionId) => {
    hub.publish();
    const gen = ++generation;
    carryByTarget.set(currentTeam || currentSession, ingest.close());
    store.setTeam(sessionId);
    leadSessionId = sessionId;
    currentTeam = "";
    currentSession = sessionId;
    leadFacts = {};
    ingest = startIngest(gen, void 0, sessionId, carryByTarget.get(sessionId));
    await ingest.sweep();
    leadFacts = await leadFactsOf(sessionId);
    await rehome(sessionId);
    hub.publish();
  };
  const targetOf = async (walk2) => {
    if (watching.kind === "team") return void 0;
    if (watching.kind === "session") {
      const id = watching.id;
      const team2 = teamOfSession(walk2.teams, walk2.drivers, await forkChainOf(projectsRoot, id));
      return team2 ? { team: team2.name, lead: team2.leadSessionId || id } : { session: id };
    }
    if (walk2.teams.some((t) => t.name === currentTeam && t.members >= 2 && t.live)) return void 0;
    const team = autoTeam(walk2.teams);
    return team ? { team: team.name, lead: team.leadSessionId } : void 0;
  };
  const shows = (target) => "team" in target ? target.team === currentTeam : currentTeam === "" && target.session === currentSession;
  const moveTo = (target) => "team" in target ? retarget(target.team, target.lead) : retargetSession(target.session);
  const selectSession = async (sessionId) => {
    if (switching) {
      return {
        ok: false,
        reason: "busy",
        message: `a team switch is already running \u2014 retry ${sessionId}`
      };
    }
    switching = true;
    try {
      const walk2 = await walkTeams(teamsRoot2, sessionsRoot, sessionId, projectsRoot);
      const team = teamOfSession(walk2.teams, walk2.drivers, await forkChainOf(projectsRoot, sessionId));
      if (!team && !await sessionProjectDir(projectsRoot, sessionId, walk2.sessions.cwds.get(sessionId))) {
        return { ok: false, reason: "missing", message: `no session ${sessionId}` };
      }
      watch2({ kind: "session", id: sessionId });
      const target = team ? { team: team.name, lead: team.leadSessionId || sessionId } : { session: sessionId };
      if (shows(target)) return { ok: true, changed: false };
      await moveTo(target);
      return { ok: true, changed: true };
    } finally {
      switching = false;
      hub.publish();
    }
  };
  let stopping = false;
  const stop = () => {
    if (stopping) return;
    stopping = true;
    clearInterval(follower);
    ingest.close();
    hub.close();
    server.close();
    store.close();
    process.exit(0);
  };
  const stopIdle = async () => {
    logInfo("no claude session is running, stopping");
    watch2({ kind: "auto" });
    await recording;
    stop();
  };
  server.removeAllListeners("request");
  server.on("request", createHttpHandler({
    permits,
    outbox,
    leadSessionId: () => leadSessionId,
    hooks: createHookHandlers({
      store: live,
      permits,
      readOnly: cli.readOnly,
      leadSessionId: () => leadSessionId,
      publish: () => hub.publish(),
      onAgentActivity: (agent) => void ingest.drainAgent(agent),
      // Respond first: the hook's curl treats a dropped reply as a crash and
      // runs console-restart.sh, which would bring this console straight back.
      onSessionEnd: (sid) => setTimeout(() => {
        void readSessions(sessionsRoot).then((facts) => {
          facts.live.delete(sid);
          if (facts.live.size === 0) return stopIdle();
        }).catch((err) => logError("session end", err));
      }, 250)
    }),
    stream: hub,
    state: publish,
    readOnly: cli.readOnly,
    history: (agent) => transcriptHistory(store.replay(), agent),
    lineText: (agent, id) => transcriptLineText(store.replay(), agent, id),
    planTask: (n) => plans.task(n),
    // Only the lead session's own directory is searched: that is the session
    // the ingest scopes runs to, so a run on the frame is a run under it.
    workflowScript: async (runId) => {
      const known = new Set(foldWorkflows(store.replay()).map((run2) => run2.runId));
      const sessions = await readSessions(sessionsRoot);
      const dir = await sessionProjectDir(
        projectsRoot,
        leadSessionId ?? "",
        sessions.cwds.get(leadSessionId ?? "") ?? cli.cwd
      );
      return dir ? workflowScriptOf(dir, runId, known) : null;
    },
    selectTeam,
    selectSession,
    streamFor,
    generateBrief: async (sessionId) => {
      const state = publish();
      if (sessionId !== state.leadSessionId && sessionId !== state.teamName) return null;
      return briefs.generate({ agents: state.agents, tasks: state.tasks });
    },
    onShutdown: stop
  }));
  console.log(`team8 on http://127.0.0.1:${port}${cli.readOnly ? " (read-only)" : ""}`);
  let idleTicks = 0;
  const followRealTeam = async () => {
    if (switching) return;
    const gen = generation;
    const { rows, walk: walk2 } = await listLive(teamsRoot2, sessionsRoot, projectsRoot, currentTeam || currentSession);
    build = withInstalled(build, await installedVersion(cli.claudeHome));
    const mine = rows.find((r) => r.current);
    const facts = mine ? { sessionName: mine.title, branch: mine.branch, mode: mine.mode } : await leadFactsOf(currentTeam ? leadSessionId : currentSession);
    if (gen !== generation) return;
    leadFacts = facts;
    idleTicks = walk2.sessions.live.size === 0 ? idleTicks + 1 : 0;
    if (idleTicks >= IDLE_EXIT_TICKS) {
      await stopIdle();
      return;
    }
    const json2 = JSON.stringify(rows);
    if (json2 !== liveRowsJson) {
      liveRows = rows;
      liveRowsJson = json2;
      hub.publish();
    }
    const asked = watching;
    const target = await targetOf(walk2);
    if (switching || gen !== generation || watching !== asked || !target || shows(target)) return;
    switching = true;
    try {
      logInfo(`following ${"team" in target ? target.team : target.session}`);
      await moveTo(target);
    } catch (err) {
      logError("follow", err);
    } finally {
      switching = false;
      hub.publish();
    }
  };
  const follower = setInterval(() => {
    void followRealTeam();
    reapSecondaries();
  }, FOLLOW_INTERVAL_MS);
  follower.unref();
  void followRealTeam();
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
  return 0;
}
if (process.argv[1] && import.meta.url.endsWith(path13.basename(process.argv[1]))) {
  main(process.argv.slice(2)).then((code) => {
    process.exitCode = code;
  }).catch((err) => {
    logError("boot failed", err);
    process.exit(1);
  });
}
export {
  DEFAULT_PORT,
  FOLLOW_INTERVAL_MS,
  HEAD_WINDOW,
  IDLE_EXIT_TICKS,
  IDLE_GRACE_MS,
  SECONDARY_IDLE_MS,
  TAIL_WINDOW,
  discoverTeam,
  fencedSink,
  forkChainOf,
  listLive,
  main,
  parseArgs,
  parseShortstat,
  sessionProjectDir,
  toSessionRow,
  transcriptMeta,
  walkTeams,
  workflowScriptOf
};
