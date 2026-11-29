export function detectTranscriptLanguage(transcript, fallback = 'en') {
  let hindi = 0;
  let telugu = 0;
  for (const character of String(transcript || '')) {
    const point = character.codePointAt(0);
    if (point >= 0x0900 && point <= 0x097f) hindi += 1;
    if (point >= 0x0c00 && point <= 0x0c7f) telugu += 1;
  }
  if (hindi || telugu) return telugu > hindi ? 'te' : 'hi';
  return ['en', 'hi', 'te'].includes(fallback) ? fallback : null;
}

export function selectSpeechVoice(voices, language) {
  if (!['en', 'hi', 'te'].includes(language)) return null;
  const code = language;
  const locale = { en: 'en-IN', hi: 'hi-IN', te: 'te-IN' }[code];
  const matching = (voices || []).filter((voice) => voice?.lang);
  return matching.find((voice) => voice.lang.toLowerCase() === locale.toLowerCase())
    || matching.find((voice) => voice.lang.toLowerCase().startsWith(`${code}-`))
    || null;
}
