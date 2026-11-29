import { VOICE_TEXT } from '../data/voiceTranslations.js';

function readAmount(text) {
  const normalizedDigits = text.replace(/[०-९]/g, (digit) => String('०१२३४५६७८९'.indexOf(digit))).replace(/[౦-౯]/g, (digit) => String('౦౧౨౩౪౫౬౭౮౯'.indexOf(digit)));
  const match = normalizedDigits.match(/(?:rs\.?|inr|rupees?|à¤°à¥à¤ªà¤¯à¥‡?|à°°à±‚\.?|à°°à±‚à°ªà°¾à°¯à°²à±?)?\s*(\d[\d,]*(?:\.\d{1,2})?)/i);
  if (match) { const amount = Number(match[1].replace(/,/g, '')); if (Number.isFinite(amount) && amount > 0) return amount; }
  return null;
}
function getName(raw, language) {
  if (language === 'hi') return raw.match(/([\p{L}][\p{L} ]{0,25}?)\s+(?:à¤•à¥‡ à¤¨à¤¾à¤®|à¤•à¤¾|à¤•à¥€|à¤¨à¥‡)\b/iu)?.[1]?.trim() || null;
  if (language === 'te') return raw.match(/([\p{L}][\p{L} ]{0,25}?)\s+(?:à°ªà±‡à°°à± à°®à±€à°¦|à°¬à°¾à°•à±€|à°…à°ªà±à°ªà±|à°šà±†à°²à±à°²à°¿à°‚à°šà°¾à°¡à±|à°šà±†à°²à±à°²à°¿à°‚à°šà°¿à°‚à°¦à°¿)\b/iu)?.[1]?.trim() || null;
  if (language === 'en') {
    const repaymentName = raw.match(/^([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)\s+(?:paid)\b/i)?.[1];
    return repaymentName || raw.match(/\b(?:for|from|to)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/)?.[1] || raw.match(/^([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)\s+owes\b/i)?.[1] || null;
  }
  return null;
}
function makeResult(intent, lang, fields = {}) {
  return { intent, transactionType: ['SALE', 'CREDIT'].includes(intent) ? intent : null, amount: null, customerName: null, description: '', requiresConfirmation: false, message: (VOICE_TEXT[lang] || VOICE_TEXT.en).unknown, ...fields };
}

export function processVoiceCommand(transcript, language = 'en') {
  const raw = String(transcript || '').normalize('NFC').trim();
  const text = raw.toLocaleLowerCase();
  const lang = ['en', 'hi', 'te'].includes(language) ? language : 'en';
  const strings = VOICE_TEXT[lang];
  if (!text) return makeResult('UNKNOWN', lang, { message: strings.retry });

  // Recognize common Hindi and Telugu shop phrases directly. These are kept
  // together here so language patterns remain reviewable and testable.
  if (lang === 'hi' || lang === 'te') {
    const hi = lang === 'hi';
    const lex = hi ? {
      sales: /आज.*(?:बिक्री|सेल)|(?:बिक्री|सेल).*(?:कितनी|बताओ|कुल)/u,
      pending: /(?:बाकी|बकाया|उधार|भुगतान).*(?:कितना|कौन|दिखा|बताओ|सूची)|(?:कितना|कौन).*(?:बकाया|उधार|बाकी)/u,
      repayment: /(?:वापस|जमा|भुगतान|चुकता|पैसे दिए)/u,
      balance: /(?:बकाया कितना|का बकाया|का उधार|बैलेंस|बाकी कितना)/u,
      credit: /(?:उधार|बाकी|बकाया|नाम लिख|खाते में)/u,
      sale: /(?:बिक्री|बेचा|बेची|बेचने|दर्ज करो|दर्ज करें)/u,
    } : {
      sales: /(?:ఈరోజు|నేటి).*(?:అమ్మకాలు|అమ్మకం)|ఎంత.*(?:అమ్మకాలు|అమ్మకం)/u,
      pending: /(?:బాకీ|పెండింగ్|చెల్లింపులు|అప్పు).*(?:ఎంత|చూపించు|చెప్పు)|ఎంత.*(?:బాకీ|అప్పు)/u,
      repayment: /(?:చెల్లించాడు|చెల్లించింది|తిరిగి|జమ చేశాడు|కట్టాడు)/u,
      balance: /(?:బాకీ ఎంత|ఎంత బాకీ|బ్యాలెన్స్)/u,
      credit: /(?:బాకీ|అప్పు|పేరు మీద|ఖాతాలో)/u,
      sale: /(?:అమ్మకాలు|అమ్మకం|అమ్మాను|నమోదు చేయి|నమోదు చేయండి)/u,
    };
    const amount = readAmount(text);
    const name = hi
      ? raw.match(/^([\p{L}\p{M}]+)\s+(?:के नाम|का बकाया|ने)/u)?.[1]
      : raw.match(/^([\p{L}\p{M}]+)\s+(?:పేరు మీద|బాకీ|(?=\d))/u)?.[1];
    if (lex.sales.test(raw)) return makeResult('CHECK_SALES', lang, { message: hi ? 'आज की बिक्री की जानकारी देख रहा हूँ।' : 'ఈరోజు అమ్మకాల వివరాలు చూస్తున్నాను.' });
    if (lex.balance.test(raw)) return makeResult('CHECK_CUSTOMER_BALANCE', lang, { customerName: name || null, message: name ? (hi ? `${name} का बकाया देख रहा हूँ।` : `${name} బాకీని చూస్తున్నాను.`) : strings.unknown });
    if (lex.pending.test(raw)) return makeResult('CHECK_CREDIT', lang, { message: hi ? 'बाकी भुगतान की जानकारी देख रहा हूँ।' : 'పెండింగ్ చెల్లింపుల వివరాలు చూస్తున్నాను.' });
    if (lex.repayment.test(raw) && amount) return makeResult('RECORD_REPAYMENT', lang, { customerName: name || null, amount, message: strings.repaymentHelp });
    if (amount && (lex.credit.test(raw) || lex.sale.test(raw))) {
      const type = lex.credit.test(raw) ? 'CREDIT' : 'SALE';
      const currency = new Intl.NumberFormat(`${lang}-IN`, { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(amount);
      return makeResult(type, lang, {
        transactionType: type, amount, customerName: name || null,
        description: hi ? (type === 'CREDIT' ? 'ग्राहक का उधार' : 'दुकान की बिक्री') : (type === 'CREDIT' ? 'కస్టమర్ బాకీ' : 'దుకాణం అమ్మకం'),
        requiresConfirmation: true,
        message: hi ? `${name ? `${name} के लिए ` : ''}${currency} की ${type === 'CREDIT' ? 'उधार' : 'बिक्री'} दर्ज करूँ?` : `${name ? `${name} కోసం ` : ''}${currency} ${type === 'CREDIT' ? 'బాకీ' : 'అమ్మకం'} నమోదు చేయనా?`,
      });
    }
  }

  const inventoryLookup = lang === 'hi' ? /(?:कितना|कितनी).*(?:उपलब्ध|स्टॉक|मौजूद)/u.test(text) : lang === 'te' ? /(?:ఎంత).*(?:అందుబాటులో|స్టాక్|ఉంది)/u.test(text) : /\bhow much .* (?:available|in stock)\b/i.test(text);
  const lowStockQuery = lang === 'hi' ? /(?:कम स्टॉक|स्टॉक कम|कम बचा)/u.test(text) : lang === 'te' ? /(?:తక్కువ స్టాక్|స్టాక్ తక్కువ)/u.test(text) : /\b(?:show|list|check).*(?:low stock|low-stock)\b/i.test(text);
  if (lowStockQuery) return makeResult('SHOW_LOW_STOCK', lang, { message: 'I will show products at or below their minimum stock threshold.' });
  if (inventoryLookup) {
    const productName = lang === 'hi' ? raw.match(/(?:का|की|के)\s+([\p{L} ]+?)(?:\s+(?:उपलब्ध|स्टॉक|मौजूद))/iu)?.[1]?.trim() : lang === 'te' ? raw.match(/([\p{L} ]+?)\s+(?:ఎంత|స్టాక్)/iu)?.[1]?.trim() : raw.match(/how much\s+(.+?)\s+(?:is\s+)?(?:available|in stock)/i)?.[1]?.trim();
    return makeResult('CHECK_STOCK', lang, { productName, message: productName ? `Checking available stock for ${productName}.` : 'Please say the product name.' });
  }
  const stockAdd = lang === 'hi' ? /(?:जोड़|डाल|स्टॉक में)/u.test(text) : lang === 'te' ? /(?:జోడించ|చేర్చ|స్టాక్ లో)/u.test(text) : /\b(?:add|restock|stock up)\b/i.test(text);
  if (stockAdd) {
    const quantity = readAmount(text);
    const productName = lang === 'hi' ? raw.match(/(?:में)\s*([\p{L} ]+?)(?:\s+को|\s+जोड़)/iu)?.[1]?.trim() : lang === 'te' ? raw.match(/([\p{L} ]+?)\s+(?:కు|ని)?\s*(?:స్టాక్ లో|జోడించ|చేర్చ)/iu)?.[1]?.trim() : raw.match(/(?:add|restock)\s+(?:\d[\d,.]*\s*)?(?:kg\s+of\s+|of\s+)?(.+)/i)?.[1]?.replace(/\s+to\s+stock.*$/i, '').trim();
    return makeResult('ADD_STOCK', lang, { amount: quantity, productName, requiresConfirmation: Boolean(quantity && productName), message: quantity && productName ? `Add ${quantity} units to ${productName}? Please confirm before changing stock.` : strings.retry });
  }  const repayment = lang === 'hi' ? /(?:à¤µà¤¾à¤ªà¤¸|à¤œà¤®à¤¾|à¤­à¥à¤—à¤¤à¤¾à¤¨|à¤šà¥à¤•à¤¾|à¤ªà¥ˆà¤¸à¥‡ à¤¦à¤¿à¤)/u.test(text) : lang === 'te' ? /(?:à°šà±†à°²à±à°²à°¿à°‚à°šà°¾à°¡à±|à°šà±†à°²à±à°²à°¿à°‚à°šà°¿à°‚à°¦à°¿|à°¤à°¿à°°à°¿à°—à°¿|à°œà°®|à°•à°Ÿà±à°Ÿà°¾à°¡à±|à°•à°Ÿà±à°Ÿà°¿à°‚à°¦à°¿)/u.test(text) : /\b(?:paid|repayment|repaid)\b/i.test(text);
  if (repayment) return makeResult('RECORD_REPAYMENT', lang, { customerName: getName(raw, lang), amount: readAmount(text), message: strings.repaymentHelp });

  const balance = lang === 'hi' ? /(?:à¤¬à¤•à¤¾à¤¯à¤¾ à¤•à¤¿à¤¤à¤¨à¤¾|à¤•à¤¾ à¤¬à¤•à¤¾à¤¯à¤¾|à¤•à¤¾ à¤‰à¤§à¤¾à¤°|à¤¬à¥ˆà¤²à¥‡à¤‚à¤¸|à¤¬à¤¾à¤•à¥€ à¤•à¤¿à¤¤à¤¨à¤¾)/u.test(text) : lang === 'te' ? /(?:à°¬à°¾à°•à±€ à°Žà°‚à°¤|à°¬à±à°¯à°¾à°²à±†à°¨à±à°¸à±|à°Žà°‚à°¤ à°¬à°¾à°•à±€|à°®à°¿à°—à°¿à°²à°¿à°¨ à°®à±Šà°¤à±à°¤à°‚)/u.test(text) : /\b(?:balance|owe|owes)\b/i.test(text) && /\b(?:how much|what|check|is)\b/i.test(text);
  if (balance) {
    const name = getName(raw, lang);
    return makeResult('CHECK_CUSTOMER_BALANCE', lang, { customerName: name, message: name ? strings.balance({ customer: name, amount: 'â€¦' }) : strings.unknown });
  }

  const pending = lang === 'hi' ? /(?:à¤¬à¤¾à¤•à¥€|à¤¬à¤•à¤¾à¤¯à¤¾|à¤‰à¤§à¤¾à¤°|à¤­à¥à¤—à¤¤à¤¾à¤¨).*(?:à¤•à¤¿à¤¤à¤¨à¤¾|à¤•à¥Œà¤¨|à¤¦à¤¿à¤–à¤¾|à¤¬à¤¤à¤¾à¤“|à¤¸à¥‚à¤šà¥€)|(?:à¤•à¤¿à¤¤à¤¨à¤¾|à¤•à¥Œà¤¨).*(?:à¤¬à¤•à¤¾à¤¯à¤¾|à¤‰à¤§à¤¾à¤°|à¤¬à¤¾à¤•à¥€)/u.test(text) : lang === 'te' ? /(?:à°¬à°¾à°•à±€|à°ªà±†à°‚à°¡à°¿à°‚à°—à±|à°šà±†à°²à±à°²à°¿à°‚à°ªà±à°²à±|à°…à°ªà±à°ªà±).*(?:à°Žà°‚à°¤|à°šà±‚à°ªà°¿à°‚à°šà±|à°šà±†à°ªà±à°ªà±)|à°Žà°‚à°¤.*(?:à°¬à°¾à°•à±€|à°…à°ªà±à°ªà±)/u.test(text) : /\b(?:pending payments?|outstanding credit|who has.*(?:pending|udhar)|check.*(?:pending|udhar))\b/i.test(text);
  if (pending) return makeResult('CHECK_CREDIT', lang, { message: strings.creditQuery({ amount: 'â€¦' }) });

  const sales = lang === 'hi' ? /(?:à¤†à¤œ|à¤†à¤œ à¤•à¥€)?.*(?:à¤¬à¤¿à¤•à¥à¤°à¥€|à¤¸à¥‡à¤²).*(?:à¤•à¤¿à¤¤à¤¨à¥€|à¤¬à¤¤à¤¾à¤“|à¤¦à¤¿à¤–à¤¾à¤“|à¤•à¥à¤²)|(?:à¤•à¤¿à¤¤à¤¨à¥€|à¤•à¥à¤²).*(?:à¤¬à¤¿à¤•à¥à¤°à¥€|à¤¸à¥‡à¤²)/u.test(text) : lang === 'te' ? /(?:à°ˆà°°à±‹à°œà±|à°¨à±‡à°Ÿà°¿).*(?:à°…à°®à±à°®à°•à°¾à°²à±|à°…à°®à±à°®à°•à°‚).*(?:à°Žà°‚à°¤|à°šà±†à°ªà±à°ªà±|à°šà±‚à°ªà°¿à°‚à°šà±)?|(?:à°Žà°‚à°¤).*(?:à°…à°®à±à°®à°•à°¾à°²à±|à°…à°®à±à°®à°•à°‚)/u.test(text) : /\b(?:today'?s sales|check.*sales|how much.*(?:sell|sales)|sales today)\b/i.test(text);
  if (sales) return makeResult('CHECK_SALES', lang, { message: strings.saleQuery({ amount: 'â€¦', count: 'â€¦' }) });

  const amount = readAmount(text);
  const credit = lang === 'hi' ? /(?:à¤‰à¤§à¤¾à¤°|à¤¬à¤¾à¤•à¥€|à¤¬à¤•à¤¾à¤¯à¤¾|à¤¨à¤¾à¤® à¤²à¤¿à¤–|à¤–à¤¾à¤¤à¥‡ à¤®à¥‡à¤‚)/u.test(text) : lang === 'te' ? /(?:à°¬à°¾à°•à±€|à°…à°ªà±à°ªà±|à°ªà±‡à°°à± à°®à±€à°¦|à°–à°¾à°¤à°¾à°²à±‹)/u.test(text) : /\b(?:owes|owe|udhar|credit|pending)\b/i.test(text);
  const sale = lang === 'hi' ? /(?:à¤¬à¤¿à¤•à¥à¤°à¥€|à¤¬à¥‡à¤šà¤¾|à¤¬à¥‡à¤šà¥€|à¤¬à¥‡à¤šà¤¨à¥‡|à¤¦à¤°à¥à¤œ à¤•à¤°à¥‹|à¤¦à¤°à¥à¤œ à¤•à¤°à¥‡à¤‚)/u.test(text) : lang === 'te' ? /(?:à°…à°®à±à°®à°•à°‚|à°…à°®à±à°®à°¾à°¨à±|à°…à°®à±à°®à°¿à°¨|à°¨à°®à±‹à°¦à± à°šà±‡à°¯à°¿|à°¨à°®à±‹à°¦à± à°šà±‡à°¯à°‚à°¡à°¿)/u.test(text) : /\b(?:sold|sale|sell|record a sale|log a sale)\b/i.test(text);
  if ((credit || sale) && amount) {
    const name = getName(raw, lang);
    const type = credit ? 'CREDIT' : 'SALE';
    const description = lang === 'hi' ? (credit ? 'à¤—à¥à¤°à¤¾à¤¹à¤• à¤•à¤¾ à¤‰à¤§à¤¾à¤°' : 'à¤¦à¥à¤•à¤¾à¤¨ à¤•à¥€ à¤¬à¤¿à¤•à¥à¤°à¥€') : lang === 'te' ? (credit ? 'à°•à°¸à±à°Ÿà°®à°°à± à°¬à°¾à°•à±€' : 'à°·à°¾à°ªà± à°…à°®à±à°®à°•à°‚') : (credit ? 'Customer credit (Udhaar)' : 'Shop sale');
    const formattedAmount = new Intl.NumberFormat(lang === 'en' ? 'en-IN' : `${lang}-IN`, { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(amount);
    return makeResult(type, lang, { transactionType: type, amount, customerName: name, description, requiresConfirmation: true, message: credit ? strings.confirmCredit({ customer: name, amount: formattedAmount }) : strings.confirmSale({ description, customer: name, amount: formattedAmount }) });
  }
  if ((credit || sale) && !amount) return makeResult('UNKNOWN', lang, { message: strings.retry });
  return makeResult('UNKNOWN', lang);
}

export function commandResponse(command, metrics, transactions, language = 'en') {
  const lang = ['en', 'hi', 'te'].includes(language) ? language : 'en';
  const strings = VOICE_TEXT[lang];
  const money = (amount) => new Intl.NumberFormat(lang === 'en' ? 'en-IN' : `${lang}-IN`, { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(Number(amount) || 0);
  if (command.intent === 'CHECK_SALES') return strings.saleQuery({ amount: money(metrics?.todaysSales), count: metrics?.transactionsCount || 0 });
  if (command.intent === 'CHECK_CREDIT') return strings.creditQuery({ amount: money(metrics?.pendingPayments) });
  if (command.intent === 'CHECK_CUSTOMER_BALANCE') {
    const name = command.customerName || '';
    const balance = (transactions || []).filter((txn) => {
      const customer = typeof txn.customer === 'object' ? txn.customer?.name : txn.customer;
      return String(customer || '').toLocaleLowerCase().includes(name.toLocaleLowerCase());
    }).reduce((sum, txn) => sum + (txn.type === 'CREDIT' ? Number(txn.amount || 0) : txn.type === 'PAYMENT' ? -Number(txn.amount || 0) : 0), 0);
    return strings.balance({ customer: name, amount: money(balance) });
  }
  if (command.intent === 'RECORD_REPAYMENT') return strings.repaymentHelp;
  if (command.intent === 'SHOW_LOW_STOCK') return command.message;
  if (command.intent === 'CHECK_STOCK') return command.message;
  return command.message;
}
