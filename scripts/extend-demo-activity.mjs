// Run with --env-file=apps/backend/.env against the approved September demo export.
import { readFile, writeFile } from 'node:fs/promises';

const output = process.argv[2];
const input = process.env.BANK_DATA_FILE;
if (!input || !output) throw new Error('Provide BANK_DATA_FILE and a new local output path.');

const data = JSON.parse(await readFile(input, 'utf8'));
if (data.meta?.period?.to !== '2026-09-03' || !Array.isArray(data.transactions?.items)) {
  throw new Error('Expected the approved demo snapshot ending 2026-09-03.');
}

const records = [];
function add(date, label, amount, status = 'BOOKED') {
  records.push({
    id: `synthetic-extension-${date}-${records.length + 1}`,
    bookedOn: date,
    direction: amount > 0 ? 'CREDIT' : 'DEBIT',
    amount: { value: amount, currency: 'DKK' },
    originalTransactionText: label,
    status,
  });
}

for (const month of ['09', '10', '11']) {
  if (month !== '09') add(`2026-${month}-01`, 'Husleje', -8500);
  add(`2026-${month}-05`, 'Bilforsikring', -560);
  add(`2026-${month}-08`, 'Netflix', -129);
  for (const [day, amount] of [
    ['05', 380],
    ['09', 620],
    ['14', 315],
    ['19', 555],
    ['24', 410],
  ]) {
    add(`2026-${month}-${day}`, 'NETTO Groceries', -amount);
  }
  add(`2026-${month}-12`, 'Cinema Fun budget', -240);
  add(`2026-${month}-22`, 'Restaurant Fun budget', -570);
  add(`2026-${month}-27`, 'Benzin', -450);
  add(`2026-${month}-30`, 'Salary', 31250);
}
add('2026-11-30', 'Groceries', -250, 'PENDING');

data.meta.period.to = '2026-11-30';
data.meta.generatedAt = '2026-11-30T12:00:00Z';
data.transactions.items.push(...records);
await writeFile(output, JSON.stringify(data), { flag: 'wx', mode: 0o600 });
console.log(`Added ${records.length} synthetic transactions through 2026-11-30.`);
