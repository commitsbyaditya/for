import Anthropic from '@anthropic-ai/sdk';

// Default model for both vision forensics and agentic reasoning.
// claude-opus-4-8 is the latest, most capable model (1M context).
export const MODEL = 'claude-opus-4-8';

let client: Anthropic | null = null;

/** True when an API key is configured. When false, callers use the rule-based fallback. */
export function aiEnabled(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

/** Lazily construct a single shared client. Throws only if used while disabled. */
export function getClient(): Anthropic {
  if (!aiEnabled()) {
    throw new Error('ANTHROPIC_API_KEY not set — AI features disabled.');
  }
  if (!client) {
    client = new Anthropic(); // reads ANTHROPIC_API_KEY from env
  }
  return client;
}
