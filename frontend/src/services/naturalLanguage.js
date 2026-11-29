import { VOICE_TEXT } from '../data/voiceTranslations.js';

const NAME = String.raw`[\p{L}][\p{L}\p{M}]*(?:['’\-][\p{L}\p{M}]+)?`;
const PATTERNS = {
  en: {
    credit: /\b(?:udh(?:aa?)r?|credit|owes?|borrowed|took|kept|has\s+to\s+give|have\s+to\s+give|on\s+(?:the\s+)?credit)\b/i,
    payment: /\b(?:paid|repaid|repayment|payment|received|gave)\b/i,
    sale: /\b(?:sale|sold|sell|bought|purchased)\b/i,
    salesQuery: /\b(?:today'?s\s+sales|check.*sales|how\s+much.*sales|sales\s+today)\b/i,
    creditQuery: /\b(?:pending\s+payments?|outstanding\s+credit|pending\s+udhaar?|check.*(?:pending|udhaar?))\b/i,
    balanceQuery: /\b(?:balance|udhaar?)\b/i,
  },
  hi: {
    credit: /(?:उधार|उधारी|बाकी|खाते में|उधार लिया|लिखेँ? उधार)/u,
    payment: /(?:भुगतान|चुकाया|चुकाई|चुकाएँ|जमा किया|वापस किया|वापस दिए|पैसे दिए|भरे)/u,
    sale: /(?:बिक्री|बेचा|बेची|बेचें|खरीदा|खरीदी|दर्ज करें|दर्ज करो)/u,
    salesQuery: /(?:(?:आज|आज की).*(?:बिक्री|सेल)|(?:बिक्री|सेल).*(?:कितनी|कुल|दिखा|बताओ|देखें|देखो|कितना))/u,
    creditQuery: /(?:(?:बाकी|बकाया|उधार|भुगतान).*(?:कितना|कितनी|दिखा|बताओ|देखें|देखो)|(?:कितना|कितनी).*(?:बाकी|बकाया|उधार)|लंबित भुगतान)/u,
    balanceQuery: /(?:बकाया|बाकी|उधार|बैलेंस)/u,
  },
  te: {
    credit: /(?:ఉధార్|ఉధార|బాకీ|అప్పు|క్రెడిట్|బాకీగా|తీసుకున్నాడు|తీసుకుంది|తీసుకున్నారు|అప్పుగా|రాయండి|రాయాలి)/u,
    payment: /(?:చెల్లించాడు|చెల్లించింది|చెల్లించాను|చెల్లించండి|చెల్లింపు|చెల్లించారు|తిరిగి ఇచ్చాడు|తిరిగి ఇచ్చింది|కట్టాడు|కట్టింది|కట్టారు)/u,
    sale: /(?:అమ్మకం|అమ్మకాన్ని|అమ్మాడు|అమ్మింది|విక్రయం|నమోదు చేయండి|నమోదు చేయి|సరుకులు తీసుకున్నాడు)/u,
    salesQuery: /(?:(?:ఈరోజు|ఈ రోజు|నేటి).*(?:అమ్మకాలు|అమ్మకం)|(?:అమ్మకాలు|అమ్మకం).*(?:ఎంత|చూపించు|చెప్పు|చూడండి|చూడాలి))/u,
    creditQuery: /(?:(?:బాకీ|అప్పు|ఉధార్|చెల్లింపులు).*(?:ఎంత|చూపించు|చెప్పు|చూడండి)|(?:ఎంత).*(?:బాకీ|అప్పు)|పెండింగ్ చెల్లింపులు)/u,
    balanceQuery: /(?:బాకీ|అప్పు|ఉధార్|బ్యాలెన్స్)/u,
  },
};

const AMOUNT_FORMATTER = {
  en: 'en-IN', hi: 'hi-IN', te: 'te-IN',
};

function normalizeDigits(text) {
  return String(text)
    .replace(/[०-९]/g, (digit) => String(digit.codePointAt(0) - 0x0966))
    .replace(/[౦-౯]/g, (digit) => String(digit.codePointAt(0) - 0x0c66));
}

function getAmount(text) {
  const match = normalizeDigits(text).match(/(?:₹|rs\.?|inr|rupees?)?\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i);
  if (!match) return null;
  const amount = Number(match[1].replace(/,/g, ''));
  return Number.isFinite(amount) && amount > 0 ? amount : null;
}

function findEnglishCustomer(raw) {
  const name = `(${NAME}(?:\\s+${NAME}){0,2})`;
  const leading = new RegExp(`^\\s*(?:please\\s+)?${name}\\s+(?=(?:took|kept|owes?|borrowed|bought|purchased|paid|gave|repaid|has\\s+to\\s+give|have\\s+to\\s+give)\\b)`, 'iu').exec(raw)?.[1];
  const possessive = new RegExp(`\\bas\\s+${name}['’]s\\s+(?:udh(?:aa?)r?|credit)\\b`, 'iu').exec(raw)?.[1];
  const trailing = new RegExp(`\\b(?:for|from|by)\\s+${name}`, 'iu').exec(raw)?.[1];
  const numericPossessive = new RegExp(`\\b${name}['’]s\\s+(?:udh(?:aa?)r?|credit)\\b`, 'iu').exec(raw)?.[1];
  const candidate = leading || possessive || trailing || numericPossessive;
  if (!candidate) return null;
  const excluded = new Set(['i', 'me', 'myself', 'you', 'we', 'us', 'they', 'he', 'she', 'it', 'a', 'the', 'customer', 'shop', 'sale', 'credit', 'record', 'add', 'please', 'goods', 'worth']);
  const parts = candidate.trim().split(/\s+/);
  if (parts.some((part) => excluded.has(part.toLowerCase()))) return null;
  return parts.map((part) => part[0].toLocaleUpperCase() + part.slice(1)).join(' ');
}

const NAME_MARKERS = {
  hi: new Set(['ने', 'को', 'का', 'की', 'के', 'से', 'पर', 'मुझे', 'मुझको', 'नाम', 'खाते']),
  te: new Set(['కు', 'కి', 'కోసం', 'నాకు', 'పేరు', 'మీద', 'నుండి', 'చెల్లించాడు', 'చెల్లించింది', 'బాకీ', 'ఉధార్']),
};

function findNativeCustomer(raw, language) {
  const scriptPattern = language === 'hi' ? /[\u0900-\u097f]/u : /[\u0c00-\u0c7f]/u;
  const tokens = String(raw).normalize('NFC').trim().split(/\s+/);
  const nameParts = [];
  for (const token of tokens) {
    const clean = token.replace(/[।,.!?]+$/u, '');
    if (!scriptPattern.test(clean) || NAME_MARKERS[language].has(clean)) break;
    if ((language === 'te' && ['గారు', 'గారూ'].includes(clean)) || (language === 'hi' && ['जी', 'श्री'].includes(clean))) continue;
    nameParts.push(clean);
  }
  if (nameParts.length) return nameParts.join(' ').trim();

  // Browser recognition may transliterate names to Latin script while returning
  // the rest of a Telugu or Hindi utterance in its selected Indic script.
  const latinLeading = /^([A-Za-z][A-Za-z'-]*(?:\s+[A-Za-z][A-Za-z'-]*){0,2})(?=\s+(?:\d|రూ|रुप|ఉధార|అప్పు|చెల్ల|ने|को))/iu.exec(String(raw).trim());
  if (latinLeading) {
    const parts = latinLeading[1].trim().split(/\s+/);
    if (['garu', 'garoo', 'ji', 'sir', 'madam'].includes(parts.at(-1).toLocaleLowerCase())) parts.pop();
    return parts.map((part) => part.replace(/^\p{L}/u, (letter) => letter.toLocaleUpperCase())).join(' ') || null;
  }
  return null;
}

function makeResult(intent, language, fields = {}) {
  const isTransaction = ['SALE', 'CREDIT', 'PAYMENT'].includes(intent);
  return {
    intent,
    intentGroup: isTransaction ? 'TRANSACTION' : 'QUERY',
    transactionType: isTransaction ? intent : null,
    direction: intent === 'CREDIT' ? 'CUSTOMER_OWES_SHOP'
      : intent === 'PAYMENT' ? 'CUSTOMER_PAID_SHOP'
        : intent === 'SALE' ? 'SHOP_SOLD_TO_CUSTOMER' : null,
    amount: null,
    customerName: null,
    description: '',
    requiresConfirmation: isTransaction,
    message: VOICE_TEXT[language].unknown,
    ...fields,
  };
}

function formatAmount(amount, language) {
  return new Intl.NumberFormat(AMOUNT_FORMATTER[language], {
    style: 'currency', currency: 'INR', maximumFractionDigits: 0,
  }).format(amount);
}

function makeTransaction(type, language, amount, customerName, transcript) {
  const descriptions = {
    en: { CREDIT: 'Customer credit (Udhaar)', PAYMENT: 'Customer repayment received', SALE: 'Shop sale' },
    hi: { CREDIT: 'ग्राहक का उधार', PAYMENT: 'ग्राहक से भुगतान प्राप्त', SALE: 'दुकान की बिक्री' },
    te: { CREDIT: 'కస్టమర్ బాకీ', PAYMENT: 'కస్టమర్ నుంచి చెల్లింపు', SALE: 'దుకాణం అమ్మకం' },
  };
  const message = VOICE_TEXT[language].transactionConfirmation({
    type, customer: customerName, amount: formatAmount(amount, language),
  });
  return makeResult(type, language, {
    transactionType: type,
    direction: type === 'CREDIT' ? 'CUSTOMER_OWES_SHOP' : type === 'PAYMENT' ? 'CUSTOMER_PAID_SHOP' : 'SHOP_SOLD_TO_CUSTOMER',
    amount,
    customerName: customerName || null,
    description: descriptions[language][type],
    originalTranscript: transcript,
    requiresConfirmation: true,
    message,
  });
}

export function parseNaturalCommand(transcript, language = 'en') {
  const lang = ['en', 'hi', 'te'].includes(language) ? language : 'en';
  const raw = String(transcript || '').normalize('NFC').trim();
  if (!raw) return null;
  const lex = PATTERNS[lang];
  const matches = (key, value) => lex[key].test(value) || (lang !== 'en' && PATTERNS.en[key].test(value));
  const customerName = lang === 'en' ? findEnglishCustomer(raw) : findNativeCustomer(raw, lang);
  const text = raw.toLocaleLowerCase();

  if (matches('salesQuery', text)) return makeResult('CHECK_SALES', lang, { message: VOICE_TEXT[lang].saleQuery({ amount: '…', count: '…' }) });
  if (customerName && matches('balanceQuery', text) && !matches('payment', text) && !(matches('credit', text) && getAmount(raw))) {
    return makeResult('CHECK_CUSTOMER_BALANCE', lang, { customerName, message: VOICE_TEXT[lang].balance({ customer: customerName, amount: '…' }) });
  }
  if (matches('creditQuery', text)) return makeResult('CHECK_CREDIT', lang, { message: VOICE_TEXT[lang].creditQuery({ amount: '…' }) });

  const amount = getAmount(raw);
  if (!amount) return null;
  if (matches('payment', text)) {
    return customerName
      ? makeTransaction('PAYMENT', lang, amount, customerName, raw)
      : makeResult('UNKNOWN', lang, { message: VOICE_TEXT[lang].paymentCustomerRequired });
  }
  if (matches('credit', text)) return makeTransaction('CREDIT', lang, amount, customerName, raw);
  if (matches('sale', text)) return makeTransaction('SALE', lang, amount, customerName, raw);
  return null;
}
