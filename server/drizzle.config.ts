import { defineConfig } from "drizzle-kit";

if (!process.env.DATABASE_URL) {
  console.warn("DATABASE_URL not set - database operations may fail");
}

// Validate TLS certificates by default. Private-CA deployments can provide
// DB_SSL_CA; DB_SSL_REJECT_UNAUTHORIZED=false is the explicit opt-out.
function getSSLConfig() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) return false;

  if (databaseUrl.includes('sslmode=disable')) {
    return false;
  }

  try {
    const host = new URL(databaseUrl).hostname;
    if (host === 'localhost' || host === '127.0.0.1') return false;
  } catch {
    // Fall through to the secure default.
  }

  const ca = process.env.DB_SSL_CA?.replace(/\\n/g, '\n').trim();
  return {
    rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== 'false',
    ...(ca ? { ca } : {}),
  };
}

export default defineConfig({
  out: "./migrations",
  schema: "./shared/schema.ts",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL!,
    ssl: getSSLConfig()
  },
});
