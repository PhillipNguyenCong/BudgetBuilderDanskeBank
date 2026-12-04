import { z } from 'zod';

export type MerchantFeatures = {
  merchant: string;
  text: string;
  oere: number;
  mcc?: string | undefined;
};
export type Category = 'GROCERIES' | 'FUN';
type MerchantTrainingExample = MerchantFeatures & { category: Category };

const CategoryStatsSchema = z.strictObject({
  counts: z.array(z.tuple([z.string().min(1), z.number().int().positive()])),
  prior: z.number().finite().max(0),
  denominator: z.number().finite().positive(),
});
const ModelSchema = z.strictObject({
  version: z.literal('merchant-text-amount-nb-v2'),
  includeAmount: z.boolean(),
  includeCharacterFeatures: z.boolean().optional(),
  smoothing: z.number().finite().positive(),
  marginThreshold: z.number().finite().positive(),
  categoryStats: z.strictObject({ GROCERIES: CategoryStatsSchema, FUN: CategoryStatsSchema }),
});
type MerchantModel = z.infer<typeof ModelSchema>;

export const categories = ['GROCERIES', 'FUN'] as const;

export const merchantKey = (merchant: string) =>
  merchant
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '');

const tokenize = (text: string) => [
  ...new Set(
    text
      .normalize('NFKC')
      .toLowerCase()
      .match(/[\p{L}\p{N}]+/gu) ?? [],
  ),
];

function amountBucket(oere: number): string {
  const kroner = oere / 100;
  if (kroner < 75) return 'amt:xs';
  if (kroner < 200) return 'amt:sm';
  if (kroner < 400) return 'amt:md';
  return 'amt:lg';
}

function extractFeatures(
  example: MerchantFeatures,
  includeAmount: boolean,
  includeCharacterFeatures = false,
): string[] {
  const merchantTokens = tokenize(example.merchant).map((token) => `m:${token}`);
  const words = tokenize(example.text);
  const textTokens = words.map((token) => `t:${token}`);
  const trigrams = includeCharacterFeatures
    ? words.flatMap((word) =>
        Array.from(
          { length: Math.max(0, word.length - 2) },
          (_, index) => `tri:${word.slice(index, index + 3)}`,
        ),
      )
    : [];
  const exactMerchant = merchantKey(example.merchant);
  return [
    ...new Set([
      ...(exactMerchant ? [`m_exact:${exactMerchant}`] : []),
      ...merchantTokens,
      ...textTokens,
      ...trigrams,
      ...(example.mcc ? [`mcc:${example.mcc}`] : []),
      ...(includeAmount ? [amountBucket(example.oere)] : []),
    ]),
  ];
}

export function trainMerchantModel(
  rows: readonly MerchantTrainingExample[],
  includeAmount = true,
  includeCharacterFeatures = false,
): MerchantModel {
  const smoothing = 0.5;
  const marginThreshold = 0.35;
  const featureVocab = new Set<string>();
  const rowFeatures = rows.map((row) => {
    const features = extractFeatures(row, includeAmount, includeCharacterFeatures);
    for (const f of features) featureVocab.add(f);
    return { category: row.category, features };
  });

  const vocabSize = Math.max(featureVocab.size, 1);
  const categoryStats = Object.fromEntries(
    categories.map((category) => {
      const group = rowFeatures.filter((row) => row.category === category);
      const counts = new Map<string, number>();
      let totalFeatureOccurrences = 0;
      for (const row of group) {
        for (const f of row.features) {
          counts.set(f, (counts.get(f) ?? 0) + 1);
          totalFeatureOccurrences++;
        }
      }
      return [
        category,
        {
          counts: [...counts.entries()],
          prior: Math.log(
            (group.length + smoothing) / (rows.length + smoothing * categories.length),
          ),
          denominator: totalFeatureOccurrences + smoothing * vocabSize,
        },
      ];
    }),
  ) as MerchantModel['categoryStats'];
  return {
    version: 'merchant-text-amount-nb-v2',
    includeAmount,
    includeCharacterFeatures,
    smoothing,
    marginThreshold,
    categoryStats,
  };
}

export function merchantPredictor(input: unknown, knownMerchantsOnly = false) {
  const { includeAmount, includeCharacterFeatures, smoothing, marginThreshold, categoryStats } =
    ModelSchema.parse(input);
  const countsByCategory = new Map(
    categories.map((category) => [category, new Map(categoryStats[category].counts)]),
  );

  const knownMerchantKeys = new Set(
    categories.flatMap((category) =>
      categoryStats[category].counts
        .map(([feature]) => feature)
        .filter((feature) => feature.startsWith('m_exact:')),
    ),
  );
  return (example: MerchantFeatures): Category | null => {
    if (knownMerchantsOnly && !knownMerchantKeys.has(`m_exact:${merchantKey(example.merchant)}`))
      return null;
    const features = extractFeatures(example, includeAmount, includeCharacterFeatures).filter(
      (feature) =>
        !feature.startsWith('mcc:') ||
        categories.some((category) => countsByCategory.get(category)!.has(feature)),
    );
    if (features.length === 0) return null;

    // Average log-likelihood per feature so longer descriptions don't artificially inflate margins
    const scores = categories.map((category) => {
      const { prior, denominator } = categoryStats[category];
      const counts = countsByCategory.get(category)!;
      const logLikelihood = features.reduce((sum, feature) => {
        const count = counts.get(feature) ?? 0;
        return sum + Math.log((count + smoothing) / denominator);
      }, 0);
      return prior + logLikelihood / features.length;
    });

    const margin = scores[0]! - scores[1]!;
    return Math.abs(margin) < marginThreshold ? null : margin > 0 ? 'GROCERIES' : 'FUN';
  };
}
