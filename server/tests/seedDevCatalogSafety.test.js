import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { validateDevSeedMongoUri } from '../scripts/seedDevCatalogSafety.js';

describe('development catalog seed MongoDB URI validation', () => {
  it('accepts the required database on explicitly allowed local hosts', () => {
    for (const host of ['localhost', '127.0.0.1', '[::1]']) {
      const result = validateDevSeedMongoUri(`mongodb://${host}:27017/rpp_aquatics_dev`);
      assert.deepEqual(result, { valid: true, databaseName: 'rpp_aquatics_dev' });
    }
  });

  it('rejects remote hosts, including Atlas, even with the expected database name', () => {
    for (const uri of [
      'mongodb://db.example.com:27017/rpp_aquatics_dev',
      'mongodb+srv://cluster.example.mongodb.net/rpp_aquatics_dev',
      'mongodb://localhost:27017,db.example.com:27017/rpp_aquatics_dev',
      'mongodb://localhost.evil.example:27017/rpp_aquatics_dev',
    ]) {
      assert.equal(validateDevSeedMongoUri(uri).valid, false);
    }
  });

  it('rejects unsupported URI schemes, invalid database names, and database overrides', () => {
    for (const uri of [
      'mongodb+srv://localhost/rpp_aquatics_dev',
      'mongodb://localhost:27017/production',
      'mongodb://localhost:27017/rpp_aquatics_dev?dbName=production',
      'mongodb://localhost:27017/',
    ]) {
      assert.equal(validateDevSeedMongoUri(uri).valid, false);
    }
  });

  it('fails closed for missing and malformed URIs', () => {
    for (const uri of ['', undefined, 'not a MongoDB URI']) {
      assert.equal(validateDevSeedMongoUri(uri).valid, false);
    }
  });
});
