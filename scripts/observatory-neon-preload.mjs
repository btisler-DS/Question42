import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const require = createRequire(resolve(process.cwd(), 'package.json'));
const driver = '@neondatabase/serverless';
const esm = await import(pathToFileURL(resolve(dirname(require.resolve(driver)), 'index.mjs')));
const endpoint = process.env.Q42_TEST_SQL_ENDPOINT;
if (!/^http:\/\/127\.0\.0\.1:\d+\/sql$/.test(endpoint ?? '') ||
    new URL(process.env.DATABASE_URL).hostname !== 'db.observatory-preview.invalid') {
  throw new Error('The Observatory preview requires its isolated SQL relay.');
}
for (const { neonConfig } of [require(driver), esm]) neonConfig.fetchEndpoint = endpoint;
const nativeFetch = globalThis.fetch;
globalThis.fetch = (input, init) => {
  const address = new URL(typeof input === 'string' || input instanceof URL ? input : input.url);
  return nativeFetch(address.hostname === 'api.observatory-preview.invalid' && address.pathname === '/sql' ? endpoint : input, init);
};
