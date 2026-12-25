const EXPECTED_DB_NAME = 'rpp_aquatics_dev';
const ALLOWED_LOCAL_HOSTNAMES = new Set(['localhost', '127.0.0.1', '::1']);

const invalid = (reason) => ({ valid: false, reason });

export const validateDevSeedMongoUri = (mongoUri) => {
  if (typeof mongoUri !== 'string' || mongoUri.length === 0) {
    return invalid('A MongoDB URI is required.');
  }

  let parsedUrl;

  try {
    parsedUrl = new URL(mongoUri);
  } catch {
    return invalid('The MongoDB URI is malformed.');
  }

  if (parsedUrl.protocol !== 'mongodb:') {
    return invalid('Only mongodb:// URIs are allowed for the development seed.');
  }

  const authorityStart = mongoUri.indexOf('://') + 3;
  const remainingUri = mongoUri.slice(authorityStart);
  const authorityEnd = remainingUri.search(/[/?#]/);
  const authority = authorityEnd === -1 ? remainingUri : remainingUri.slice(0, authorityEnd);
  const hostPort = authority.slice(authority.lastIndexOf('@') + 1);
  const localAuthority = /^(localhost|127\.0\.0\.1|\[::1\])(?::(\d+))?$/i.exec(hostPort);

  if (!localAuthority) {
    return invalid('The development seed only allows localhost, 127.0.0.1, or ::1.');
  }

  const port = localAuthority[2] === undefined ? null : Number(localAuthority[2]);

  if (port !== null && (!Number.isInteger(port) || port < 1 || port > 65535)) {
    return invalid('The MongoDB URI has an invalid local port.');
  }

  const hostname = localAuthority[1].toLowerCase().replace(/^\[|\]$/g, '');

  if (!ALLOWED_LOCAL_HOSTNAMES.has(hostname) || parsedUrl.hash) {
    return invalid('The development seed only allows localhost, 127.0.0.1, or ::1.');
  }

  if ([...parsedUrl.searchParams.keys()].some((key) => key.toLowerCase() === 'dbname')) {
    return invalid('The MongoDB URI must not override the database name with a dbName option.');
  }

  const pathSegments = parsedUrl.pathname.split('/').filter(Boolean);

  if (pathSegments.length !== 1) {
    return invalid(`The MongoDB URI must select the ${EXPECTED_DB_NAME} database.`);
  }

  let databaseName;

  try {
    databaseName = decodeURIComponent(pathSegments[0]);
  } catch {
    return invalid('The MongoDB URI database name is malformed.');
  }

  if (databaseName !== EXPECTED_DB_NAME) {
    return invalid(`The MongoDB URI must select the ${EXPECTED_DB_NAME} database.`);
  }

  return { valid: true, databaseName };
};
