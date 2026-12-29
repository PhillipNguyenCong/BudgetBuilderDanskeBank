import { demoData } from './demo-data.js';

export function createDemoTimeline() {
  let day = 1;
  let delayed = false;
  const date = () => `2026-12-${String(day).padStart(2, '0')}`;
  return {
    clock: () => new Date(date() + 'T12:00:00Z'),
    state: () => ({ date: date(), delayed, canAdvance: day < 31 }),
    change(action: 'next' | 'reset' | 'toggle-delay') {
      if (action === 'reset') {
        day = 1;
        delayed = false;
      } else if (action === 'next') day = Math.min(31, day + 1);
      else delayed = !delayed;
    },
    async load() {
      const coveredThrough = delayed ? '2026-11-30' : date();
      const generatedAt = coveredThrough + 'T12:00:00Z';
      const purchases = [
        { bookedOn: '2026-12-02', amount: -320, label: 'Netto' },
        { bookedOn: '2026-12-03', amount: -49.5, label: 'DSB APP' },
        { bookedOn: '2026-12-04', amount: -180, label: 'Cinema' },
        { bookedOn: '2026-12-07', amount: -600, label: 'Indboforsikring' },
      ];
      return {
        ...demoData,
        meta: { generatedAt, period: { ...demoData.meta.period, to: coveredThrough } },
        account: { id: demoData.account.id, name: demoData.account.name, currency: 'DKK' },
        transactions: {
          isSuccess: true,
          items: [
            ...demoData.transactions.items.filter((tx) => tx.direction === 'CREDIT'),
            ...['09', '10', '11']
              .flatMap((month) => [
                {
                  id: 'netto-' + month,
                  bookedOn: `2026-${month}-05`,
                  amount: -2300,
                  label: 'Netto',
                },
                {
                  id: 'insurance-' + month,
                  bookedOn: `2026-${month}-07`,
                  amount: -600,
                  label: 'Indboforsikring',
                },
                {
                  id: 'transport-' + month,
                  bookedOn: `2026-${month}-08`,
                  amount: month === '09' ? -86.11 : month === '10' ? -120 : -99,
                  label: month === '09' ? 'UBER BV' : 'DSB APP',
                },
                {
                  id: 'leisure-' + month,
                  bookedOn: `2026-${month}-10`,
                  amount: month === '09' ? -180 : month === '10' ? -240 : -125,
                  label: month === '09' ? 'Cinema' : month === '10' ? 'Theatre' : 'Cafe',
                },
              ])
              .map(({ id, ...purchase }) => ({ ...purchase, id })),
            ...purchases
              .filter((purchase) => purchase.bookedOn <= coveredThrough)
              .map((purchase) => ({ ...purchase, id: 'timeline-' + purchase.bookedOn })),
          ].map((tx) =>
            'label' in tx
              ? {
                  id: tx.id,
                  bookedOn: tx.bookedOn,
                  status: 'BOOKED',
                  direction: 'DEBIT',
                  amount: { value: tx.amount, currency: 'DKK' },
                  originalTransactionText: tx.label,
                }
              : tx,
          ),
        },
        payments: { isSuccess: true, items: [] },
      };
    },
  };
}
