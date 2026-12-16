import { defineConfig } from "drizzle-kit";

if (!process.env.DATABASE_URL) {
  console.warn("DATABASE_URL not set - database operations may fail");
}

// Managed Postgres (Render/Aiven/Neon) chains do not validate against the
// system CA store; verify strictly only when DB_SSL_CA is supplied
// (DB_SSL_REJECT_UNAUTHORIZED=false opts out even then). See server/dbSsl.ts.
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
    rejectUnauthorized: ca
      ? process.env.DB_SSL_REJECT_UNAUTHORIZED !== 'false'
      : process.env.DB_SSL_REJECT_UNAUTHORIZED === 'true',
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
