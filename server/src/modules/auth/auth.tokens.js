import jsonwebtoken from 'jsonwebtoken';
import env from '../../config/env.js';

const JWT_ALGORITHM = 'HS256';

export const signAccessToken = (userId) =>
  jsonwebtoken.sign({ sub: userId.toString() }, env.jwtSecret, {
    algorithm: JWT_ALGORITHM,
    expiresIn: env.jwtExpiresIn,
    issuer: env.jwtIssuer,
    audience: env.jwtAudience,
  });

export const verifyAccessToken = (token) =>
  jsonwebtoken.verify(token, env.jwtSecret, {
    algorithms: [JWT_ALGORITHM],
    issuer: env.jwtIssuer,
    audience: env.jwtAudience,
  });
