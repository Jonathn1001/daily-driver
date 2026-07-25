/**
 * A test run should surface an unreachable database immediately, with the
 * driver's own error, rather than after ten retries. The app default stays at
 * ten, which is what a server waiting on a still-starting database needs.
 */
process.env.DB_RETRY_ATTEMPTS = process.env.DB_RETRY_ATTEMPTS ?? '0';
