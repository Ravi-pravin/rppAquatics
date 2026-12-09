import { z } from 'zod';
import env from '../src/config/env.js';
import { connectToDatabase, disconnectFromDatabase } from '../src/config/db.js';
import User from '../src/modules/users/user.model.js';
import { redactSensitiveData } from '../src/utils/redact.js';

const adminSchema = z.object({
  ADMIN_NAME: z
    .string()
    .trim()
    .min(2, 'ADMIN_NAME must be at least 2 characters')
    .max(80, 'ADMIN_NAME must be at most 80 characters'),
  ADMIN_EMAIL: z
    .string()
    .trim()
    .toLowerCase()
    .max(254, 'ADMIN_EMAIL must be at most 254 characters')
    .email('ADMIN_EMAIL must be a valid email address'),
  ADMIN_PASSWORD: z
    .string()
    .min(8, 'ADMIN_PASSWORD must be at least 8 characters')
    .refine((value) => Buffer.byteLength(value, 'utf8') <= 72, {
      message: 'ADMIN_PASSWORD must be at most 72 bytes',
    }),
});

const printIssues = (issues) =>
  issues.map((issue) => `- ${issue.path.join('.') || 'ENV'}: ${issue.message}`).join('\n');

const provisionAdmin = async () => {
  const parsed = adminSchema.safeParse(process.env);

  if (!parsed.success) {
    console.error(
      `Invalid admin provisioning configuration:\n${printIssues(parsed.error.issues)}\n` +
        'Set ADMIN_NAME, ADMIN_EMAIL and ADMIN_PASSWORD in the environment.'
    );
    process.exitCode = 1;
    return;
  }

  const { ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD } = parsed.data;

  await connectToDatabase();

  const existingUser = await User.findOne({ email: ADMIN_EMAIL });

  if (existingUser) {
    console.log(
      `An account with email ${ADMIN_EMAIL} already exists. Its role and password were left unchanged.`
    );
    return;
  }

  try {
    await User.create({
      name: ADMIN_NAME,
      email: ADMIN_EMAIL,
      password: ADMIN_PASSWORD,
      role: 'admin',
      isActive: true,
    });

    console.log(`Admin account provisioned for ${ADMIN_EMAIL}.`);
  } catch (error) {
    if (error?.code === 11000) {
      console.log(
        `An account with email ${ADMIN_EMAIL} already exists. Its role and password were left unchanged.`
      );
      return;
    }

    throw error;
  }
};

try {
  await provisionAdmin();
} catch (error) {
  console.error(
    `Admin provisioning failed: ${redactSensitiveData(error?.message || String(error), [
      env.mongodbUri,
      env.jwtSecret,
      process.env.ADMIN_PASSWORD,
    ])}`
  );
  process.exitCode = 1;
} finally {
  await disconnectFromDatabase().catch(() => {});
}
