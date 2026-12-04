import { z } from 'zod';
import { DateSchema } from './common.js';

export const DemoTimelineSchema = z.strictObject({
  date: DateSchema,
  delayed: z.boolean(),
  canAdvance: z.boolean(),
});

export const DemoTimelineActionSchema = z.strictObject({
  action: z.enum(['next', 'reset', 'toggle-delay']),
});
