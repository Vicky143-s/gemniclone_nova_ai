import { z } from 'zod';
import { ALLOWED_IMAGE_MIME_TYPES, MAX_IMAGE_BYTES } from './config.js';

const BASE64_PATTERN = /^[A-Za-z0-9+/=\r\n]+$/;

export function estimateBase64Bytes(base64) {
  const normalized = base64.replace(/\s+/g, '');
  const padding = normalized.endsWith('==') ? 2 : normalized.endsWith('=') ? 1 : 0;
  return Math.floor((normalized.length * 3) / 4) - padding;
}

const imageSchema = z
  .object({
    mimeType: z.enum(ALLOWED_IMAGE_MIME_TYPES),
    data: z
      .string()
      .min(4, 'Image payload is empty.')
      .max(8_000_000, 'Encoded image payload exceeds maximum allowed size.')
      .refine((val) => BASE64_PATTERN.test(val), 'Image data must be valid base64.')
      .refine(
        (val) => estimateBase64Bytes(val) <= MAX_IMAGE_BYTES,
        'Image size must be 5 MB or smaller.',
      ),
  })
  .strict();

const messageSchema = z
  .object({
    role: z.enum(['user', 'model']),
    text: z.string().max(32_000, 'Message text is too long.').default(''),
    image: imageSchema.optional(),
  })
  .strict()
  .refine(
    (msg) => msg.text.trim().length > 0 || Boolean(msg.image),
    'Each message must contain text or an image attachment.',
  );

export const chatRequestSchema = z
  .object({
    messages: z
      .array(messageSchema)
      .min(1, 'At least one message is required.')
      .max(40, 'Conversation history exceeds the 40-message request limit.'),
    search: z.boolean().default(false),
    model: z.string().trim().min(1).max(80).optional(),
  })
  .strict();

export function sanitizeHttpUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return null;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}
