import { useEffect, useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { ArrowUpRight, Bot, Send, Sparkles } from 'lucide-react';
import api from '../services/api.js';
import './BusinessAnalyst.css';

const copy = {
  en: { title: 'AI Business Analyst', subtitle: 'Your intelligent shop advisor', welcome: "Hello! I'm your VoiceSakhi Business Analyst. I can help you understand your sales, customers, inventory and business performance. What would you like to know today?", placeholder: 'Ask about sales, customers, or inventory…', send: 'Ask analyst', suggestions: ['What are my total sales today?', 'Compare this week with last week', 'Which customers have the highest outstanding credit?', 'Which products are running low?'], loading: 'Checking your shop records…', error: 'I could not load an analysis. Please try again.', facts: 'From your shop records', chart: 'Sales by day' },
  hi: { title: 'AI व्यवसाय विश्लेषक', subtitle: 'आपकी दुकान का बुद्धिमान सलाहकार', welcome: 'नमस्ते! मैं VoiceSakhi व्यवसाय विश्लेषक हूँ। मैं बिक्री, ग्राहकों, स्टॉक और कारोबार समझने में मदद कर सकता हूँ। आज आप क्या जानना चाहते हैं?', placeholder: 'बिक्री, ग्राहक या स्टॉक के बारे में पूछें…', send: 'विश्लेषण पूछें', suggestions: ['आज की कुल बिक्री कितनी है?', 'इस सप्ताह की तुलना पिछले सप्ताह से करें', 'किन ग्राहकों का सबसे अधिक बकाया है?', 'कौन से उत्पाद कम स्टॉक में हैं?'], loading: 'दुकान के रिकॉर्ड देखे जा रहे हैं…', error: 'विश्लेषण लोड नहीं हुआ। फिर कोशिश करें।', facts: 'दुकान के रिकॉर्ड से', chart: 'दिन के अनुसार बिक्री' },
  te: { title: 'AI వ్యాపార విశ్లేషకుడు', subtitle: 'మీ దుకాణానికి తెలివైన సలహాదారు', welcome: 'నమస్కారం! నేను VoiceSakhi వ్యాపార విశ్లేషకుడిని. అమ్మకాలు, కస్టమర్లు, నిల్వలు మరియు వ్యాపార పనితీరును అర్థం చేసుకోవడంలో సహాయపడతాను. ఈరోజు మీరు ఏమి తెలుసుకోవాలనుకుంటున్నారు?', placeholder: 'అమ్మకాలు, కస్టమర్లు లేదా నిల్వల గురించి అడగండి…', send: 'విశ్లేషణ అడగండి', suggestions: ['ఈరోజు మొత్తం అమ్మకాలు ఎంత?', 'ఈ వారాన్ని గత వారంతో పోల్చండి', 'ఎక్కువ బాకీ ఉన్న కస్టమర్లు ఎవరు?', 'ఏ ఉత్పత్తుల నిల్వ తక్కువగా ఉంది?'], loading: 'దుకాణ రికార్డులను పరిశీలిస్తోంది…', error: 'విశ్లేషణను లోడ్ చేయలేకపోయాను. మళ్లీ ప్రయత్నించండి.', facts: 'మీ దుకాణ రికార్డుల నుంచి', chart: 'రోజువారీ అమ్మకాలు' },
};
const money = (value, language) => new Intl.NumberFormat(language === 'en' ? 'en-IN' : `${language}-IN`, { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(Number(value) || 0);

function normalizeAnswer(answer) {
  return String(answer || '')
    .replace(/^\s*```(?:markdown|md)?\s*/i, '')
    .replace(/\s*```\s*$/, '')
    .replace(/\bINR\s*(?=\d)/gi, '₹')
    .replace(/\bRs\.?\s*(?=\d)/gi, '₹');
}

function InsightCards({ items, language, strings }) {
  const insights = useMemo(() => items.flatMap(({ tool, result }) => {
    if (!result || result.error) return [];
    if (tool === 'get_sales_summary') return [{ key: tool, title: `${result.range.startDate} – ${result.range.endDate}`, metrics: [[language === 'te' ? 'అమ్మకాలు' : language === 'hi' ? 'बिक्री' : 'Sales', money(result.sales, language)], [language === 'te' ? 'లావాదేవీలు' : language === 'hi' ? 'लेन-देन' : 'Transactions', result.saleCount], [language === 'te' ? 'రోజువారీ సగటు' : language === 'hi' ? 'औसत दैनिक बिक्री' : 'Average daily sales', money(result.averageDailySales, language)]], chart: result.daily || [], list: result.highestSalesDay ? [`${language === 'te' ? 'అత్యధిక అమ్మకాలు' : language === 'hi' ? 'सबसे अधिक बिक्री' : 'Highest sales'}: ${result.highestSalesDay.date} · ${money(result.highestSalesDay.sales, language)}`] : [] }];
    if (tool === 'compare_sales_periods') return [{ key: tool, title: language === 'te' ? 'వారపు పోలిక' : language === 'hi' ? 'साप्ताहिक तुलना' : 'Weekly comparison', metrics: [[language === 'te' ? 'ఈ వారం' : language === 'hi' ? 'इस सप्ताह' : 'This week', money(result.thisWeek?.sales, language)], [language === 'te' ? 'గత వారం' : language === 'hi' ? 'पिछले सप्ताह' : 'Last week', money(result.lastWeek?.sales, language)], [language === 'te' ? 'మార్పు' : language === 'hi' ? 'बदलाव' : 'Change', result.changePercent === null ? '—' : `${result.changePercent.toFixed(1)}%`]] }];
    if (tool === 'get_customer_credit_summary' || tool === 'get_pending_customer_payments') return [{ key: tool, title: language === 'te' ? 'కస్టమర్ బాకీలు' : language === 'hi' ? 'ग्राहक बकाया' : 'Customer balances', metrics: [[language === 'te' ? 'మొత్తం బాకీ' : language === 'hi' ? 'कुल बकाया' : 'Total outstanding', money(result.totalOutstanding, language)], [language === 'te' ? 'కస్టమర్లు' : language === 'hi' ? 'ग्राहक' : 'Customers', result.customerCount]], list: result.customers?.slice(0, 5).map((customer) => `${customer.name} · ${money(customer.outstanding, language)}`) }];
    if (tool === 'get_low_stock_products') return [{ key: tool, title: language === 'te' ? 'తక్కువ నిల్వ' : language === 'hi' ? 'कम स्टॉक' : 'Low stock', metrics: [[language === 'te' ? 'ఉత్పత్తులు' : language === 'hi' ? 'उत्पाद' : 'Products', result.count]], list: result.products?.slice(0, 8).map((product) => `${product.name} · ${product.quantity} ${product.unit} (min ${product.minimumStock})`) }];
    if (tool === 'get_inventory_summary') return [{ key: tool, title: language === 'te' ? 'నిల్వల సారాంశం' : language === 'hi' ? 'स्टॉक सारांश' : 'Inventory summary', metrics: [[language === 'te' ? 'ఉత్పత్తులు' : language === 'hi' ? 'उत्पाद' : 'Products', result.productCount], [language === 'te' ? 'తక్కువ నిల్వ' : language === 'hi' ? 'कम स्टॉक' : 'Low stock', result.lowStockCount], [language === 'te' ? 'జాబితా ధర విలువ' : language === 'hi' ? 'सूची मूल्य' : 'Listed price value', money(result.inventoryValueAtListedPrices, language)]] }];
    if (tool === 'get_top_selling_products') return [{ key: tool, title: language === 'te' ? 'అత్యధిక అమ్మకాలు' : language === 'hi' ? 'सबसे अधिक बिके' : 'Top selling products', list: result.products?.slice(0, 8).map((product) => `${product.name} · ${money(product.revenue, language)} (${product.transactionCount})`), note: result.coverage }];
    if (tool === 'get_slow_moving_products') return [{ key: tool, title: language === 'te' ? 'ఇటీవల అమ్మకాలు కనిపించని ఉత్పత్తులు' : language === 'hi' ? 'हाल में बिक्री नहीं दिखे उत्पाद' : 'No exact sales match in recent records', list: result.productsWithNoExactMatch?.slice(0, 8).map((product) => `${product.name} · ${product.quantity} ${product.unit}`), note: result.coverage }];
    if (tool === 'get_customer_activity') return [{ key: tool, title: language === 'te' ? 'కస్టమర్ కొనుగోలు అలవాట్లు' : language === 'hi' ? 'ग्राहक खरीद गतिविधि' : 'Customer activity', list: [...(result.frequentCustomers?.slice(0, 5).map((customer) => `${customer.name} · ${customer.purchases} purchases`) || []), ...(result.notRecentlyPurchased?.slice(0, 5).map((customer) => `${customer.name} · no purchase in ${result.days} days`) || [])], note: result.note }];
    return [];
  }), [items, language]);
  return <>{insights.map((insight) => <section className="ba-insight" key={insight.key}><h4>{insight.title}</h4><div className="ba-metrics">{insight.metrics?.map(([label, value]) => <div key={label}><small>{label}</small><b>{value}</b></div>)}</div>{insight.chart?.length > 0 && <div className="ba-chart"><p>{strings.chart}</p><ResponsiveContainer width="100%" height={190}><BarChart data={insight.chart}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="date" tickFormatter={(date) => date.slice(5)} /><YAxis width={60} tickFormatter={(value) => new Intl.NumberFormat(language === 'en' ? 'en-IN' : `${language}-IN`, { notation: 'compact' }).format(value)} /><Tooltip formatter={(value) => money(value, language)} /><Bar dataKey="sales" name={language === 'te' ? 'అమ్మకాలు' : language === 'hi' ? 'बिक्री' : 'Sales'} fill="#26815d" radius={[5, 5, 0, 0]} /></BarChart></ResponsiveContainer></div>}{insight.list?.length > 0 && <ul>{insight.list.map((item) => <li key={item}>{item}</li>)}</ul>}{insight.note && <small className="ba-note">{insight.note}</small>}</section>)}</>;
}

export default function BusinessAnalyst({ selectedLanguage = 'en' }) {
  const language = ['en', 'hi', 'te'].includes(selectedLanguage) ? selectedLanguage : 'en';
  const strings = copy[language];
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [geminiAvailable, setGeminiAvailable] = useState(null);
  useEffect(() => { api.get('/status').then(({ data }) => setGeminiAvailable(data.geminiAvailable)).catch(() => {}); }, []);
  const sendQuestion = async (value = question) => {
    const prompt = value.trim();
    if (!prompt || loading) return;
    setQuestion(''); setError(''); setMessages((existing) => [...existing, { role: 'user', text: prompt }]); setLoading(true);
    try {
      const response = await api.post('/agent/analysis/chat', { question: prompt, language }, { timeout: 90000 });
      setMessages((existing) => [...existing, { role: 'assistant', text: response.data.data.answer, data: response.data.data.data || [] }]);
    } catch (failure) {
      if (failure.response) setError(failure.response.data?.message || `The analysis API returned HTTP ${failure.response.status}.`);
      else if (failure.code === 'ECONNABORTED') setError('The analysis request timed out. Check that the backend and Gemini service are responding, then retry.');
      else {
        let backend = failure.config?.baseURL || 'the configured API';
        try { backend = new URL(backend, window.location.origin).host; } catch { /* retain configured value */ }
        setError(`Cannot reach the VoiceSakhi backend at ${backend}. Check VITE_API_URL and that the backend is running.`);
      }
    }
    finally { setLoading(false); }
  };
  return <section className="business-analyst">
    <header className="ba-header"><div className="ba-mark"><Bot size={23} /></div><div><span className="ba-kicker"><Sparkles size={14} /> VoiceSakhi</span><h2>{strings.title}</h2><p>{strings.subtitle}</p></div><span className="ba-readonly"><ArrowUpRight size={14} /> Read only</span></header>
    <div className="ba-chat" aria-live="polite">
      {geminiAvailable === false && <p className="ba-error" role="status">Gemini API key is not configured. AI analysis is unavailable; your shop records remain accessible.</p>}
      {messages.length === 0 && <div className="ba-welcome"><div className="ba-welcome-icon"><Sparkles size={22} /></div><p>{strings.welcome}</p><span>{strings.facts}</span><div className="ba-suggestions">{strings.suggestions.map((suggestion) => <button key={suggestion} type="button" onClick={() => sendQuestion(suggestion)} disabled={loading}>{suggestion}</button>)}</div></div>}
      {messages.map((message, index) => <article key={`${index}-${message.role}`} className={`ba-message ba-message--${message.role}`}><b>{message.role === 'user' ? (language === 'te' ? 'మీరు' : language === 'hi' ? 'आप' : 'You') : 'VoiceSakhi'}</b>{message.role === 'assistant' ? <div className="ba-answer"><ReactMarkdown remarkPlugins={[remarkGfm]}>{normalizeAnswer(message.text)}</ReactMarkdown></div> : <p className="ba-user-text">{message.text}</p>}{message.data && <InsightCards items={message.data} language={language} strings={strings} />}</article>)}
      {loading && <div className="ba-loading"><span />{strings.loading}</div>}
      {error && <p className="ba-error" role="alert">{error}</p>}
    </div>
    <form className="ba-input" onSubmit={(event) => { event.preventDefault(); sendQuestion(); }}><textarea value={question} onChange={(event) => setQuestion(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); sendQuestion(); } }} placeholder={strings.placeholder} maxLength={1000} rows={2} /><button type="submit" disabled={!question.trim() || loading} aria-label={strings.send}><Send size={17} /><span>{strings.send}</span></button></form>
    <p className="ba-footnote">{strings.facts} · {language === 'te' ? 'ఈ అనుభవం చదవడానికి మాత్రమే.' : language === 'hi' ? 'यह अनुभव केवल पढ़ने के लिए है।' : 'Analysis tools cannot change shop records.'}</p>
  </section>;
}
