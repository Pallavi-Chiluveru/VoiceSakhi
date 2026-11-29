const mongoose = require('mongoose');
const Transaction = require('../models/Transaction');
const Customer = require('../models/Customer');
const Product = require('../models/Product');
const { formatKolkataDate, addCalendarDays, kolkataDayStart, isValidDateString } = require('../utils/kolkataTime');

const declarations = [
  { name: 'get_sales_summary', description: 'Actual shop sales and credit totals for today, this week, this month, or a validated custom date range. Use for sales questions.', parameters: { type: 'OBJECT', properties: { period: { type: 'STRING', enum: ['today', 'week', 'month', 'custom'] }, startDate: { type: 'STRING', description: 'YYYY-MM-DD for custom period' }, endDate: { type: 'STRING', description: 'YYYY-MM-DD for custom period' } }, required: ['period'] } },
  { name: 'compare_sales_periods', description: 'Compare actual sales for this calendar week against last calendar week.', parameters: { type: 'OBJECT', properties: {} } },
  { name: 'get_top_selling_products', description: 'Find product sales only when transaction descriptions exactly identify a product name; results include a coverage warning because records lack product line items.', parameters: { type: 'OBJECT', properties: { days: { type: 'NUMBER', description: 'Lookback days, 1 to 365; defaults to 30' } } } },
  { name: 'get_slow_moving_products', description: 'Find products with no exact matching sale or credit descriptions during the selected recent window. This is a limited indicator, not a complete product sales report or demand prediction.', parameters: { type: 'OBJECT', properties: { days: { type: 'NUMBER', description: 'Lookback days, 1 to 365; defaults to 30' } } } },
  { name: 'get_customer_credit_summary', description: 'List customers with highest actual outstanding balances and return total outstanding credit.', parameters: { type: 'OBJECT', properties: {} } },
  { name: 'get_pending_customer_payments', description: 'List customers with positive pending balances.', parameters: { type: 'OBJECT', properties: {} } },
  { name: 'get_low_stock_products', description: 'List actual products at or below their configured minimum stock.', parameters: { type: 'OBJECT', properties: {} } },
  { name: 'get_inventory_summary', description: 'Return actual product count, low-stock count and quantity multiplied by listed price (an estimate at listed prices, not cost valuation).', parameters: { type: 'OBJECT', properties: {} } },
  { name: 'get_customer_activity', description: 'Find frequent customers and customers without purchases in the selected recent period, based on linked SALE and CREDIT transaction records.', parameters: { type: 'OBJECT', properties: { days: { type: 'NUMBER', description: 'Recent period in days, 1 to 365; defaults to 90' } } } },
];

function periodRange(period, startDate, endDate, now = new Date()) {
  const today = formatKolkataDate(now);
  if (period === 'custom') {
    if (!isValidDateString(startDate) || !isValidDateString(endDate) || startDate > endDate) throw new Error('Use valid YYYY-MM-DD dates with startDate on or before endDate.');
    return { startDate, endDate };
  }
  if (!['today', 'week', 'month'].includes(period)) throw new Error('Unsupported sales period.');
  const [year, month] = today.split('-');
  const weekday = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Kolkata', weekday: 'short' }).format(now);
  const mondayOffset = ({ Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 })[weekday];
  return {
    startDate: period === 'today' ? today : period === 'week' ? addCalendarDays(today, -mondayOffset) : `${year}-${month}-01`,
    endDate: today,
  };
}

function providerFailure() {
  const error = new Error('The Gemini analysis service is unavailable. Check the backend model configuration and API key, then try again.');
  error.statusCode = 502;
  return error;
}

function logProviderFailure(model, error) {
  const message = String(error?.message || error || 'Unknown Gemini error')
    .replace(/AIza[\w-]{20,}/g, '[redacted]')
    .replace(/([?&]key=)[^&\s]+/gi, '$1[redacted]')
    .slice(0, 240);
  console.error(JSON.stringify({
    event: 'business_analyst_gemini_error', model,
    status: error?.status || error?.statusCode || null,
    name: String(error?.name || 'Error').slice(0, 60), message,
  }));
}

async function salesForRange(ownerId, range) {
  const owner = new mongoose.Types.ObjectId(ownerId);
  const start = kolkataDayStart(range.startDate);
  const end = kolkataDayStart(addCalendarDays(range.endDate, 1));
  const [totals, daily] = await Promise.all([
    Transaction.aggregate([{ $match: { owner, type: { $in: ['SALE', 'CREDIT'] }, transactionDate: { $gte: start, $lt: end } } }, { $group: { _id: '$type', amount: { $sum: '$amount' }, count: { $sum: 1 } } }]),
    Transaction.aggregate([{ $match: { owner, type: 'SALE', transactionDate: { $gte: start, $lt: end } } }, { $group: { _id: { $dateToString: { date: '$transactionDate', format: '%Y-%m-%d', timezone: 'Asia/Kolkata' } }, sales: { $sum: '$amount' }, count: { $sum: 1 } } }, { $sort: { _id: 1 } }]),
  ]);
  const sale = totals.find((item) => item._id === 'SALE') || { amount: 0, count: 0 };
  const credit = totals.find((item) => item._id === 'CREDIT') || { amount: 0, count: 0 };
  const days = Math.floor((Date.parse(`${range.endDate}T00:00:00Z`) - Date.parse(`${range.startDate}T00:00:00Z`)) / 86400000) + 1;
  return { range: { ...range, timezone: 'Asia/Kolkata' }, sales: sale.amount, saleCount: sale.count, averageSale: sale.count ? sale.amount / sale.count : 0, averageDailySales: days > 0 ? sale.amount / days : 0, highestSalesDay: daily.reduce((best, row) => !best || row.sales > best.sales ? { date: row._id, sales: row.sales } : best, null), credit: credit.amount, creditCount: credit.count, daily: daily.map((row) => ({ date: row._id, sales: row.sales, count: row.count })) };
}

async function productDescriptionSales(owner, since) {
  const products = await Product.find({ owner }).select('name').lean();
  const productByName = new Map(products.map((product) => [product.name.trim().toLocaleLowerCase(), product.name]));
  const grouped = await Transaction.aggregate([
    { $match: { owner, type: { $in: ['SALE', 'CREDIT'] }, transactionDate: { $gte: since } } },
    { $group: { _id: { $toLower: { $trim: { input: '$description' } } }, revenue: { $sum: '$amount' }, count: { $sum: 1 } } },
  ]);
  const matches = grouped.flatMap((row) => {
    const productName = productByName.get(String(row._id || '').trim().toLocaleLowerCase());
    return productName ? [{ name: productName, revenue: row.revenue, transactionCount: row.count }] : [];
  });
  return { products, matches };
}

async function executeBusinessTool(ownerId, name, args = {}) {
  if (!mongoose.Types.ObjectId.isValid(ownerId)) throw new Error('Authenticated shop owner is invalid.');
  const owner = new mongoose.Types.ObjectId(ownerId);
  if (name === 'get_sales_summary') {
    const range = periodRange(args.period, args.startDate, args.endDate);
    return salesForRange(ownerId, range);
  }
  if (name === 'compare_sales_periods') {
    const today = formatKolkataDate();
    const weekday = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Kolkata', weekday: 'short' }).format(new Date());
    const start = addCalendarDays(today, -({ Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 })[weekday]);
    const currentStart = kolkataDayStart(start);
    const currentEnd = kolkataDayStart(addCalendarDays(today, 1));
    const previousStart = kolkataDayStart(addCalendarDays(start, -7));
    const [current, previous] = await Promise.all([
      Transaction.aggregate([{ $match: { owner, type: 'SALE', transactionDate: { $gte: currentStart, $lt: currentEnd } } }, { $group: { _id: null, sales: { $sum: '$amount' }, count: { $sum: 1 } } }]),
      Transaction.aggregate([{ $match: { owner, type: 'SALE', transactionDate: { $gte: previousStart, $lt: currentStart } } }, { $group: { _id: null, sales: { $sum: '$amount' }, count: { $sum: 1 } } }]),
    ]);
    const now = current[0] || { sales: 0, count: 0 };
    const before = previous[0] || { sales: 0, count: 0 };
    return { thisWeek: { startDate: start, endDate: today, sales: now.sales, count: now.count }, lastWeek: { startDate: addCalendarDays(start, -7), endDate: addCalendarDays(start, -1), sales: before.sales, count: before.count }, changeAmount: now.sales - before.sales, changePercent: before.sales ? ((now.sales - before.sales) / before.sales) * 100 : null };
  }
  if (name === 'get_customer_credit_summary' || name === 'get_pending_customer_payments') {
    const customers = await Customer.find({ owner }).select('name totalCredit amountPaid').lean();
    const pending = customers.map((customer) => ({ name: customer.name, totalCredit: customer.totalCredit || 0, amountPaid: customer.amountPaid || 0, outstanding: Math.max(0, (customer.totalCredit || 0) - (customer.amountPaid || 0)) })).filter((customer) => customer.outstanding > 0).sort((a, b) => b.outstanding - a.outstanding);
    return { totalOutstanding: pending.reduce((sum, customer) => sum + customer.outstanding, 0), customerCount: pending.length, customers: name === 'get_pending_customer_payments' ? pending : pending.slice(0, 10) };
  }
  if (name === 'get_low_stock_products') {
    const products = await Product.find({ owner, $expr: { $lte: ['$quantity', '$minimumStock'] } }).sort({ quantity: 1, name: 1 }).select('name quantity unit minimumStock price').lean();
    return { count: products.length, products };
  }
  if (name === 'get_inventory_summary') {
    const [count, low, value] = await Promise.all([
      Product.countDocuments({ owner }), Product.countDocuments({ owner, $expr: { $lte: ['$quantity', '$minimumStock'] } }),
      Product.aggregate([{ $match: { owner } }, { $group: { _id: null, listedPriceValue: { $sum: { $multiply: ['$quantity', '$price'] } } } }]),
    ]);
    return { productCount: count, lowStockCount: low, inventoryValueAtListedPrices: value[0]?.listedPriceValue || 0, valuationNote: 'Quantity multiplied by listed selling price; this is not cost or profit valuation.' };
  }
  if (name === 'get_customer_activity') {
    const days = Math.max(1, Math.min(365, Number(args.days) || 90));
    const threshold = new Date(Date.now() - days * 86400000);
    const customers = await Customer.find({ owner }).select('name totalCredit amountPaid').lean();
    const activity = await Transaction.aggregate([{ $match: { owner, type: { $in: ['SALE', 'CREDIT'] }, customer: { $ne: null } } }, { $group: { _id: '$customer', purchases: { $sum: 1 }, lastPurchase: { $max: '$transactionDate' } } }]);
    const byId = new Map(activity.map((item) => [String(item._id), item]));
    const rows = customers.map((customer) => ({ name: customer.name, purchases: byId.get(String(customer._id))?.purchases || 0, lastPurchase: byId.get(String(customer._id))?.lastPurchase || null }));
    return { days, frequentCustomers: [...rows].sort((a, b) => b.purchases - a.purchases).filter((item) => item.purchases > 0).slice(0, 10), notRecentlyPurchased: rows.filter((item) => !item.lastPurchase || item.lastPurchase < threshold).slice(0, 25), note: 'Frequency counts linked SALE and CREDIT records; walk-in sales and unlinked records cannot identify customers.' };
  }
  if (name === 'get_top_selling_products') {
    const days = Math.max(1, Math.min(365, Number(args.days) || 30));
    const since = new Date(Date.now() - days * 86400000);
    const { matches } = await productDescriptionSales(owner, since);
    const result = matches.sort((a, b) => b.revenue - a.revenue);
    return { days, products: result.slice(0, 10), coverage: 'Exact product-name matches in transaction descriptions only. The app stores transaction descriptions rather than product line items, so this list may be incomplete and must not be treated as comprehensive.' };
  }
  if (name === 'get_slow_moving_products') {
    const days = Math.max(1, Math.min(365, Number(args.days) || 30));
    const since = new Date(Date.now() - days * 86400000);
    const [{ matches }, products] = await Promise.all([productDescriptionSales(owner, since), Product.find({ owner }).select('name quantity unit minimumStock').lean()]);
    const sold = new Set(matches.map((product) => product.name.toLocaleLowerCase()));
    return { days, productsWithNoExactMatch: products.filter((product) => !sold.has(product.name.toLocaleLowerCase())).map((product) => ({ name: product.name, quantity: product.quantity, unit: product.unit, minimumStock: product.minimumStock })), coverage: 'A sale is counted only when its entire saved description exactly matches a product name. Descriptions are not structured product line items, so these records are incomplete; products without matches should be reviewed, not treated as a demand forecast.' };
  }
  throw new Error('Unsupported business analysis tool.');
}

async function generateBusinessAnswer({ ownerId, question, language }) {
  if (!process.env.GEMINI_API_KEY) { const error = new Error('Business Analyst is unavailable because GEMINI_API_KEY is not configured on the backend.'); error.statusCode = 503; throw error; }
  const { GoogleGenAI } = require('@google/genai');
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY, httpOptions: { timeout: 15000, retryOptions: { attempts: 1 } } });
  const tools = [{ functionDeclarations: declarations }];
  const contents = [{ role: 'user', parts: [{ text: question }] }];
  const toolResults = [];
  const languageName = ({ en: 'English', hi: 'Hindi', te: 'Telugu' })[language] || 'English';
  const config = { tools, systemInstruction: `You are VoiceSakhi AI Business Analyst for an Indian small shop. Reply in ${languageName}. Answer from tool results only. Call the relevant read-only data tools for every question about this shop. Never invent values or pretend missing data exists. If a tool indicates limitations, explain them plainly. Clearly label observed facts separately from recommendations. Decline unrelated or unsupported questions briefly. Never suggest or perform writes. Use concise, shopkeeper-friendly language.` };
  let response;
  for (let turn = 0; turn < 4; turn += 1) {
    try {
      response = await ai.models.generateContent({ model: process.env.GEMINI_ANALYST_MODEL || 'gemini-3.8-flash', contents, config });
    } catch (error) {
      const model = process.env.GEMINI_ANALYST_MODEL || 'gemini-3.8-flash';
      logProviderFailure(model, error);
      const unavailable = /503|504|UNAVAILABLE|DEADLINE_EXCEEDED|deadline expired|high demand|overload/i.test(String(error?.message || error));
      if (process.env.GEMINI_ANALYST_MODEL || !unavailable) throw providerFailure();
      try { response = await ai.models.generateContent({ model: 'gemini-3.5-flash-lite', contents, config }); }
      catch (fallbackError) { logProviderFailure('gemini-3.5-flash-lite', fallbackError); throw providerFailure(); }
    }
    const calls = response.functionCalls || [];
    if (!calls.length) break;
    contents.push(response.candidates?.[0]?.content || { role: 'model', parts: [] });
    const functionResponses = [];
    for (const call of calls) {
      let result;
      try { result = await executeBusinessTool(ownerId, call.name, call.args || {}); }
      catch (error) { result = { error: error.message || 'Could not load the requested shop data.' }; }
      toolResults.push({ tool: call.name, result });
      functionResponses.push({ functionResponse: { id: call.id, name: call.name, response: { result } } });
    }
    contents.push({ role: 'user', parts: functionResponses });
  }
  return { answer: response?.text || 'I could not prepare an answer from the available shop records. Please try a more specific question.', data: toolResults };
}

module.exports = { declarations, periodRange, salesForRange, executeBusinessTool, generateBusinessAnswer };
