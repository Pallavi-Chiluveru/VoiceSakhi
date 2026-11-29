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
import { adjustProductStock, getProductByName, getProducts } from '../services/api.js';
import { VOICE_LANGUAGES, VOICE_SAMPLES, VOICE_TEXT } from '../data/voiceTranslations.js';
import { createTransaction } from '../services/api.js';
import './VoiceAssistant.css';

const STATUS = { READY: 'READY', LISTENING: 'LISTENING', PROCESSING: 'PROCESSING', RESPONSE: 'RESPONSE', ERROR: 'ERROR' };

export default function VoiceAssistant({
  selectedLanguage,
  onTransactionSaved,
  metrics,
  transactions,
}) {
  const [localLanguage, setLocalLanguage] = useState(selectedLanguage);
  useEffect(() => setLocalLanguage(selectedLanguage), [selectedLanguage]);
  const currentLanguage = VOICE_LANGUAGES.find((language) => language.appCode === localLanguage || language.code === localLanguage) || VOICE_LANGUAGES[0];
  const speechLang = currentLanguage.code;
  const strings = VOICE_TEXT[currentLanguage.appCode];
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

  const recognitionRef = useRef(null);
  const processingTimerRef = useRef(null);
  const requestLockRef = useRef(false);
  const commandKeyRef = useRef('');

  const SpeechRecognitionAPI =
    typeof window !== 'undefined'
      ? window.SpeechRecognition || window.webkitSpeechRecognition
      : null;

  const isSupported = Boolean(SpeechRecognitionAPI);

  const speakResponse = useCallback(
    (text) => {
      if (!ttsEnabled || typeof window === 'undefined' || !('speechSynthesis' in window)) {
        return;
      }
      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = speechLang;
        utterance.rate = 0.98;
        window.speechSynthesis.speak(utterance);
      } catch {
        // Ignore TTS playback errors silently
      }
    },
    [speechLang, ttsEnabled]
  );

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
        const result = processVoiceCommand(transcript, currentLanguage.appCode);
        let replyText = commandResponse(result, metrics, transactions, currentLanguage.appCode);
        if (result.intent === 'CHECK_STOCK') {
          try {
            const response = await getProductByName(result.productName);
            const product = response.data;
            replyText = `${product.name}: ${product.quantity} ${product.unit} available.`;
            setInventoryResult(replyText);
          } catch (error) { replyText = error.message; setInventoryResult(replyText); }
        } else if (result.intent === 'SHOW_LOW_STOCK') {
          try {
            const response = await getProducts();
            const low = (response.data || []).filter((product) => Number(product.quantity) <= Number(product.minimumStock ?? 5));
            replyText = low.length ? `Low stock: ${low.map((product) => `${product.name} (${product.quantity} ${product.unit})`).join(', ')}.` : 'No products are currently at or below minimum stock.';
            setInventoryResult(replyText);
          } catch (error) { replyText = error.message; setInventoryResult(replyText); }
        } else {
          setInventoryResult('');
        }

        setCommandResult(result);
        setAssistantReply(replyText);
        setStatus(STATUS.RESPONSE);
        speakResponse(replyText);
      }, 380);
    },
    [metrics, transactions, speakResponse, currentLanguage.appCode]
  );

  const startListening = () => {
    setErrorMessage('');
    setSaveError('');
    setConfirmedState(null);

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
      recognition.lang = speechLang;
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
            finalTranscript += result[0].transcript;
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
            setErrorMessage(
              'Microphone permission was denied. Please allow microphone access in your browser settings and try again.'
            );
            break;
          case 'no-speech':
            setErrorMessage(strings.retry);
            break;
          case 'audio-capture':
            setErrorMessage('No microphone was found. Please connect a microphone and try again.');
            break;
          case 'network':
            setErrorMessage('Network error occurred during speech recognition. Please check your connection.');
            break;
          default:
            setErrorMessage('Could not capture voice input. Please try again.');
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
      setErrorMessage('Unable to start microphone. Please check browser permissions.');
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
      if (commandResult.intent === 'ADD_STOCK') {
        const response = await getProductByName(commandResult.productName);
        const product = response.data;
        const stockUpdate = await adjustProductStock(product._id, Number(commandResult.amount), true);
        const updated = stockUpdate.data;
        setConfirmedState('yes');
        speakResponse(`Confirmed. Added ${commandResult.amount} ${updated.unit} to ${updated.name}.`);
        setInventoryResult(`${updated.name} now has ${updated.quantity} ${updated.unit} available.`);
        setAssistantReply(`${updated.name} now has ${updated.quantity} ${updated.unit} available.`);
        if (onTransactionSaved) await onTransactionSaved();
        return;
      }
      await createTransaction({
        type: commandResult.intent,
        amount: commandResult.amount,
        description: commandResult.description || 'Voice Entry',
        customerName: commandResult.customerName || undefined,
        confirmed: true,
      }, commandKeyRef.current);

      setConfirmedState('yes');
      speakResponse(strings.saved);
      if (onTransactionSaved) {
        await onTransactionSaved();
      }
    } catch (err) {
      setSaveError(err.message || 'Failed to save transaction to backend.');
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
      </div>

      {/* Language selector */}
      <div className="va-lang-bar" role="group" aria-label={strings.language}>
        {VOICE_LANGUAGES.map((lang) => (
          <button
            key={lang.code}
            type="button"
            className={`va-lang-btn ${speechLang === lang.code ? 'active' : ''}`}
            onClick={() => {
              setLocalLanguage(lang.appCode);
              window.dispatchEvent(new CustomEvent('voicesakhi-language-change', { detail: lang.appCode }));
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
            <strong>Microphone Issue</strong>
            <p>{errorMessage}</p>
          </div>
        </div>
      )}

      {/* Recognized speech output */}
      {recognizedText && (
        <div className="va-panel va-recognized-box">
          <span className="va-panel-label">{strings.recognized}</span>
          <p className="va-recognized-text">â€œ{recognizedText}â€</p>
        </div>
      )}

      {inventoryResult && <div className="va-panel va-recognized-box" role="status"><span className="va-panel-label">Inventory</span><p className="va-recognized-text">{inventoryResult}</p></div>}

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

          {commandResult.requiresConfirmation && <p className="va-confirm-hint">{strings.askConfirmation}</p>}
          {commandResult.requiresConfirmation && (
            <div className="va-details-grid">
              <div className="va-detail-item">
                <span>{strings.detailType}</span>
                <strong>{commandResult.transactionType || commandResult.intent}</strong>
              </div>
              <div className="va-detail-item">
                <span>{strings.detailAmount}</span>
                <strong>
                  {commandResult.amount !== null
                    ? `â‚¹${commandResult.amount.toLocaleString('en-IN')}`
                    : 'â€”'}
                </strong>
              </div>
              <div className="va-detail-item">
                <span>{strings.detailCustomer}</span>
                <strong>{commandResult.customerName || commandResult.productName || 'Walk-in Customer'}</strong>
              </div>
              <div className="va-detail-item">
                <span>{strings.detailDescription}</span>
                <strong>{commandResult.description || 'â€”'}</strong>
              </div>
            </div>
          )}

          {saveError && (
            <div className="va-error-box" role="alert" style={{ marginTop: '12px' }}>
              <AlertCircle size={16} />
              <div>
                <strong>{strings.error}</strong>
                <p>{saveError}</p>
              </div>
            </div>
          )}

          {commandResult.requiresConfirmation ? (
            confirmedState === 'yes' ? (
              <div className="va-success-banner" role="status">
                <CheckCircle2 size={18} />
                <span>{strings.savedStatus}</span>
                <button
                  type="button"
                  className="va-retry-link"
                  onClick={handleReset}
                >
                  <RotateCcw size={13} />
                  New command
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
                      Saving...
                    </>
                  ) : (
                    <>
                      <Check size={16} />
                      {strings.save}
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
                  {strings.cancel}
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
        <div className="va-samples-list">
          <p className="va-sample-heading">{strings.prompt}</p>
          {(VOICE_SAMPLES[currentLanguage.appCode] || VOICE_SAMPLES.en).map((cmd) => (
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
              â€œ{cmd}â€
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
