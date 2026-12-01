const { EventEmitter } = require('node:events');

/**
 * Invokes an Express-style middleware/controller chain in-process without opening a TCP socket.
 */
async function runHandler(handlers, reqOverrides = {}) {
  const chain = Array.isArray(handlers) ? handlers : [handlers];
  const req = {
    method: 'POST',
    url: '/',
    originalUrl: reqOverrides.originalUrl || reqOverrides.url || '/',
    headers: {},
    cookies: {},
    params: {},
    query: {},
    body: {},
    ip: '127.0.0.1',
    socket: { remoteAddress: '127.0.0.1' },
    ...reqOverrides,
  };

  const res = new EventEmitter();
  res.statusCode = 200;
  res.locals = {};
  res.headers = {};
  res.cookies = {};
  res.clearedCookies = [];
  res.body = undefined;
  res.headersSent = false;

  res.status = (code) => {
    res.statusCode = code;
    return res;
  };
  res.setHeader = (name, val) => {
    res.headers[String(name).toLowerCase()] = val;
  };
  res.getHeader = (name) => res.headers[String(name).toLowerCase()];
  res.cookie = (name, val, options) => {
    res.cookies[name] = { value: val, options };
    return res;
  };
  res.clearCookie = (name, options) => {
    res.clearedCookies.push({ name, options });
    delete res.cookies[name];
    return res;
  };
  res.json = (payload) => {
    res.body = payload;
    res.headersSent = true;
    res.emit('finish');
    return res;
  };
  res.send = (payload) => {
    res.body = payload;
    res.headersSent = true;
    res.emit('finish');
    return res;
  };

  let idx = 0;
  const runNext = async (err) => {
    if (err) throw err;
    if (idx >= chain.length || res.headersSent) return;
    const fn = chain[idx++];
    let nextCalled = false;
    await fn(req, res, async (nextErr) => {
      nextCalled = true;
      await runNext(nextErr);
    });
    if (!nextCalled && !res.headersSent && idx < chain.length) {
      // Handler stopped the chain without calling next (expected on error response)
    }
  };

  await runNext();
  return { req, res, statusCode: res.statusCode, body: res.body, cookies: res.cookies };
}

/**
 * Tracks stubs created during a test and restores them all reliably in afterEach.
 */
function createStubRegistry() {
  const restores = [];
  return {
    stub(target, key, replacement) {
      const hadOwn = Object.prototype.hasOwnProperty.call(target, key);
      const original = target[key];
      target[key] = replacement;
      restores.push(() => {
        if (hadOwn) {
          target[key] = original;
        } else {
          delete target[key];
        }
      });
      return replacement;
    },
    restoreAll() {
      while (restores.length > 0) {
        restores.pop()();
      }
    },
  };
}

/**
 * Helper to create a Mongoose-like query object supporting `.select()`, `.setOptions()`, `.lean()`, `.sort()`.
 */
function makeQuery(resolvedValue) {
  const q = {
    options: {},
    setOptions(opts) {
      Object.assign(q.options, opts);
      return q;
    },
    select() {
      return q;
    },
    sort() {
      return q;
    },
    limit() {
      return q;
    },
    skip() {
      return q;
    },
    populate() {
      return q;
    },
    lean() {
      return q;
    },
    then(onFulfilled, onRejected) {
      return Promise.resolve(resolvedValue).then(onFulfilled, onRejected);
    },
  };
  return q;
}

module.exports = {
  runHandler,
  createStubRegistry,
  makeQuery,
};
