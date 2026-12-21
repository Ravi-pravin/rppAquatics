import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { parseEnvConfig } from './envValidation.js';

const currentDirectory = path.dirname(fileURLToPath(import.meta.url));
const serverRoot = path.resolve(currentDirectory, '../..');

const resolveEnvFilePath = () => {
  if (process.env.ENV_FILE) {
    return path.resolve(serverRoot, process.env.ENV_FILE);
  }

  const localEnvPath = path.resolve(serverRoot, '.env.local');
  if (fs.existsSync(localEnvPath)) {
    return localEnvPath;
  }

  return path.resolve(serverRoot, '.env');
};

dotenv.config({ path: resolveEnvFilePath(), quiet: true });

const result = parseEnvConfig(process.env);

if (!result.success) {
  const details = result.errors.map((issue) => `- ${issue}`).join('\n');
  console.error(
    `Invalid environment configuration:\n${details}\nCheck server/.env against server/.env.example.`
  );
  process.exit(1);
}

export default result.env;
