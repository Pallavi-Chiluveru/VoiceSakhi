import { useState } from 'react';
import { Mic, MicOff, Send, Sparkles, Volume2, CheckCircle2 } from 'lucide-react';
import { LANGUAGES, SAMPLE_VOICE_PROMPTS } from '../data/sampleData';

export default function VoiceAssistantCard({
  selectedLanguage,
  onVoiceAction,
  compact = false,
}) {
  const [isListening, setIsListening] = useState(false);
  const [customInput, setCustomInput] = useState('');
  const [lastTranscript, setLastTranscript] = useState('');
  const [assistantReply, setAssistantReply] = useState('');

  const activeLang =
    LANGUAGES.find((lang) => lang.code === selectedLanguage) || LANGUAGES[0];

  const handleToggleMic = () => {
    setIsListening((prev) => {
      const next = !prev;
      if (next) {
        setLastTranscript('Listening for your voice command...');
        setAssistantReply('');
      } else {
        setLastTranscript('');
      }
      return next;
    });
  };

  const handleRunPrompt = (item) => {
    setIsListening(false);
    setLastTranscript(item.prompt);
    setAssistantReply(item.reply);
    if (item.action && onVoiceAction) {
      onVoiceAction(item.action);
    }
  };

  const handleCustomSubmit = (e) => {
    e.preventDefault();
    const text = customInput.trim();
    if (!text) return;

    setIsListening(false);
    setLastTranscript(text);

    // Simple client-side simulation for demo responsiveness (no backend)
    const amountMatch = text.match(/(\d+)/);
    const amount = amountMatch ? Number(amountMatch[1]) : 250;
    const isUdhar = /udhar|pending|credit/i.test(text);
    const isUpi = /upi|gpay|phonepe|paytm/i.test(text);

    if (/add|sale|bill|log|record/i.test(text)) {
      const method = isUdhar ? 'Udhar' : isUpi ? 'UPI' : 'Cash';
      const status = isUdhar ? 'Pending' : 'Paid';
      setAssistantReply(
        `Got it! Logged ₹${amount.toLocaleString('en-IN')} (${method}) in your register.`
      );
      if (onVoiceAction) {
        onVoiceAction({
          type: 'ADD_SALE',
          customer: 'Walk-in Customer',
          items: 'Voice Quick Entry',
          amount,
          method,
          status,
        });
      }
    } else {
      setAssistantReply(
        `VoiceSakhi understood: "${text}". Try saying "Add ₹300 UPI sale" to log a live entry.`
      );
    }

    setCustomInput('');
  };

  return (
    <section className={`voice-card ${compact ? 'voice-card--compact' : ''}`}>
      <div className="voice-card-header">
        <div className="voice-badge">
          <Sparkles size={14} />
          <span>VoiceSakhi AI</span>
        </div>
        <span className="voice-lang-pill">
          <Volume2 size={14} />
          {activeLang.native}
        </span>
      </div>

      <div className="voice-card-body">
        <h2 className="voice-card-title">Speak to Manage Your Shop</h2>
        <p className="voice-card-greeting">{activeLang.greeting}</p>

        <div className="mic-stage">
          <button
            type="button"
            className={`mic-trigger ${isListening ? 'is-listening' : ''}`}
            onClick={handleToggleMic}
            aria-pressed={isListening}
            aria-label={isListening ? 'Stop listening' : 'Start voice assistant'}
          >
            <span className="mic-ring mic-ring-outer" aria-hidden="true" />
            <span className="mic-ring mic-ring-inner" aria-hidden="true" />
            <span className="mic-core">
              {isListening ? <MicOff size={30} /> : <Mic size={30} />}
            </span>
          </button>

          <div className="mic-status">
            <span className={`status-indicator ${isListening ? 'live' : ''}`} />
            <span>
              {isListening
                ? 'Listening... Tap mic to stop'
                : 'Tap the microphone to speak'}
            </span>
          </div>

          {isListening && (
            <div className="waveform" aria-hidden="true">
              <span />
              <span />
              <span />
              <span />
              <span />
              <span />
              <span />
            </div>
          )}
        </div>

        {(lastTranscript || assistantReply) && (
          <div className="voice-response-box">
            {lastTranscript && (
              <p className="voice-transcript">
                <strong>You:</strong> “{lastTranscript}”
              </p>
            )}
            {assistantReply && (
              <p className="voice-reply">
                <CheckCircle2 size={16} />
                <span>{assistantReply}</span>
              </p>
            )}
          </div>
        )}

        <form className="voice-input-form" onSubmit={handleCustomSubmit}>
          <input
            type="text"
            className="voice-text-input"
            placeholder='Try: "Add ₹450 UPI sale"'
            value={customInput}
            onChange={(e) => setCustomInput(e.target.value)}
            aria-label="Simulate a voice command"
          />
          <button type="submit" className="voice-send-btn" aria-label="Send command">
            <Send size={16} />
          </button>
        </form>

        <div className="voice-prompts">
          <p className="voice-prompts-label">Quick voice commands:</p>
          <div className="voice-prompts-list">
            {SAMPLE_VOICE_PROMPTS.map((item) => (
              <button
                key={item.prompt}
                type="button"
                className="voice-prompt-chip"
                onClick={() => handleRunPrompt(item)}
              >
                “{item.prompt}”
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
