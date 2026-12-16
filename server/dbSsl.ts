/**
 * TLS policy for PostgreSQL.
 *
 * Managed providers (Render, Aiven, Neon) present certificate chains that do
 * not validate against the system CA store, so strict verification without
 * their CA bundle fails every connection with SELF_SIGNED_CERT_IN_CHAIN.
 *
 * Policy:
 * - DB_SSL_CA supplied: verify strictly (rejectUnauthorized unless
 *   DB_SSL_REJECT_UNAUTHORIZED=false explicitly opts out).
 * - No CA supplied: keep TLS encryption but do not reject on chain
 *   validation (rejectUnauthorized=false), matching drizzle.config.ts.
 *   Set DB_SSL_REJECT_UNAUTHORIZED=true only together with DB_SSL_CA.
 */
export function getDbSslConfig(options: { isLocal?: boolean; sslDisabled?: boolean } = {}) {
  if (options.isLocal || options.sslDisabled) return undefined;

  const ca = process.env.DB_SSL_CA?.replace(/\\n/g, "\n").trim();
  const rejectUnauthorized = ca
    ? process.env.DB_SSL_REJECT_UNAUTHORIZED !== "false"
    : process.env.DB_SSL_REJECT_UNAUTHORIZED === "true";

  return {
    rejectUnauthorized,
    ...(ca ? { ca } : {}),
  };
}
