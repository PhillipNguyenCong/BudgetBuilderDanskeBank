import { corroboratedCategory } from '@budget-builder/budget-core';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const choice = z.enum(['GROCERIES', 'FUN', 'REVIEW']);
export type Classifier = (labels: string[], signal: AbortSignal) => Promise<unknown>;
const worker = fileURLToPath(new URL('../../../agent/worker.py', import.meta.url));
const python = fileURLToPath(new URL('../../../agent/.venv/bin/python', import.meta.url));
let running = false;

// No inherited backend credentials, file paths from clients, shell or model logs.
export const localClassifier: Classifier = async (labels, signal) => {
  if (running) throw new Error('Agent busy');
  running = true;
  try {
    return await new Promise((resolve, reject) => {
      const child = execFile(
        python,
        ['-I', worker],
        {
          signal,
          timeout: 35000,
          maxBuffer: 16384,
          env: { PATH: '/usr/bin:/bin', LANG: 'en_US.UTF-8', PYTHONNOUSERSITE: '1' },
        },
        (error, stdout) => {
          if (error) return reject(new Error('Agent unavailable'));
          try {
            resolve(JSON.parse(stdout));
          } catch {
            reject(new Error('Invalid result'));
          }
        },
      );
      child.stdin?.on('error', () => {}).end(JSON.stringify(labels));
    });
  } finally {
    running = false;
  }
};

export const merchantLabel = (value: { merchant: string; text: string }) =>
  (value.merchant.trim() || value.text)
    .normalize('NFKC')
    .replace(/[^\p{L} ]/gu, ' ')
    .replace(/\s+/gu, ' ')
    .trim()
    .slice(0, 80)
    .toLowerCase();

export async function classifyLabels(
  labels: string[],
  signal: AbortSignal,
  classifier?: Classifier,
) {
  const batch = [...new Set(labels.filter(Boolean))].slice(0, 24);
  const result = new Map<string, 'GROCERIES' | 'FUN'>();
  if (!batch.length) return { source: 'RULES' as const, result };
  if (classifier)
    try {
      const choices = z
        .array(choice)
        .length(batch.length)
        .parse(await classifier(batch, signal));
      choices.forEach((value, i) => {
        const label = batch[i]!;
        const supported = corroboratedCategory(label, value);
        if (supported) result.set(label, supported);
      });
      return { source: 'LOCAL_AGENT' as const, result };
    } catch {
      /* Abstain on timeout, malformed responses or unavailable inference. */
    }
  return { source: 'UNAVAILABLE' as const, result };
}
