import { VOICE_TEXT } from '../data/voiceTranslations.js';
import { parseNaturalCommand } from './naturalLanguage.js';

export function processVoiceCommand(transcript, language = 'en') {
  const lang = ['en', 'hi', 'te'].includes(language) ? language : 'en';
  const result = parseNaturalCommand(transcript, lang);
  return result || {
    intent: 'UNKNOWN',
    intentGroup: 'QUERY',
    transactionType: null,
    direction: null,
    amount: null,
    customerName: null,
    description: '',
    requiresConfirmation: false,
    message: VOICE_TEXT[lang].retry,
  };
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
  return command.message;
}
