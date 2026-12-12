export function speakKioskText(text: string, language: string) {
  if (typeof window === "undefined" || !window.speechSynthesis || !text.trim()) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text.slice(0, 600));
  utterance.lang = language === "en" ? "en-GB" : "nb-NO";
  utterance.rate = 0.95;
  window.speechSynthesis.speak(utterance);
}

export function stopKioskSpeech() {
  if (typeof window === "undefined" || !window.speechSynthesis) return;
  window.speechSynthesis.cancel();
}
