import { useCallback, useEffect, useRef, useState } from 'react';
import { Activity, Mic, MicOff, RefreshCw, Wifi, WifiOff } from 'lucide-react';
import api from '../services/api.js';
import './LiveVoiceAssistant.css';

const apiBase = import.meta.env.VITE_API_URL?.trim() || 'http://localhost:5001/api';
const liveUrl = (() => { const url = new URL(apiBase); url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'; url.pathname = `${url.pathname.replace(/\/$/, '')}/agent/live`; return url.href; })();

function encodeBase64(bytes) { let binary = ''; const step = 0x8000; for (let i = 0; i < bytes.length; i += step) binary += String.fromCharCode(...bytes.subarray(i, i + step)); return btoa(binary); }
function decodePcm(value) { const raw = atob(value); if (raw.length % 2) throw new Error('Invalid audio response from voice service.'); const bytes = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i); const pcm = new Int16Array(bytes.buffer); const floats = new Float32Array(pcm.length); for (let i = 0; i < pcm.length; i += 1) floats[i] = pcm[i] / 32768; return floats; }
const eventLabel = (event) => event.message || (event.tool ? `${event.tool}${event.result?.error ? `: ${event.result.error}` : ''}` : event.type.replaceAll('_', ' '));

export default function LiveVoiceAssistant() {
  const [status, setStatus] = useState('disconnected');
  const [error, setError] = useState('');
  const [transcript, setTranscript] = useState([]);
  const [latency, setLatency] = useState(null);
  const [workflows, setWorkflows] = useState([]);
  const [busy, setBusy] = useState(false);
  const socketRef = useRef(null); const streamRef = useRef(null); const contextRef = useRef(null); const processorRef = useRef(null); const sourceRef = useRef(null); const muteNodeRef = useRef(null); const playAtRef = useRef(0); const sourcesRef = useRef(new Set()); const busyRef = useRef(false); const userStoppingRef = useRef(false);

  const stopAudio = useCallback(() => { for (const source of sourcesRef.current) { try { source.stop(); } catch { /* already stopped */ } } sourcesRef.current.clear(); if (contextRef.current) playAtRef.current = contextRef.current.currentTime; }, []);
  const refreshWorkflows = useCallback(async () => { try { const response = await api.get('/agent/workflows'); setWorkflows(response.data.data || []); } catch { setWorkflows([]); } }, []);
  useEffect(() => { refreshWorkflows(); }, [refreshWorkflows]);

  const cleanup = useCallback((sendStop = false) => {
    if (processorRef.current) { processorRef.current.disconnect(); processorRef.current.onaudioprocess = null; processorRef.current = null; }
    sourceRef.current?.disconnect(); sourceRef.current = null; muteNodeRef.current?.disconnect(); muteNodeRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop()); streamRef.current = null;
    const socket = socketRef.current; socketRef.current = null;
    if (sendStop && socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: 'stop' }));
    if (socket && socket.readyState < WebSocket.CLOSING) socket.close(1000, 'Conversation ended by user');
    stopAudio(); contextRef.current?.close().catch(() => {}); contextRef.current = null; busyRef.current = false; setBusy(false);
  }, [stopAudio]);
  const stop = useCallback(() => { userStoppingRef.current = true; cleanup(true); setStatus('disconnected'); refreshWorkflows(); }, [cleanup, refreshWorkflows]);

  const start = async () => {
    if (['connecting', 'connected', 'reconnecting'].includes(status)) return;
    userStoppingRef.current = false; setError(''); setTranscript([]); setLatency(null); setStatus('connecting');
    let socket;
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('Microphone capture is unavailable. Open VoiceSakhi in a secure browser context (HTTPS or localhost).');
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      if (userStoppingRef.current) { stream.getTracks().forEach((track) => track.stop()); return; }
      streamRef.current = stream;
      socket = new WebSocket(liveUrl); socketRef.current = socket;
      let resolveReady; let rejectReady; let ready = false;
      const connected = new Promise((resolve, reject) => { resolveReady = resolve; rejectReady = reject; });
      const setupTimeout = window.setTimeout(() => rejectReady(new Error('Gemini Live setup timed out. Check backend availability and workflow activity.')), 30000);
      socket.onmessage = async (event) => {
        let message; try { message = JSON.parse(event.data); } catch { return; }
        if (message.type === 'status') {
          setStatus(message.status);
          if (message.status === 'connected' && !ready) { ready = true; window.clearTimeout(setupTimeout); resolveReady(); }
          if (message.status === 'reconnecting') setError('Gemini Live connection interrupted. Trying to resume the session…');
          if (message.status === 'connected') setError('');
        }
        if (message.type === 'error') { setError(message.message || 'Voice session failed.'); if (!ready) { window.clearTimeout(setupTimeout); rejectReady(new Error(message.message || 'Voice session failed.')); } }
        if (message.type === 'transcript') setTranscript((items) => [...items, { role: message.role, text: message.text }].slice(-30));
        if (message.type === 'tool') {
          const running = message.status === 'running'; busyRef.current = running; setBusy(running);
          if (running) stopAudio();
          refreshWorkflows();
        }
        if (message.type === 'interrupted') stopAudio();
        if (message.type === 'turnComplete') { setLatency(message.latencyMs); refreshWorkflows(); }
        if (message.type === 'audio' && contextRef.current && !busyRef.current) {
          try { const pcm = decodePcm(message.data); const buffer = contextRef.current.createBuffer(1, pcm.length, 24000); buffer.copyToChannel(pcm, 0); const source = contextRef.current.createBufferSource(); source.buffer = buffer; source.connect(contextRef.current.destination); const when = Math.max(contextRef.current.currentTime, playAtRef.current); source.start(when); playAtRef.current = when + buffer.duration; sourcesRef.current.add(source); source.onended = () => sourcesRef.current.delete(source); }
          catch (audioError) { setError(audioError.message || 'Could not play the voice response.'); }
        }
      };
      socket.onclose = (event) => {
        window.clearTimeout(setupTimeout);
        if (!ready) rejectReady(new Error(event.code === 1006 ? 'Voice service handshake failed. Confirm that the backend is running at the configured API address and that you are signed in.' : 'Voice session closed before Gemini Live connected.'));
        if (!userStoppingRef.current) { setStatus('error'); if (ready && !event.wasClean) setError('The live voice connection closed unexpectedly. Start a new conversation.'); refreshWorkflows(); }
      };
      socket.onerror = () => { if (!ready) rejectReady(new Error('Could not reach the voice service. Check backend availability and sign-in.')); };
      await connected;
      const context = new AudioContext(); contextRef.current = context; await context.resume();
      if (userStoppingRef.current || socket.readyState !== WebSocket.OPEN) throw new Error('Voice session ended during microphone setup.');
      const source = context.createMediaStreamSource(stream); sourceRef.current = source;
      const processor = context.createScriptProcessor(4096, 1, 1); processorRef.current = processor;
      const mute = context.createGain(); mute.gain.value = 0; muteNodeRef.current = mute;
      processor.onaudioprocess = (audioEvent) => {
        if (socket.readyState !== WebSocket.OPEN || busyRef.current) return;
        const data = audioEvent.inputBuffer.getChannelData(0); const ratio = context.sampleRate / 16000; const length = Math.floor(data.length / ratio); const pcm = new Int16Array(length);
        for (let i = 0; i < length; i += 1) { const sample = Math.max(-1, Math.min(1, data[Math.floor(i * ratio)])); pcm[i] = sample < 0 ? sample * 32768 : sample * 32767; }
        socket.send(JSON.stringify({ type: 'audio', data: encodeBase64(new Uint8Array(pcm.buffer)), mimeType: 'audio/pcm;rate=16000' }));
      };
      source.connect(processor); processor.connect(mute); mute.connect(context.destination); setStatus('connected'); refreshWorkflows();
    } catch (failure) {
      if (!userStoppingRef.current) { setError(failure.message || 'Could not start microphone.'); cleanup(false); setStatus('error'); refreshWorkflows(); }
    }
  };

  return <section className="live-agent-card" aria-label="Gemini Live voice assistant">
    <div className="live-agent-header"><div><span className="live-agent-kicker"><Activity size={14} /> VoiceSakhi Live Agent</span><h2>Talk through a shop task</h2><p>Live Telugu, Hindi, English and mixed-language conversation</p></div><span className={`live-agent-state live-agent-state--${status}`}><i />{status === 'connected' ? <><Wifi size={14} /> Live</> : <><WifiOff size={14} /> {status}</>}</span></div>
    <div className="live-agent-controls"><button type="button" className="live-agent-button" onClick={status === 'connected' ? stop : start} disabled={['connecting', 'reconnecting'].includes(status)}>{status === 'connected' ? <><MicOff size={17} /> End conversation</> : <><Mic size={17} /> {status === 'connecting' ? 'Connecting…' : busy ? 'Processing shop task…' : 'Start conversation'}</>}</button>{latency !== null && <span>Response latency: {latency} ms</span>}</div>
    {error && <p className="live-agent-error" role="alert">{error}</p>}
    {transcript.length > 0 && <div className="live-agent-transcript" aria-live="polite">{transcript.map((line, index) => <p key={`${index}-${line.role}`}><b>{line.role === 'user' ? 'You' : 'VoiceSakhi'}:</b> {line.text}</p>)}</div>}
    <details className="live-agent-activity" open><summary>Recent workflow activity <button type="button" onClick={(event) => { event.preventDefault(); refreshWorkflows(); }} aria-label="Refresh activity"><RefreshCw size={14} /></button></summary>
      {workflows.length ? workflows.slice(0, 5).map((item) => <article key={item._id}><div><b>{item.instruction || 'Voice session'}</b><small>{new Date(item.startedAt).toLocaleString()}</small></div><span>{item.status}</span><small className="live-agent-events">{item.events?.slice(-5).map((event, index) => <span key={`${event.at}-${index}`} data-event-type={event.type}>{eventLabel(event)}</span>) || 'No activity recorded yet'}</small></article>) : <p>No workflow sessions recorded yet.</p>}
    </details>
  </section>;
}
