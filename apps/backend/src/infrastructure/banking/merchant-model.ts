import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { merchantPredictor } from '@budget-builder/budget-core';
import { z } from 'zod';

const ReleaseSchema = z.strictObject({
  model: z.unknown(),
  datasetSha256: z.string().regex(/^[a-f0-9]{64}$/),
  improved: z.literal(true),
  scope: z.literal('known-merchants').optional(),
  holdoutSha256: z
    .string()
    .regex(/^[a-f0-9]{64}$/)
    .optional(),
});

export function loadMerchantRelease(path: string) {
  try {
    const serialized = readFileSync(path, 'utf8');
    const release = ReleaseSchema.parse(JSON.parse(serialized));
    return {
      predict: merchantPredictor(release.model, release.scope === 'known-merchants'),
      version: createHash('sha256').update(serialized).digest('hex'),
    };
  } catch {
    throw new Error(
      'MERCHANT_MODEL_FILE must point to a valid model export with passing evaluation.',
    );
  }
}
