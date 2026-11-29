import test from 'node:test';
import assert from 'node:assert/strict';
import { detectTranscriptLanguage, selectSpeechVoice } from '../src/services/voiceLanguage.js';

test('each command detects Indic script independently and uses selection only for romanized speech', () => {
  assert.equal(detectTranscriptLanguage('Record a sale for 200 rupees', 'en'), 'en');
  assert.equal(detectTranscriptLanguage('\u0938\u0940\u0924\u093e \u0928\u0947 100 \u0930\u0941\u092a\u092f\u0947', 'en'), 'hi');
  assert.equal(detectTranscriptLanguage('\u0c38\u0c40\u0c24 100 \u0c30\u0942\u0c2a\u3f2f\u093e\u0c32\u0941', 'hi'), 'te');
  assert.equal(detectTranscriptLanguage('Sita ka udhaar', 'hi'), 'hi');
  assert.equal(detectTranscriptLanguage('Sita ka udhaar', 'te'), 'te');
});

test('TTS selects only a voice that supports the detected language', () => {
  const voices = [
    { name: 'English', lang: 'en-IN' },
    { name: 'Hindi', lang: 'hi-IN' },
    { name: 'Telugu', lang: 'te-IN' },
  ];
  assert.equal(selectSpeechVoice(voices, 'en').name, 'English');
  assert.equal(selectSpeechVoice(voices, 'hi').name, 'Hindi');
  assert.equal(selectSpeechVoice(voices, 'te').name, 'Telugu');
  assert.equal(selectSpeechVoice([voices[0]], 'te'), null);
  assert.equal(selectSpeechVoice([], 'hi'), null);
});
