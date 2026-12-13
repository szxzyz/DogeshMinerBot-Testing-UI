/**
 * TLS policy for PostgreSQL.
 *
 * Certificate validation is enabled by default. Managed providers with a
 * private CA can supply the PEM bundle through DB_SSL_CA (literal newlines or
 * escaped `\n`). Setting DB_SSL_REJECT_UNAUTHORIZED=false is an explicit,
 * documented opt-out for deployments that cannot validate the chain.
 */
export function getDbSslConfig(options: { isLocal?: boolean; sslDisabled?: boolean } = {}) {
  if (options.isLocal || options.sslDisabled) return undefined;

  const ca = process.env.DB_SSL_CA?.replace(/\\n/g, "\n").trim();
  const rejectUnauthorized = process.env.DB_SSL_REJECT_UNAUTHORIZED !== "false";

  return {
    rejectUnauthorized,
    ...(ca ? { ca } : {}),
  };
}
