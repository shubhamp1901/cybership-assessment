import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const ConfigSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  LOG_LEVEL: z.enum(['error', 'warn', 'info', 'debug']).default('info'),
  UPS: z.object({
    CLIENT_ID: z.string().default('test-client-id'),
    CLIENT_SECRET: z.string().default('test-client-secret'),
    ACCOUNT_NUMBER: z.string().default('test-account'),
    BASE_URL: z.string().default('https://wwwcie.ups.com/api'),
  }),
});

const configRaw = {
  NODE_ENV: process.env.NODE_ENV,
  LOG_LEVEL: process.env.LOG_LEVEL,
  UPS: {
    CLIENT_ID: process.env.UPS_CLIENT_ID,
    CLIENT_SECRET: process.env.UPS_CLIENT_SECRET,
    ACCOUNT_NUMBER: process.env.UPS_ACCOUNT_NUMBER,
    BASE_URL: process.env.UPS_BASE_URL,
  },
};

const parsed = ConfigSchema.safeParse(configRaw);

if (!parsed.success) {
  console.error('❌ Invalid configuration:', parsed.error.format());
  process.exit(1);
}

export const config = parsed.data;
