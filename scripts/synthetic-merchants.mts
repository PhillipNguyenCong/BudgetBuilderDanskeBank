export const syntheticExamples: {
  merchant: string;
  text: string;
  category: 'GROCERIES' | 'FUN';
  oere: number;
  mcc?: string | undefined;
}[] = [
  { merchant: 'Netto', text: 'Netto Dagligvarer', category: 'GROCERIES', oere: 19000 },
  { merchant: 'Lidl', text: 'Lidl Dagligvarer', category: 'GROCERIES', oere: 11000 },
  { merchant: 'Test Market', text: 'Test Market Dagligvarer', category: 'GROCERIES', oere: 4200 },
  { merchant: 'Matas', text: 'Matas Butik', category: 'FUN', oere: 30000 },
  { merchant: 'IKEA', text: 'IKEA Butik', category: 'FUN', oere: 67000 },
  { merchant: 'Test Shop', text: 'Test Shop Butik', category: 'FUN', oere: 5500 },
  { merchant: 'Test Food Hall', text: 'Test Food Hall Butik', category: 'GROCERIES', oere: 9900 },
  { merchant: 'Føtex', text: 'Føtex Dagligvarer', category: 'GROCERIES', oere: 25000 },
  { merchant: 'Magasin', text: 'Magasin Butik', category: 'FUN', oere: 45000 },
  {
    merchant: 'Test Supermarket',
    text: 'Test Supermarket Dagligvarer',
    category: 'GROCERIES',
    oere: 8000,
  },
  {
    merchant: 'Test Department Store',
    text: 'Test Department Store Butik',
    category: 'FUN',
    oere: 12000,
  },
  { merchant: 'Rema 1000', text: 'Rema 1000 Dagligvarer', category: 'GROCERIES', oere: 15000 },
  { merchant: 'Bilka', text: 'Bilka Dagligvarer', category: 'GROCERIES', oere: 30000 },
  {
    merchant: 'Test Convenience Store',
    text: 'Test Convenience Store Dagligvarer',
    category: 'GROCERIES',
    oere: 6000,
  },
  {
    merchant: 'Test Electronics Store',
    text: 'Test Electronics Store Butik',
    category: 'FUN',
    oere: 20000,
  },
  { merchant: 'Proshop', text: 'Proshop Butik', category: 'FUN', oere: 40000 },
  {
    merchant: 'Test Clothing Store',
    text: 'Test Clothing Store Butik',
    category: 'FUN',
    oere: 25000,
  },
  { merchant: 'H&M', text: 'H&M Butik', category: 'FUN', oere: 35000 },
  { merchant: 'Test Bookstore', text: 'Test Bookstore Butik', category: 'FUN', oere: 15000 },
  { merchant: 'Bog & Idé', text: 'Bog & Idé Butik', category: 'FUN', oere: 22000 },
  { merchant: 'Bazar', text: 'Bazar Dagligvarer', category: 'GROCERIES', oere: 18000 },
  // Edge cases: specialty food/bakeries vs. cafes/cinemas/ambiguous descriptions
  {
    merchant: 'Lagkagehuset',
    text: 'Lagkagehuset Bageri Butik',
    category: 'GROCERIES',
    oere: 8500,
  },
  { merchant: 'Espresso House', text: 'Espresso House Cafe', category: 'FUN', oere: 6500 },
  { merchant: 'Nordisk Film Biografer', text: 'Nordisk Film Billet', category: 'FUN', oere: 28000 },
];
