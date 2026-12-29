import { demoData } from './demo-data.js';

const history = [
  {
    month: '2025-12',
    groceries: [1450, 1250, 990],
    fuel: 710,
    fare: 320,
    fun: 950,
    venue: 'Winter Market',
    outing: 540,
  },
  {
    month: '2026-01',
    groceries: [1100, 990, 880],
    fuel: 530,
    fare: 210,
    fun: 580,
    venue: 'Fjord Museum',
    outing: 320,
  },
  {
    month: '2026-02',
    groceries: [1130, 980, 920],
    fuel: 580,
    fare: 250,
    fun: 640,
    venue: 'Opera House',
    outing: 480,
  },
  {
    month: '2026-03',
    groceries: [1210, 1030, 1020],
    fuel: 620,
    fare: 270,
    fun: 760,
    venue: 'Park Bowling',
    outing: 410,
  },
  {
    month: '2026-04',
    groceries: [1240, 990, 940],
    fuel: 560,
    fare: 310,
    fun: 670,
    venue: 'Marina Cafe',
    outing: 360,
  },
  {
    month: '2026-05',
    groceries: [1290, 1150, 960],
    fuel: 650,
    fare: 300,
    fun: 780,
    venue: 'Harbour Theatre',
    outing: 440,
  },
  {
    month: '2026-06',
    groceries: [1380, 1080, 970],
    fuel: 680,
    fare: 290,
    fun: 810,
    venue: 'Summer Festival',
    outing: 520,
  },
  {
    month: '2026-07',
    groceries: [1320, 980, 910],
    fuel: 540,
    fare: 240,
    fun: 620,
    venue: 'Havnebad Cafe',
    outing: 380,
  },
  {
    month: '2026-08',
    groceries: [1180, 1050, 940],
    fuel: 610,
    fare: 280,
    fun: 690,
    venue: 'Atlas Bowling',
    outing: 420,
  },
  {
    month: '2026-09',
    groceries: [1270, 970, 1080],
    fuel: 600,
    fare: 260,
    fun: 660,
    venue: 'Lygten Theatre',
    outing: 470,
  },
  {
    month: '2026-10',
    groceries: [1220, 1130, 1040],
    fuel: 570,
    fare: 320,
    fun: 730,
    venue: 'Kanal Restaurant',
    outing: 510,
  },
  {
    month: '2026-11',
    groceries: [1360, 920, 980],
    fuel: 630,
    fare: 310,
    fun: 650,
    venue: 'Stjerne Cinema',
    outing: 390,
  },
].flatMap(({ month, groceries, fuel, fare, fun, venue, outing }) =>
  [
    { day: '01', amount: 9200, label: 'Husleje' },
    { day: '05', amount: groceries[0]!, label: 'Netto' },
    { day: '07', amount: 600, label: 'Indboforsikring' },
    { day: '08', amount: fare, label: 'DSB APP' },
    { day: '10', amount: outing, label: venue },
    { day: '13', amount: groceries[1]!, label: 'Rema 1000' },
    { day: '17', amount: fuel, label: 'Benzin' },
    { day: '21', amount: fun, label: 'Nordisk Film' },
    { day: '26', amount: groceries[2]!, label: 'Lidl' },
  ].map(({ day, amount, label }) => ({
    id: 'history-' + month + '-' + day,
    bookedOn: `${month}-${day}`,
    amount: -amount,
    label,
  })),
);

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
        { bookedOn: '2026-12-05', amount: -200, label: 'MobilePay · Mikkel' },
        { bookedOn: '2026-12-07', amount: -600, label: 'Indboforsikring' },
        { bookedOn: '2026-12-08', amount: -575, label: 'Benzin' },
        { bookedOn: '2026-12-09', amount: -145, label: 'Bakken Bowling' },
      ];
      return {
        ...demoData,
        meta: { generatedAt, period: { from: '2025-12-01', to: coveredThrough } },
        account: { id: demoData.account.id, name: demoData.account.name, currency: 'DKK' },
        transactions: {
          isSuccess: true,
          items: [
            ...demoData.transactions.items.filter((tx) => tx.direction === 'CREDIT'),
            ...history,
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
