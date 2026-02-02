import type { GenieContext } from '../../shared/types.js';

/**
 * Build system context string to prepend to user prompts.
 * This maintains scope (tenant, catalogs, schemas, etc.) for Genie.
 * Returns empty string when context is empty.
 */
export function buildContextPrefix(ctx: GenieContext): string {
  const parts: string[] = [];
  if (ctx.tenant_id != null) parts.push(`tenant_id: ${ctx.tenant_id}`);
  if (ctx.allowed_catalogs?.length) parts.push(`allowed_catalogs: ${ctx.allowed_catalogs.join(', ')}`);
  if (ctx.allowed_schemas?.length) parts.push(`allowed_schemas: ${ctx.allowed_schemas.join(', ')}`);
  if (ctx.time_range) parts.push(`time_range: ${ctx.time_range}`);
  if (ctx.user_role) parts.push(`user_role: ${ctx.user_role}`);
  if (ctx.metrics?.length) parts.push(`metrics: ${ctx.metrics.join(', ')}`);
  if (parts.length === 0) return '';
  return '[Context] ' + parts.join(' | ') + '\n\n';
}

/**
 * Inject context into user prompt before sending to Genie.
 * If context is empty, returns only the user prompt.
 */
export function injectContext(userPrompt: string, context: GenieContext): string {
  const prefix = buildContextPrefix(context);
  return prefix ? prefix + `User question: ${userPrompt}` : userPrompt;
}
