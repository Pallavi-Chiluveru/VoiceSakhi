import { useState, useEffect, useRef, useCallback } from 'react';
import {
  Mic,
  Square,
  Volume2,
  VolumeX,
  Check,
  X,
  AlertCircle,
  CheckCircle2,
  Sparkles,
  RotateCcw,
  Loader2,
} from 'lucide-react';
import { commandResponse, processVoiceCommand } from '../services/commandProcessor.js';
import { adjustProductStock, getProductByName, getProducts, getCustomers, recordCustomerPayment } from '../services/api.js';
import { VOICE_LANGUAGES, VOICE_SAMPLES, VOICE_SAMPLE_LABELS, VOICE_TEXT } from '../data/voiceTranslations.js';
import { detectTranscriptLanguage, selectSpeechVoice } from '../services/voiceLanguage.js';
import { createTransaction } from '../services/api.js';
import './VoiceAssistant.css';

const STATUS = { READY: 'READY', LISTENING: 'LISTENING', PROCESSING: 'PROCESSING', RESPONSE: 'RESPONSE', ERROR: 'ERROR' };

export default function VoiceAssistant({
  selectedLanguage,
  onTransactionSaved,
  metrics,
  transactions,
}) {
  const [inputLanguage, setInputLanguage] = useState(() => localStorage.getItem('voicesakhi-input-language') || '');
  const currentLanguage = VOICE_LANGUAGES.find((language) => language.appCode === inputLanguage) || VOICE_LANGUAGES[0];
  const speechLang = currentLanguage.code;
  const strings = VOICE_TEXT[selectedLanguage] || VOICE_TEXT.en;
  const [status, setStatus] = useState(STATUS.READY);
  const [recognizedText, setRecognizedText] = useState('');
  const [commandResult, setCommandResult] = useState(null);
  const [assistantReply, setAssistantReply] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [confirmedState, setConfirmedState] = useState(null); // 'yes' | null
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [inventoryResult, setInventoryResult] = useState('');
  const [ttsEnabled, setTtsEnabled] = useState(true);
  const [ttsNotice, setTtsNotice] = useState('');
  const responseLanguage = commandResult?.uiLanguage || selectedLanguage;
  const responseStrings = VOICE_TEXT[responseLanguage] || VOICE_TEXT.en;

  const recognitionRef = useRef(null);
  const processingTimerRef = useRef(null);
  const requestLockRef = useRef(false);
  const commandKeyRef = useRef('');

  const SpeechRecognitionAPI =
    typeof window !== 'undefined'
      ? window.SpeechRecognition || window.webkitSpeechRecognition
      : null;

  const isSupported = Boolean(SpeechRecognitionAPI);

  const speakResponse = useCallback(async (text, language = inputLanguage) => {
    if (!ttsEnabled) return;
    const lang = ['en', 'hi', 'te'].includes(language) ? language : 'en';
    if (typeof window === 'undefined' || !window.speechSynthesis || typeof window.SpeechSynthesisUtterance !== 'function') {
      setTtsNotice((VOICE_TEXT[selectedLanguage] || VOICE_TEXT.en).voiceUnavailable);
      return;
    }
    const synthesis = window.speechSynthesis;
    let voices = synthesis.getVoices();
    if (!voices.length) {
      voices = await new Promise((resolve) => {
        let complete = false;
        const finish = () => {
          if (complete) return;
          complete = true;
          synthesis.removeEventListener?.('voiceschanged', onVoicesChanged);
          resolve(synthesis.getVoices());
        };
        const onVoicesChanged = () => finish();
        synthesis.addEventListener?.('voiceschanged', onVoicesChanged);
        window.setTimeout(finish, 1200);
      });
    }
    const voice = selectSpeechVoice(voices, lang);
    if (!voice) {
      setTtsNotice((VOICE_TEXT[selectedLanguage] || VOICE_TEXT.en).voiceUnavailable);
      return;
    }
    setTtsNotice('');
    try {
      synthesis.cancel();
      const utterance = new window.SpeechSynthesisUtterance(text);
      utterance.voice = voice;
      utterance.lang = ({ en: 'en-IN', hi: 'hi-IN', te: 'te-IN' })[lang];
      utterance.rate = 0.98;
      utterance.onerror = () => setTtsNotice((VOICE_TEXT[selectedLanguage] || VOICE_TEXT.en).voiceUnavailable);
      synthesis.speak(utterance);
    } catch {
      setTtsNotice((VOICE_TEXT[selectedLanguage] || VOICE_TEXT.en).voiceUnavailable);
    }
  }, [inputLanguage, selectedLanguage, ttsEnabled]);

  useEffect(() => {
    return () => {
      if (processingTimerRef.current) {
        clearTimeout(processingTimerRef.current);
      }
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // Ignore cleanup error
        }
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const processTranscript = useCallback(
      async (transcript) => {
      setRecognizedText(transcript);
      setStatus(STATUS.PROCESSING);
      setConfirmedState(null);
      setSaveError('');

      if (processingTimerRef.current) {
        clearTimeout(processingTimerRef.current);
      }

      processingTimerRef.current = setTimeout(async () => {
        const detectedLanguage = detectTranscriptLanguage(transcript, inputLanguage);
        const result = { ...processVoiceCommand(transcript, detectedLanguage), language: detectedLanguage, uiLanguage: detectedLanguage, originalTranscript: transcript };
        let spokenReply = commandResponse(result, metrics, transactions, detectedLanguage);
        let replyText = result.requiresConfirmation
          ? (VOICE_TEXT[detectedLanguage] || VOICE_TEXT.en).transactionConfirmation({ type: result.transactionType || result.intent, customer: result.customerName, amount: new Intl.NumberFormat(detectedLanguage === 'en' ? 'en-IN' : `${detectedLanguage}-IN`, { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(result.amount) })
          : commandResponse(result, metrics, transactions, detectedLanguage);

        if (result.intent === 'CHECK_STOCK') {
          try {
            const response = await getProductByName(result.productName);
            const product = response.data;
            spokenReply = `${product.name}: ${product.quantity} ${product.unit} ${(VOICE_TEXT[detectedLanguage] || VOICE_TEXT.en).available}.`;
            replyText = `${product.name}: ${product.quantity} ${product.unit} ${(VOICE_TEXT[detectedLanguage] || VOICE_TEXT.en).available}.`;
            setInventoryResult(replyText);
          } catch {
            replyText = (VOICE_TEXT[detectedLanguage] || VOICE_TEXT.en).clarification;
            spokenReply = (VOICE_TEXT[detectedLanguage] || VOICE_TEXT.en).clarification;
            setInventoryResult(replyText);
          }
        } else if (result.intent === 'SHOW_LOW_STOCK') {
          try {
            const response = await getProducts();
            const low = (response.data || []).filter((product) => Number(product.quantity) <= Number(product.minimumStock ?? 5));
            const speechText = VOICE_TEXT[detectedLanguage] || VOICE_TEXT.en;
            const uiText = VOICE_TEXT[detectedLanguage] || VOICE_TEXT.en;
            spokenReply = low.length ? `${speechText.stock}: ${low.map((product) => `${product.name} (${product.quantity} ${product.unit})`).join(', ')}.` : speechText.noLowStock;
            replyText = low.length ? `${uiText.stock}: ${low.map((product) => `${product.name} (${product.quantity} ${product.unit})`).join(', ')}.` : uiText.noLowStock;
            setInventoryResult(replyText);
          } catch {
            replyText = (VOICE_TEXT[detectedLanguage] || VOICE_TEXT.en).clarification;
            spokenReply = (VOICE_TEXT[detectedLanguage] || VOICE_TEXT.en).clarification;
            setInventoryResult(replyText);
          }
        } else {
          setInventoryResult('');
        }

        setCommandResult(result);
        setAssistantReply(replyText);
        setStatus(STATUS.RESPONSE);
        speakResponse(spokenReply, detectedLanguage);
      }, 380);
    },
    [metrics, transactions, speakResponse, currentLanguage.appCode, inputLanguage, selectedLanguage]
  );

  const startListening = () => {
    setErrorMessage('');
    setSaveError('');
    setTtsNotice('');
    setConfirmedState(null);

    if (!inputLanguage) {
      setStatus(STATUS.ERROR);
      setErrorMessage(strings.selectSpeechLanguage);
      return;
    }

    if (!isSupported) {
      setStatus(STATUS.ERROR);
      setErrorMessage(strings.unsupported);
      return;
    }

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }

    try {
      const recognition = new SpeechRecognitionAPI();
      recognition.lang = currentLanguage.code;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      recognition.continuous = false;

      let finalTranscript = '';

      recognition.onstart = () => {
        setStatus(STATUS.LISTENING);
        setRecognizedText('');
        setAssistantReply('');
        setCommandResult(null);
      };

      recognition.onresult = (event) => {
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const result = event.results[i];
          if (result.isFinal) {
            finalTranscript += `${finalTranscript ? ' ' : ''}${result[0].transcript}`;
          } else {
            interim += result[0].transcript;
          }
        }
        setRecognizedText(finalTranscript || interim);
      };

      recognition.onerror = (event) => {
        setStatus(STATUS.ERROR);
        switch (event.error) {
          case 'not-allowed':
          case 'service-not-allowed':
            setErrorMessage(strings.micDenied);
            break;
          case 'no-speech':
            setErrorMessage(strings.retry);
            break;
          case 'audio-capture':
            setErrorMessage(strings.noMicrophone);
            break;
          case 'network':
            setErrorMessage(strings.networkError);
            break;
          default:
            setErrorMessage(strings.captureError);
        }
      };

      recognition.onend = () => {
        if (finalTranscript.trim()) {
          processTranscript(finalTranscript.trim());
        } else {
          setStatus((prev) => (prev === STATUS.LISTENING ? STATUS.READY : prev));
        }
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      setStatus(STATUS.ERROR);
      setErrorMessage(strings.startError);
    }
  };

  const stopListening = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        setStatus(STATUS.READY);
      }
    } else {
      setStatus(STATUS.READY);
    }
  };

  const handleConfirmYes = async () => {
    if (!commandResult || !commandResult.amount || isSaving || requestLockRef.current || confirmedState === 'yes') return;

    requestLockRef.current = true;
    setIsSaving(true);
    setSaveError('');
    if (!commandKeyRef.current) commandKeyRef.current = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`;

    try {
      const commandLanguage = commandResult.language || inputLanguage;
      const responseLanguage = commandResult.language || inputLanguage;
      const responseStrings = VOICE_TEXT[responseLanguage] || VOICE_TEXT.en;
      const speechStrings = VOICE_TEXT[commandLanguage] || VOICE_TEXT.en;
      if (commandResult.intent === 'ADD_STOCK') {
        const response = await getProductByName(commandResult.productName);
        const product = response.data;
        const stockUpdate = await adjustProductStock(product._id, Number(commandResult.amount), true);
        const updated = stockUpdate.data;
        setConfirmedState('yes');
        const stockReply = responseStrings.stockAdded({ amount: commandResult.amount, unit: updated.unit, name: updated.name });
        speakResponse(speechStrings.stockAdded({ amount: commandResult.amount, unit: updated.unit, name: updated.name }), commandLanguage);
        setInventoryResult(stockReply);
        setAssistantReply(stockReply);
        if (onTransactionSaved) await onTransactionSaved();
        return;
      }
      if (commandResult.intent === 'PAYMENT') {
        if (!commandResult.customerName) throw new Error(responseStrings.paymentCustomerRequired);
        const response = await getCustomers();
        const normalize = (value) => String(value || '').normalize('NFC').trim().toLocaleLowerCase();
        const customer = (response.data || []).find((item) => normalize(item.name) === normalize(commandResult.customerName));
        if (!customer) throw new Error(responseStrings.customerMissing({ customer: commandResult.customerName }));
        await recordCustomerPayment(customer._id, {
          amount: commandResult.amount,
          description: commandResult.description || responseStrings.paymentSaved({ customer: customer.name, amount: commandResult.amount }),
          originalTranscript: commandResult.originalTranscript,
          detectedInputLanguage: commandLanguage,
        });
        setConfirmedState('yes');
        const formattedPayment = new Intl.NumberFormat(commandLanguage === 'en' ? 'en-IN' : `${commandLanguage}-IN`, { style: 'currency', currency: 'INR' }).format(commandResult.amount);
        setAssistantReply(responseStrings.paymentSaved({ customer: customer.name, amount: formattedPayment }));
        speakResponse(speechStrings.paymentSaved({ customer: customer.name, amount: formattedPayment }), commandLanguage);
        if (onTransactionSaved) await onTransactionSaved();
        return;
      }
      await createTransaction({
        type: commandResult.intent,
        amount: commandResult.amount,
        description: commandResult.description || 'Voice Entry',
        customerName: commandResult.customerName || undefined,
        originalTranscript: commandResult.originalTranscript,
        detectedInputLanguage: commandLanguage,
        confirmed: true,
      }, commandKeyRef.current);

      setConfirmedState('yes');
      setAssistantReply(responseStrings.transactionSaved);
      speakResponse(speechStrings.transactionSaved, commandLanguage);
      if (onTransactionSaved) {
        await onTransactionSaved();
      }
    } catch (err) {
      const failedLanguage = commandResult.language || inputLanguage;
      const failure = (VOICE_TEXT[commandResult.language || inputLanguage] || VOICE_TEXT.en).saveFailed;
      setSaveError(failure);
      setAssistantReply(failure);
      speakResponse((VOICE_TEXT[failedLanguage] || VOICE_TEXT.en).saveFailed, failedLanguage);
    } finally {
      requestLockRef.current = false;
      setIsSaving(false);
    }
  };

  const handleReset = () => {
    commandKeyRef.current = '';
    setConfirmedState(null);
    setSaveError('');
    setStatus(STATUS.READY);
    setAssistantReply('');
    setCommandResult(null);
    setRecognizedText('');
    setErrorMessage('');
  };

  const isListening = status === STATUS.LISTENING;
  const isProcessing = status === STATUS.PROCESSING;

  const statusTone =
    status === STATUS.LISTENING
      ? 'listening'
      : status === STATUS.PROCESSING
        ? 'processing'
        : status === STATUS.RESPONSE
          ? 'response'
          : status === STATUS.ERROR
            ? 'error'
            : 'ready';

  return (
    <section className="va-card" aria-label="VoiceSakhi Assistant">
      <div className="va-header">
        <div className="va-title-group">
          <span className="va-badge">
            <Sparkles size={14} />
            {strings.assistant}
          </span>
          <span className={`va-status-pill va-status-pill--${statusTone}`}>
            <span className="va-status-dot" />
            {strings[status.toLowerCase()]}
          </span>
        </div>

        <button
          type="button"
          className="va-tts-toggle"
          onClick={() => setTtsEnabled((prev) => !prev)}
          title={ttsEnabled ? 'Mute voice response' : 'Enable voice response'}
          aria-label={ttsEnabled ? 'Mute voice response' : 'Enable voice response'}
        >
          {ttsEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
          <span>{ttsEnabled ? strings.voiceOn : strings.muted}</span>
        </button>
        {ttsNotice && <span className="va-unsupported-note" role="status">{ttsNotice}</span>}
      </div>

      {/* Language selector */}
      <div className="va-lang-bar" role="group" aria-label={strings.language}>
        {VOICE_LANGUAGES.map((lang) => (
          <button
            key={lang.code}
            type="button"
            className={`va-lang-btn ${inputLanguage === lang.appCode ? 'active' : ''}`}
            onClick={() => {
              setInputLanguage(lang.appCode);
              localStorage.setItem('voicesakhi-input-language', lang.appCode);
            }}
            disabled={isListening}
          >
            {lang.native}
          </button>
        ))}
      </div>

      {/* Center animated microphone */}
      <div className="va-mic-center">
        <button
          type="button"
          className={`va-mic-btn ${isListening ? 'is-listening' : ''} ${isProcessing ? 'is-processing' : ''}`}
          onClick={isListening ? stopListening : startListening}
          aria-label={isListening ? strings.listeningHint : strings.mic}
          disabled={isProcessing || isSaving}
        >
          <span className="va-mic-ring va-mic-ring-1" aria-hidden="true" />
          <span className="va-mic-ring va-mic-ring-2" aria-hidden="true" />
          <span className="va-mic-core">
            <Mic size={34} strokeWidth={2.2} />
          </span>
        </button>

        <p className="va-tap-label">
          {isListening
            ? strings.listeningHint
            : isProcessing
              ? strings.processingHint
              : strings.mic}
        </p>

        {isListening && (
          <div className="va-controls-row">
            <div className="va-wave" aria-hidden="true">
              <span />
              <span />
              <span />
              <span />
              <span />
            </div>
            <button
              type="button"
              className="va-stop-btn"
              onClick={stopListening}
            >
              <Square size={14} fill="currentColor" />
              Stop Listening
            </button>
          </div>
        )}
      </div>

      {/* Error banner */}
      {status === STATUS.ERROR && errorMessage && (
        <div className="va-error-box" role="alert">
          <AlertCircle size={18} />
          <div>
            <strong>{strings.micIssue}</strong>
            <p>{errorMessage}</p>
          </div>
        </div>
      )}

      {/* Recognized speech output */}
      {recognizedText && (
        <div className="va-panel va-recognized-box">
          <span className="va-panel-label">{strings.recognized}</span>
          <p className="va-recognized-text">{recognizedText}</p>
        </div>
      )}

      {inventoryResult && <div className="va-panel va-recognized-box" role="status"><span className="va-panel-label">{strings.inventory}</span><p className="va-recognized-text">{inventoryResult}</p></div>}

      {/* Assistant response & detected intent details */}
      {status === STATUS.RESPONSE && commandResult && (
        <div className="va-panel va-assistant-box">
          <div className="va-intent-header">
            <span className="va-panel-label">{strings.assistant}</span>
            <span className={`va-intent-tag va-intent-tag--${commandResult.intent.toLowerCase()}`}>
              Intent: {commandResult.intent}
            </span>
          </div>

          <p className="va-assistant-text">{assistantReply}</p>

          {commandResult.requiresConfirmation && <p className="va-confirm-hint">{responseStrings.askConfirmation}</p>}
          {commandResult.requiresConfirmation && (
            <div className="va-details-grid">
              <div className="va-detail-item">
                <span>{responseStrings.detailType}</span>
                <strong>{commandResult.transactionType || commandResult.intent}</strong>
              </div>
              <div className="va-detail-item">
                <span>{responseStrings.detailAmount}</span>
                <strong>
                  {commandResult.amount !== null
                    ? new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(commandResult.amount)
                    : '—'}
                </strong>
              </div>
              <div className="va-detail-item">
                <span>{responseStrings.detailCustomer}</span>
                <strong>{commandResult.customerName || commandResult.productName || 'Walk-in Customer'}</strong>
              </div>
              <div className="va-detail-item">
                <span>{responseStrings.detailDescription}</span>
                <strong>{commandResult.description || '—'}</strong>
              </div>
              {commandResult.direction && <div className="va-detail-item">
                <span>{responseStrings.direction}</span>
                <strong>{commandResult.direction === 'CUSTOMER_OWES_SHOP' ? responseStrings.directionCredit : commandResult.direction === 'CUSTOMER_PAID_SHOP' ? responseStrings.directionPayment : responseStrings.directionSale}</strong>
              </div>}
            </div>
          )}

          {saveError && (
            <div className="va-error-box" role="alert" style={{ marginTop: '12px' }}>
              <AlertCircle size={16} />
              <div>
                  <strong>{strings.errorLabel}</strong>
                <p>{saveError}</p>
              </div>
            </div>
          )}

          {commandResult.requiresConfirmation ? (
            confirmedState === 'yes' ? (
              <div className="va-success-banner" role="status">
                <CheckCircle2 size={18} />
                <span>{VOICE_TEXT[commandResult.language || inputLanguage].savedStatus}</span>
                <button
                  type="button"
                  className="va-retry-link"
                  onClick={handleReset}
                >
                  <RotateCcw size={13} />
                  {VOICE_TEXT[commandResult.language || inputLanguage].newCommand}
                </button>
              </div>
            ) : (
              <div className="va-confirm-actions">
                <button
                  type="button"
                  className="va-btn va-btn-yes"
                  onClick={handleConfirmYes}
                  disabled={isSaving}
                >
                  {isSaving ? (
                    <>
                      <Loader2 size={15} className="spin" />
                      {responseStrings.saving}
                    </>
                  ) : (
                    <>
                      <Check size={16} />
                      {responseStrings.save}
                    </>
                  )}
                </button>
                <button
                  type="button"
                  className="va-btn va-btn-no"
                  onClick={handleReset}
                  disabled={isSaving}
                >
                  <X size={16} />
                  {responseStrings.cancel}
                </button>
              </div>
            )
          ) : (
            <div className="va-query-actions">
              <button
                type="button"
                className="va-btn va-btn-no"
                onClick={handleReset}
                disabled={isSaving}
              >
                <RotateCcw size={14} />
                {strings.prompt}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Sample interaction helpers */}
      <div className="va-footer">
        {!isSupported && (
          <span className="va-unsupported-note">
            {strings.unsupported}
          </span>
        )}
        <div className={`va-samples-list va-samples-list--${inputLanguage}`}>
          <p className="va-sample-heading">{inputLanguage ? `${strings.language}: ${currentLanguage.native} · ${VOICE_SAMPLE_LABELS[inputLanguage]}` : strings.selectSpeechLanguage}</p>
          {(VOICE_SAMPLES[inputLanguage] || []).map((cmd) => (
            <button
              key={cmd}
              type="button"
              className="va-sample-btn"
              onClick={() => {
                setErrorMessage('');
                processTranscript(cmd);
              }}
              disabled={isListening || isProcessing || isSaving}
            >
              {cmd}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}



