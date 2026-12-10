const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { getAllowedOrigins, isOriginAllowed } = require('../src/utils/corsOrigins');

describe('CORS allowed origins normalization', () => {
  it('accepts bare domains like karyoflow.com and resolves both apex and www https origins', () => {
    const env = {
      NODE_ENV: 'production',
      CLIENT_URL: 'karyoflow.com',
      CORS_ALLOWED_ORIGINS: '"https://app.karyoflow.com/", https://karyoflow.kumardevashish.in/dashboard',
    };

    const allowed = getAllowedOrigins(env);
    assert.ok(allowed.includes('https://karyoflow.com'));
    assert.ok(allowed.includes('https://www.karyoflow.com'));
    assert.ok(allowed.includes('https://app.karyoflow.com'));
    assert.ok(allowed.includes('https://karyoflow.kumardevashish.in'));

    assert.equal(isOriginAllowed('https://karyoflow.com', env), true);
    assert.equal(isOriginAllowed('https://www.karyoflow.com', env), true);
    assert.equal(isOriginAllowed('https://evil.example.com', env), false);
    assert.equal(isOriginAllowed('http://localhost:3000', env), false);
  });

  it('allows apex when www origin is configured and rejects unknown origins in production', () => {
    const env = {
      NODE_ENV: 'production',
      CLIENT_URL: 'https://www.karyoflow.com/',
      SITE_URL: 'https://karyoflow.com',
      CORS_ALLOWED_ORIGINS: '',
    };

    assert.equal(isOriginAllowed('https://karyoflow.com', env), true);
    assert.equal(isOriginAllowed('https://www.karyoflow.com', env), true);
    assert.equal(isOriginAllowed('https://other-site.com', env), false);
  });
});
