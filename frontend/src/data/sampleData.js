export const LANGUAGES = [
  { code: 'en', label: 'English (India)', native: 'English', greeting: 'Ready to record sales or check payments.' },
  { code: 'hi', label: 'Hindi', native: 'हिन्दी', greeting: 'बिक्री दर्ज करें या बकाया पूछें।' },
  { code: 'te', label: 'Telugu', native: 'తెలుగు', greeting: 'అమ్మకాలు నమోదు చేయండి లేదా బాకీ తెలుసుకోండి.' },
];

export const INITIAL_METRICS = {
  todaysSales: 12500,
  pendingPayments: 3500,
  totalCustomers: 24,
  transactionsCount: 18,
};

export const INITIAL_TRANSACTIONS = [
  {
    id: 'TXN-1018',
    customer: 'Rajesh Sharma',
    items: 'Basmati Rice 5kg, Toor Dal 2kg',
    amount: 850,
    method: 'UPI',
    status: 'Paid',
    time: '16:42',
    date: 'Today',
  },
  {
    id: 'TXN-1017',
    customer: 'Sunita Devi',
    items: 'Mustard Oil 1L, Sugar 3kg',
    amount: 620,
    method: 'Udhar',
    status: 'Pending',
    time: '15:55',
    date: 'Today',
  },
  {
    id: 'TXN-1016',
    customer: 'Amit Verma',
    items: 'Milk 2L, Bread, Eggs (12)',
    amount: 340,
    method: 'Cash',
    status: 'Paid',
    time: '14:28',
    date: 'Today',
  },
  {
    id: 'TXN-1015',
    customer: 'Priya Nair',
    items: 'Atta 10kg, Tea Powder 500g',
    amount: 1180,
    method: 'Udhar',
    status: 'Pending',
    time: '13:10',
    date: 'Today',
  },
  {
    id: 'TXN-1014',
    customer: 'Vikram Patel',
    items: 'Spices Pack, Besan 2kg, Soap',
    amount: 940,
    method: 'UPI',
    status: 'Paid',
    time: '11:45',
    date: 'Today',
  },
  {
    id: 'TXN-1013',
    customer: 'Meena Kumari',
    items: 'Ghee 1L, Dry Fruits Pack',
    amount: 1700,
    method: 'Udhar',
    status: 'Pending',
    time: '10:15',
    date: 'Today',
  },
  {
    id: 'TXN-1012',
    customer: 'Deepak Joshi',
    items: 'Biscuits, Cold Drinks, Snacks',
    amount: 490,
    method: 'Cash',
    status: 'Paid',
    time: '09:30',
    date: 'Today',
  },
];

export const INITIAL_CUSTOMERS = [
  { id: 'CUST-01', name: 'Rajesh Sharma', phone: '+91 98765 43210', totalSpent: 6420, pendingUdhar: 0, visits: 14 },
  { id: 'CUST-02', name: 'Sunita Devi', phone: '+91 98234 56781', totalSpent: 4180, pendingUdhar: 620, visits: 9 },
  { id: 'CUST-03', name: 'Priya Nair', phone: '+91 97654 32109', totalSpent: 5390, pendingUdhar: 1180, visits: 11 },
  { id: 'CUST-04', name: 'Meena Kumari', phone: '+91 99112 23344', totalSpent: 7850, pendingUdhar: 1700, visits: 16 },
  { id: 'CUST-05', name: 'Amit Verma', phone: '+91 98111 45678', totalSpent: 3210, pendingUdhar: 0, visits: 8 },
  { id: 'CUST-06', name: 'Vikram Patel', phone: '+91 98989 12345', totalSpent: 4940, pendingUdhar: 0, visits: 12 },
];

export const SAMPLE_VOICE_PROMPTS = [
  {
    prompt: 'Add ₹450 cash sale for Ramesh',
    reply: 'Recorded ₹450 cash sale for Ramesh. Today’s sales updated to ₹12,950.',
    action: { type: 'ADD_SALE', customer: 'Ramesh Gupta', items: 'Groceries (Voice Entry)', amount: 450, method: 'Cash', status: 'Paid' },
  },
  {
    prompt: 'How much udhar is pending?',
    reply: 'Total pending payments are ₹3,500 across 3 customers: Meena Kumari (₹1,700), Priya Nair (₹1,180), and Sunita Devi (₹620).',
    action: null,
  },
  {
    prompt: 'Log ₹320 UPI payment from Sunita',
    reply: 'Logged ₹320 UPI payment from Sunita Devi. Her pending udhar is now reduced.',
    action: { type: 'ADD_SALE', customer: 'Sunita Devi', items: 'Udhar Settlement', amount: 320, method: 'UPI', status: 'Paid' },
  },
  {
    prompt: "Show today's sales summary",
    reply: "Today's total sales stand at ₹12,500 across 18 transactions. UPI accounts for 54% and Cash for 28%.",
    action: null,
  },
];

export function formatINR(amount) {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(Number(amount) || 0);
}
