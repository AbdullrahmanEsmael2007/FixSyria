// CLI-only progress output; API runtime uses the shared structured logger.
export function logger(message: string) { process.stdout.write(`${message}\n`); }
