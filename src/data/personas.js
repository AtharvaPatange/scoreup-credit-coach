// Demo personas — realistic Indian credit situations used to show the product.
// All names and numbers are fictional.

export const PERSONAS = [
  {
    key: 'riya',
    name: 'Riya',
    tagline: 'Maxed-out cards, one slip-up',
    about: '27, software engineer in Bengaluru. Earns well, but three cards run close to their limits and she missed one bill last year.',
    profile: {
      monthlyIncome: 120000,
      inquiries6m: 3,
      habits: {},
      accounts: [
        { id: 'r1', type: 'credit_card', lender: 'HDFC Bank card', limit: 150000, balance: 118000, apr: 42, ageMonths: 38, late12m: 0, lateOlder: 0, status: 'active', overdue: 0, dueDay: 12 },
        { id: 'r2', type: 'credit_card', lender: 'ICICI Bank card', limit: 80000, balance: 66000, apr: 40, ageMonths: 20, late12m: 1, lateOlder: 0, status: 'active', overdue: 0, dueDay: 18 },
        { id: 'r3', type: 'credit_card', lender: 'SBI Card', limit: 50000, balance: 21000, apr: 39, ageMonths: 8, late12m: 0, lateOlder: 0, status: 'active', overdue: 0, dueDay: 3 },
        { id: 'r4', type: 'personal_loan', lender: 'Bajaj Finserv loan', limit: 300000, balance: 180000, apr: 14, ageMonths: 14, late12m: 0, lateOlder: 0, status: 'active', overdue: 0, dueDay: 5, emi: 10500 },
      ],
    },
  },
  {
    key: 'arjun',
    name: 'Arjun',
    tagline: 'New to credit — no score yet',
    about: '22, first job in Pune. Has never had a loan or card, so bureaus return "NH" (no history) and banks reject him.',
    profile: { monthlyIncome: 35000, inquiries6m: 1, habits: {}, accounts: [] },
  },
  {
    key: 'meera',
    name: 'Meera',
    tagline: 'Rebuilding after a setback',
    about: '34, small-business owner in Chennai. A card was settled during a tough year, payments are still irregular, and she keeps applying for loans.',
    profile: {
      monthlyIncome: 60000,
      inquiries6m: 4,
      habits: {},
      accounts: [
        { id: 'm1', type: 'credit_card', lender: 'Axis Bank card', limit: 60000, balance: 0, apr: 42, ageMonths: 64, late12m: 0, lateOlder: 4, status: 'settled', overdue: 0, dueDay: 10 },
        { id: 'm2', type: 'credit_card', lender: 'Kotak card', limit: 40000, balance: 31000, apr: 42, ageMonths: 22, late12m: 2, lateOlder: 0, status: 'active', overdue: 3200, dueDay: 22 },
        { id: 'm3', type: 'gold_loan', lender: 'Muthoot gold loan', limit: 150000, balance: 90000, apr: 12, ageMonths: 10, late12m: 0, lateOlder: 0, status: 'active', overdue: 0, dueDay: 1, emi: 6000 },
        { id: 'm4', type: 'consumer_loan', lender: 'Phone EMI (BNPL)', limit: 45000, balance: 15000, apr: 0, ageMonths: 9, late12m: 1, lateOlder: 0, status: 'active', overdue: 0, dueDay: 7, emi: 3750 },
      ],
    },
  },
  {
    key: 'kabir',
    name: 'Kabir',
    tagline: 'Good score, wants excellent',
    about: '38, manager in Mumbai with a home loan. One late car-loan EMI years ago, cards running a bit high. Wants the best rate on his next loan.',
    profile: {
      monthlyIncome: 220000,
      inquiries6m: 2,
      habits: { autopay: true },
      accounts: [
        { id: 'k1', type: 'home_loan', lender: 'SBI home loan', limit: 5000000, balance: 3800000, apr: 8.5, ageMonths: 52, late12m: 0, lateOlder: 0, status: 'active', overdue: 0, dueDay: 5, emi: 42000 },
        { id: 'k2', type: 'credit_card', lender: 'HDFC Bank card', limit: 300000, balance: 145000, apr: 42, ageMonths: 96, late12m: 0, lateOlder: 0, status: 'active', overdue: 0, dueDay: 15 },
        { id: 'k3', type: 'credit_card', lender: 'Amex card', limit: 200000, balance: 78000, apr: 42, ageMonths: 30, late12m: 0, lateOlder: 0, status: 'active', overdue: 0, dueDay: 25 },
        { id: 'k4', type: 'auto_loan', lender: 'Car loan', limit: 800000, balance: 0, apr: 9, ageMonths: 70, late12m: 0, lateOlder: 1, status: 'closed', overdue: 0, dueDay: 10 },
      ],
    },
  },
];

export const blankAccount = (n) => ({
  id: `a${Date.now()}${n}`,
  type: 'credit_card',
  lender: 'New account',
  limit: 50000,
  balance: 10000,
  apr: 40,
  ageMonths: 6,
  late12m: 0,
  lateOlder: 0,
  status: 'active',
  overdue: 0,
  dueDay: 10,
});
