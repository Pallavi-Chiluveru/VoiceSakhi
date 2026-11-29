const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const AgentWorkflow = require('../models/AgentWorkflow');
const User = require('../models/User');
const { executeAgentTool, affirmative } = require('./agentTools');

const MODEL = process.env.GEMINI_LIVE_MODEL || 'gemini-3.8-live';
const declarations = [
  { name: 'search_customer', description: 'Search existing customers for the signed-in shop. Read-only.', parameters: { type: 'OBJECT', properties: { name: { type: 'STRING' } }, required: ['name'] } },
  { name: 'get_customer_balance', description: 'Retrieve one existing customer’s credit and outstanding balance.', parameters: { type: 'OBJECT', properties: { customerName: { type: 'STRING' } }, required: ['customerName'] } },
  { name: 'get_inventory', description: 'Read products, prices and stock for the signed-in shop. Read-only.', parameters: { type: 'OBJECT', properties: { name: { type: 'STRING', description: 'Optional product name or fragment' } } } },
  { name: 'get_today_sales', description: 'Get real today sales, credit total and sale count from the signed-in shop database.', parameters: { type: 'OBJECT', properties: {} } },
  { name: 'prepare_transaction', description: 'Prepare a SALE, CREDIT, or PAYMENT, validate an existing customer and amount, then read back all details and ask the shopkeeper to confirm. This does not write anything.', parameters: { type: 'OBJECT', properties: { type: { type: 'STRING', enum: ['SALE', 'CREDIT', 'PAYMENT'] }, customerName: { type: 'STRING', description: 'Existing customer; required for CREDIT and PAYMENT' }, amount: { type: 'NUMBER' }, description: { type: 'STRING', description: 'Items or transaction description' } }, required: ['type', 'amount', 'description'] } },
  { name: 'commit_transaction', description: 'Commit the currently prepared draft only after the shopkeeper’s latest spoken message is an explicit confirmation. Call after the user says a clear yes/proceed.', parameters: { type: 'OBJECT', properties: {} } },
];
const tools = [{ functionDeclarations: declarations }];

function cookieToken(header = '') {
  const entry = header.split(';').map((part) => part.trim()).find((part) => part.startsWith('voicesakhi_token='));
  return entry ? decodeURIComponent(entry.slice('voicesakhi_token='.length)) : '';
}

function inferLanguage(text) {
  const te = /[\u0C00-\u0C7F]/u.test(text);
  const hi = /[\u0900-\u097F]/u.test(text);
  const latin = /[A-Za-z]/u.test(text);
  if ((te && hi) || ((te || hi) && latin)) return 'mixed';
  if (te) return 'te';
  if (hi) return 'hi';
  return latin ? 'en' : 'unknown';
}

function cleanError(error) {
  const message = String(error?.message || error || 'Unknown service error.').replace(/(AIza[\w-]{20,})/g, '[redacted]').slice(0, 300);
  return { name: String(error?.name || 'Error').slice(0, 60), message };
}

function attachLiveAgent(server, WebSocketServer, WebSocket) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 256 * 1024 });
  const perUser = new Map();
  server.on('upgrade', (request, socket, head) => {
    let pathname;
    try { pathname = new URL(request.url, 'http://localhost').pathname; } catch { return socket.destroy(); }
    if (pathname !== '/api/agent/live') return;
    const origin = request.headers.origin;
    const allow = [...(process.env.CORS_ORIGINS || '').split(','), process.env.FRONTEND_URL || ''].map((value) => value.trim().replace(/\/$/, '')).filter(Boolean);
    if (origin && !allow.includes(origin.replace(/\/$/, '')) && !(process.env.NODE_ENV !== 'production' && /https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin))) { socket.write('HTTP/1.1 403 Forbidden\r\n\r\n'); return socket.destroy(); }
    let payload;
    try { payload = jwt.verify(cookieToken(request.headers.cookie), process.env.JWT_SECRET); } catch { socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n'); return socket.destroy(); }
    wss.handleUpgrade(request, socket, head, (ws) => { ws.userId = payload.sub; wss.emit('connection', ws, request); });
  });

  wss.on('connection', (ws) => {
    void (async () => {
      const ownerId = ws.userId;
      const active = perUser.get(ownerId) || 0;
      if (active >= 1) { ws.close(1013, 'A voice session is already active.'); return; }
      perUser.set(ownerId, active + 1);
      const startedAt = Date.now();
      const conversationId = crypto.randomUUID();
      let workflow;
      let liveSession;
      let providerReady = false;
      let intentionalClose = false;
      let browserClosed = false;
      let retries = 0;
      let reconnectInFlight = false;
      let providerGeneration = 0;
      let processing = Promise.resolve();
      let responseTimer;
      let assistantResponseStarted = false;
      const state = { pendingDraft: null, latestUserText: '', latestUserTextAt: 0, language: undefined, busy: false, resumeHandle: undefined, awaitingToolReply: false };
      const emit = (payload) => { if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(payload)); };
      const record = async (event) => {
        if (!workflow) return;
        try { await AgentWorkflow.updateOne({ _id: workflow._id, owner: ownerId }, { $push: { events: { ...event, at: new Date() } } }); }
        catch (error) { console.error(`Voice workflow event could not be recorded: ${cleanError(error).message}`); }
      };
      const setWorkflow = async (update) => {
        if (!workflow) return;
        try { await AgentWorkflow.updateOne({ _id: workflow._id, owner: ownerId }, { $set: update }); }
        catch (error) { console.error(`Voice workflow status could not be updated: ${cleanError(error).message}`); }
      };
      const endWorkflow = async (status, message) => {
        if (!workflow) return;
        await record({ type: status === 'Failed' ? 'error' : 'session', message });
        await AgentWorkflow.updateOne({ _id: workflow._id, owner: ownerId, status: { $nin: ['Completed', 'Failed', 'Cancelled'] } }, { $set: { status, finishedAt: new Date(), latencyMs: Date.now() - startedAt } });
      };
      const finishAssistantTurn = async (source) => {
        if (!assistantResponseStarted) return;
        assistantResponseStarted = false;
        clearTimeout(responseTimer);
        if (!state.pendingDraft) await setWorkflow({ status: 'Completed', finishedAt: new Date(), latencyMs: Date.now() - startedAt });
        else await setWorkflow({ status: 'Waiting for confirmation', latencyMs: Date.now() - startedAt });
        await record({ type: 'turn_complete', message: `Gemini completed a spoken response (${source}).` });
        emit({ type: 'turnComplete', latencyMs: Date.now() - startedAt });
      };
      const scheduleResponseFinish = () => {
        assistantResponseStarted = true;
        clearTimeout(responseTimer);
        responseTimer = setTimeout(() => { void finishAssistantTurn('audio stream ended').catch(() => {}); }, 1200);
      };
      const geminiError = (error) => {
        const detail = cleanError(error);
        record({ type: 'error', message: `${detail.name}: ${detail.message}` }).catch(() => {});
        emit({ type: 'error', message: 'Gemini Live could not complete the connection. Check backend workflow activity for the recorded error.' });
      };

      emit({ type: 'status', status: 'connecting', conversationId });

      ws.on('message', async (raw) => {
        try {
          const input = JSON.parse(raw.toString());
          if (input.type === 'stop') {
            intentionalClose = true;
            if (liveSession && providerReady) {
              try { liveSession.sendRealtimeInput({ audioStreamEnd: true }); } catch { /* provider may already be closing */ }
              liveSession.close();
            }
            if (state.pendingDraft) { state.pendingDraft = null; record({ type: 'draft_cancelled', message: 'Unconfirmed transaction draft discarded when the conversation ended.' }).catch(() => {}); }
            ws.close(1000, 'Conversation ended by user');
            return;
          }
          if (input.type === 'audio_end') {
            if (liveSession && providerReady) liveSession.sendRealtimeInput({ audioStreamEnd: true });
            return;
          }
          if (!providerReady || !liveSession) { emit({ type: 'error', message: 'The voice service is still connecting. Please wait for Live status.' }); return; }
          if (input.type === 'audio' && typeof input.data === 'string' && input.data.length <= 24000 && /^audio\/pcm;rate=\d+$/.test(input.mimeType || '')) {
            if (!state.busy) liveSession.sendRealtimeInput({ audio: { data: input.data, mimeType: input.mimeType } });
          } else if (input.type === 'text' && typeof input.text === 'string' && input.text.trim().length <= 1000) {
            const utterance = input.text.trim();
            clearTimeout(responseTimer);
            assistantResponseStarted = false;
            state.latestUserText = utterance;
            state.latestUserTextAt = Date.now();
            state.language = inferLanguage(utterance);
            if (state.pendingDraft && !affirmative(utterance)) {
              state.pendingDraft = null;
              await record({ type: 'draft_cancelled', message: 'A new correction or non-confirming utterance invalidated the prior draft.' });
            }
            await record({ type: 'user_command', message: utterance });
            await setWorkflow({ instruction: utterance.slice(0, 1000), language: state.language, status: 'Understanding' });
            emit({ type: 'transcript', role: 'user', text: utterance, language: state.language });
            liveSession.sendClientContent({ turns: [{ role: 'user', parts: [{ text: utterance }] }], turnComplete: true });
          } else if (input.type !== 'audio') emit({ type: 'error', message: 'Invalid voice input frame.' });
        } catch (error) {
          const detail = cleanError(error);
          record({ type: 'error', message: `Input frame error: ${detail.message}` }).catch(() => {});
          emit({ type: 'error', message: 'The voice service rejected an input frame.' });
        }
      });

      ws.on('close', (code, reason) => {
        browserClosed = true;
        providerReady = false;
        intentionalClose ||= code === 1000;
        try { liveSession?.close(); } catch { /* already closed */ }
        const status = intentionalClose ? 'Cancelled' : 'Failed';
        endWorkflow(status, intentionalClose ? String(reason || 'Conversation ended.') : `Client connection closed unexpectedly (${code}).`).catch(() => {});
        perUser.delete(ownerId);
      });

      ws.on('error', (error) => {
        const detail = cleanError(error);
        record({ type: 'error', message: `Application WebSocket error: ${detail.message}` }).catch(() => {});
      });

      const createProviderSession = async (resumeHandle) => {
        if (!process.env.GEMINI_API_KEY) throw new Error('GEMINI_API_KEY is not configured on the backend.');
        const { GoogleGenAI, Modality } = require('@google/genai');
        const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY, httpOptions: { apiVersion: 'v1beta' } });
        const generation = ++providerGeneration;
        const user = await User.findById(ownerId).select('preferredUiLanguage');
        const session = await ai.live.connect({
          model: MODEL,
          config: {
            responseModalities: [Modality.AUDIO],
            inputAudioTranscription: {}, outputAudioTranscription: {},
            speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Aoede' } } },
            sessionResumption: { handle: resumeHandle },
            contextWindowCompression: { slidingWindow: {} },
            systemInstruction: { parts: [{ text: `You are VoiceSakhi, a concise multilingual voice assistant for an Indian small shop. Speak naturally in the same language or code-switching style the shopkeeper uses (English, Hindi, Telugu, or mixed); do not require manual language selection. The written interface language is independent of spoken language. Tools only access the signed-in shop’s records. For today’s sales, call get_today_sales and report its real result. For customer credit, a sale, or payment, call prepare_transaction first. Read the customer, type, amount and description back in the user’s language, ask for an explicit yes, then call commit_transaction only after the shopkeeper clearly confirms. Never claim a write succeeded unless commit_transaction returns committed=true. If the user corrects or interrupts, discard the outdated draft and prepare the revised request. Clarify unknown or ambiguous customers. Never create a customer, infer an amount, or invent business results. ${user?.preferredUiLanguage ? `The shopkeeper’s interface language is ${user.preferredUiLanguage}; still follow the language spoken in this conversation.` : ''}` }] },
            tools,
          },
          callbacks: {
            onopen: () => {},
            onmessage: (message) => {
              if (generation !== providerGeneration || browserClosed) return;
              processing = processing.then(async () => {
                const content = message.serverContent;
                if (message.sessionResumptionUpdate?.resumable && message.sessionResumptionUpdate.newHandle) state.resumeHandle = message.sessionResumptionUpdate.newHandle;
                if (message.goAway) emit({ type: 'status', status: 'reconnecting', retryInMs: message.goAway.timeLeft?.toMilliseconds?.() || null });
                if (content?.inputTranscription?.text) {
                  const utterance = content.inputTranscription.text.trim();
                  if (utterance) {
                    clearTimeout(responseTimer);
                    assistantResponseStarted = false;
                    state.latestUserText = utterance;
                    state.latestUserTextAt = Date.now();
                    state.language = inferLanguage(utterance);
                    if (state.pendingDraft && state.latestUserTextAt > state.pendingDraft.createdAt && !affirmative(utterance)) {
                      state.pendingDraft = null;
                      await record({ type: 'draft_cancelled', message: 'A new correction or non-confirming utterance invalidated the prior draft.' });
                    }
                    await record({ type: 'user_command', message: utterance.slice(0, 1000) });
                    await setWorkflow({ instruction: utterance.slice(0, 1000), language: state.language, status: 'Understanding' });
                    emit({ type: 'transcript', role: 'user', text: utterance, language: state.language });
                  }
                }
                if (content?.outputTranscription?.text) {
                  state.awaitingToolReply = false;
                  scheduleResponseFinish();
                  await record({ type: 'voice_response', message: content.outputTranscription.text.slice(0, 1000) });
                  emit({ type: 'transcript', role: 'assistant', text: content.outputTranscription.text });
                }
                for (const part of content?.modelTurn?.parts || []) {
                  if (part.inlineData?.data) {
                    state.awaitingToolReply = false;
                    scheduleResponseFinish();
                    emit({ type: 'audio', data: part.inlineData.data, mimeType: part.inlineData.mimeType || 'audio/pcm;rate=24000' });
                  }
                }
                if (content?.interrupted) {
                  clearTimeout(responseTimer);
                  assistantResponseStarted = false;
                  emit({ type: 'interrupted' });
                  await record({ type: 'interrupted', message: 'Gemini interrupted its current response for new user input.' });
                }
                const calls = message.toolCall?.functionCalls || [];
                const toolCallTurn = calls.length > 0;
                if (toolCallTurn) state.awaitingToolReply = true;
                for (const call of calls) {
                  state.busy = true;
                  emit({ type: 'tool', name: call.name, status: 'running' });
                  const draftCommit = call.name === 'commit_transaction';
                  await setWorkflow({ status: draftCommit ? 'Executing' : call.name === 'prepare_transaction' ? 'Validating' : 'Understanding', intent: call.name });
                  let result;
                  try { result = await executeAgentTool({ ownerId, state }, call.name, call.args || {}); }
                  catch (error) { result = { error: String(error?.message || 'Tool execution failed.').slice(0, 300), committed: false }; }
                  await record({ type: 'tool', tool: call.name, input: call.args || {}, result });
                  const toolStatus = result.error ? 'failed' : result.committed ? 'committed' : 'completed';
                  emit({ type: 'tool', name: call.name, status: toolStatus, result });
                  if (result.committed) await setWorkflow({ status: 'Completed', finishedAt: new Date(), latencyMs: Date.now() - startedAt });
                  else if (call.name === 'prepare_transaction' && !result.error) await setWorkflow({ status: 'Waiting for confirmation' });
                  liveSession.sendToolResponse({ functionResponses: [{ id: call.id, name: call.name, response: result }] });
                  state.busy = false;
                }
                if (content?.turnComplete && !toolCallTurn && !state.awaitingToolReply) await finishAssistantTurn('provider turn complete');
              }).catch(async (error) => {
                const detail = cleanError(error);
                await record({ type: 'error', message: `Message processing error: ${detail.message}` }).catch(() => {});
                await setWorkflow({ status: 'Failed', finishedAt: new Date(), latencyMs: Date.now() - startedAt }).catch(() => {});
                emit({ type: 'error', message: 'The voice workflow failed while processing a response.' });
              });
            },
            onerror: (error) => {
              if (generation !== providerGeneration || browserClosed) return;
              geminiError(error);
              emit({ type: 'status', status: 'reconnecting' });
              void reconnectProvider({ code: 'provider-error' });
            },
            onclose: (event) => {
              if (generation !== providerGeneration || browserClosed || intentionalClose) return;
              providerReady = false;
              emit({ type: 'status', status: 'reconnecting' });
              void reconnectProvider(event);
            },
          },
        });
        if (browserClosed || intentionalClose || ws.readyState !== WebSocket.OPEN || generation !== providerGeneration) { session.close(); return; }
        liveSession = session;
        providerReady = true;
        retries = 0;
        emit({ type: 'status', status: 'connected', conversationId });
        if (state.resumeHandle) emit({ type: 'recovered' });
      };

      const reconnectProvider = async (closeEvent) => {
        if (reconnectInFlight) return;
        reconnectInFlight = true;
        try {
          try { liveSession?.close(); } catch { /* provider session is already closed */ }
          while (retries < 2 && !browserClosed && !intentionalClose) {
            retries += 1;
            const delay = retries * 500;
            emit({ type: 'status', status: 'reconnecting', attempt: retries });
            await record({ type: 'reconnect', message: `Attempt ${retries} after provider disconnect.` }).catch(() => {});
            await new Promise((resolve) => setTimeout(resolve, delay));
            if (browserClosed || intentionalClose) return;
            try {
              await createProviderSession(state.resumeHandle);
              return;
            } catch (error) {
              const detail = cleanError(error);
              await record({ type: 'reconnect_failed', message: `${detail.name}: ${detail.message}` }).catch(() => {});
              closeEvent = { code: 'reconnect-failed' };
            }
          }
          if (browserClosed || intentionalClose) return;
          await endWorkflow('Failed', `Gemini provider disconnected (${closeEvent?.code || 'unknown'}). Automatic reconnection was exhausted.`).catch(() => {});
          emit({ type: 'error', message: 'Gemini Live disconnected and could not recover. Start a new conversation.' });
          if (ws.readyState === WebSocket.OPEN) ws.close(1011, 'Gemini provider disconnected');
        } finally {
          reconnectInFlight = false;
        }
      };

      try {
        if (!process.env.GEMINI_API_KEY) throw new Error('GEMINI_API_KEY is not configured on the backend.');
        workflow = await AgentWorkflow.create({ owner: ownerId, conversationId, status: 'Listening', events: [{ type: 'session_started', message: 'Authenticated voice session accepted.', at: new Date() }] });
        await createProviderSession(undefined);
      } catch (error) {
        const detail = cleanError(error);
        if (workflow) {
          await record({ type: 'connection_failed', message: `${detail.name}: ${detail.message}` }).catch(() => {});
          await setWorkflow({ status: 'Failed', finishedAt: new Date(), latencyMs: Date.now() - startedAt }).catch(() => {});
        }
        emit({ type: 'error', message: detail.message.includes('GEMINI_API_KEY') ? detail.message : 'Gemini Live session setup failed. Check backend workflow activity for the recorded diagnostic.' });
        if (ws.readyState === WebSocket.OPEN) ws.close(1011, 'Live session setup failed');
      }
    })().catch((error) => {
      const detail = cleanError(error);
      if (ws.readyState === WebSocket.OPEN) { ws.send(JSON.stringify({ type: 'error', message: `Unable to start the voice session: ${detail.message}` })); ws.close(1011, 'Voice session startup failed'); }
      perUser.delete(ws.userId);
    });
  });
  return wss;
}

module.exports = { attachLiveAgent, inferLanguage };
