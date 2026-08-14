const sourceLang = document.querySelector('#sourceLang');
const targetLang = document.querySelector('#targetLang');
const textInput = document.querySelector('#textInput');
const translationOutput = document.querySelector('#translationOutput');
const statusBox = document.querySelector('#status');
const imageInput = document.querySelector('#imageInput');
const previewImage = document.querySelector('#previewImage');
const installBtn = document.querySelector('#installBtn');

const languageOptions = [
  { value: 'es', label: 'Español' },
  { value: 'en', label: 'English' },
  { value: 'fr', label: 'Français' },
  { value: 'de', label: 'Deutsch' },
  { value: 'it', label: 'Italiano' },
  { value: 'pt', label: 'Português' },
  { value: 'ja', label: '日本語' },
  { value: 'ko', label: '한국어' },
  { value: 'ar', label: 'العربية' },
  { value: 'zh', label: '中文' }
];

const localeMap = {
  es: 'es-ES',
  en: 'en-US',
  fr: 'fr-FR',
  de: 'de-DE',
  it: 'it-IT',
  pt: 'pt-BR',
  ja: 'ja-JP',
  ko: 'ko-KR',
  ar: 'ar-SA',
  zh: 'zh-CN'
};

let extractedText = '';
let deferredPrompt = null;
let recognitionInstance = null;
let isListening = false;
let userStoppedVoice = false;
let transcriptCaptured = false;
let voiceStartTimestamp = 0;

function setStatus(message, isError = false) {
  statusBox.textContent = message;
  statusBox.style.color = isError ? '#ef4444' : '#475569';
}

function swapLanguages() {
  const sourceValue = sourceLang.value;
  sourceLang.value = targetLang.value;
  targetLang.value = sourceValue;
  setStatus('Idiomas intercambiados.');
}

function populateLanguageSelects() {
  const optionsHtml = languageOptions
    .map(({ value, label }) => `<option value="${value}">${label}</option>`)
    .join('');

  sourceLang.innerHTML = optionsHtml;
  targetLang.innerHTML = optionsHtml;
  sourceLang.value = 'es';
  targetLang.value = 'en';
  textInput.value = 'Hola, ¿cómo estás?';
}

async function translateText() {
  const sourceValue = sourceLang.value;
  const targetValue = targetLang.value;
  const text = textInput.value.trim();

  if (!text) {
    setStatus('Escribe algo antes de traducir.', true);
    return;
  }

  if (sourceValue === targetValue) {
    translationOutput.textContent = text;
    setStatus('El idioma de entrada y salida es el mismo.');
    return;
  }

  const url = new URL('https://api.mymemory.translated.net/get');
  url.searchParams.set('q', text);
  url.searchParams.set('langpair', `${sourceValue}|${targetValue}`);

  try {
    setStatus('Traduciendo...');
    const response = await fetch(url);
    const data = await response.json();

    if (!data.responseData || !data.responseData.translatedText) {
      throw new Error('No se recibió una traducción válida.');
    }

    translationOutput.textContent = data.responseData.translatedText;
    setStatus('Traducción lista.');
  } catch (error) {
    console.error(error);
    translationOutput.textContent = 'No se pudo traducir en este momento. Inténtalo de nuevo.';
    setStatus('No se pudo realizar la traducción.', true);
  }
}

function speakText(text, languageCode) {
  if (!('speechSynthesis' in window)) {
    setStatus('La síntesis de voz no está disponible en este navegador.', true);
    return;
  }

  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = localeMap[languageCode] || languageCode;
  utterance.rate = 1;
  utterance.pitch = 1;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(utterance);
  setStatus(`Reproduciendo audio en ${languageOptions.find((option) => option.value === languageCode)?.label || languageCode}.`);
}

async function startVoiceRecognition() {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

  if (!SpeechRecognition) {
    setStatus('El reconocimiento de voz no es compatible con este navegador.', true);
    return;
  }

  const voiceBtn = document.querySelector('#voiceBtn');

  if (isListening && recognitionInstance) {
    userStoppedVoice = true;
    recognitionInstance.stop();
    isListening = false;
    voiceBtn.textContent = 'Hablar';
    setStatus('Grabación detenida.');
    return;
  }

  try {
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      await navigator.mediaDevices.getUserMedia({ audio: true });
    }
  } catch (error) {
    setStatus('Debes permitir el acceso al micrófono para poder hablar.', true);
    return;
  }

  const recognition = new SpeechRecognition();
  recognition.lang = localeMap[sourceLang.value] || sourceLang.value;
  recognition.continuous = false;
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;

  recognitionInstance = recognition;
  isListening = true;
  userStoppedVoice = false;
  transcriptCaptured = false;
  voiceStartTimestamp = Date.now();
  voiceBtn.textContent = 'Detener';

  recognition.onstart = () => setStatus('Escuchando... habla ahora.');

  recognition.onresult = (event) => {
    const transcript = event.results[0][0].transcript.trim();
    if (!transcript) {
      return;
    }

    transcriptCaptured = true;
    textInput.value = transcript;
    setStatus('Texto capturado por voz.');
    translateText();
  };

  recognition.onerror = (event) => {
    isListening = false;
    voiceBtn.textContent = 'Hablar';

    if (event.error === 'no-speech') {
      setStatus('No se escuchó nada. Habla más cerca del micrófono y vuelve a intentarlo.', true);
      return;
    }

    if (event.error === 'audio-capture') {
      setStatus('No se pudo acceder al micrófono. Revisa los permisos del navegador.', true);
      return;
    }

    if (event.error === 'not-allowed') {
      setStatus('El navegador bloqueó el micrófono. Permítelo y vuelve a intentarlo.', true);
      return;
    }

    if (event.error === 'aborted') {
      setStatus('La grabación se interrumpió. Haz clic otra vez para hablar.', true);
      return;
    }

    setStatus(`No se pudo reconocer la voz: ${event.error}`, true);
  };

  recognition.onend = () => {
    isListening = false;
    voiceBtn.textContent = 'Hablar';

    if (userStoppedVoice) {
      setStatus('Grabación detenida.');
      return;
    }

    if (!transcriptCaptured && Date.now() - voiceStartTimestamp < 2000) {
      setStatus('Escuchando... sigue hablando si quieres.', false);
      return;
    }

    if (!transcriptCaptured) {
      setStatus('No se escuchó nada. Intenta hablar más cerca del micrófono.', true);
      return;
    }

    setStatus('La grabación terminó.');
  };

  try {
    recognition.start();
  } catch (error) {
    isListening = false;
    voiceBtn.textContent = 'Hablar';
    setStatus('La grabación ya está activa. Inténtalo de nuevo en unos segundos.', true);
  }
}

function handleImagePreview() {
  const file = imageInput.files[0];

  if (!file) {
    previewImage.classList.add('hidden');
    return;
  }

  const url = URL.createObjectURL(file);
  previewImage.src = url;
  previewImage.classList.remove('hidden');
}

async function readTextFromImage() {
  const file = imageInput.files[0];

  if (!file) {
    setStatus('Selecciona primero una imagen.', true);
    return;
  }

  if (!window.Tesseract) {
    setStatus('La lectura de texto por imagen no está disponible ahora.', true);
    return;
  }

  try {
    setStatus('Leyendo texto de la imagen...');
    const result = await Tesseract.recognize(file, 'eng+spa+fra+deu+por+ita+ara+jpn+kor+chi_sim+chi_tra');
    extractedText = result.data.text.trim();

    if (!extractedText) {
      throw new Error('No se encontró texto en la imagen.');
    }

    textInput.value = extractedText;
    translationOutput.textContent = 'Texto extraído de la imagen listo para traducir.';
    setStatus('Se leyó texto de la imagen correctamente.');
  } catch (error) {
    console.error(error);
    setStatus('No se pudo extraer texto de la imagen.', true);
  }
}

function useExtractedText() {
  if (!extractedText) {
    setStatus('Todavía no hay texto extraído.', true);
    return;
  }

  textInput.value = extractedText;
  setStatus('Se usó el texto extraído en el campo principal.');
}

function translateImageText() {
  if (!extractedText) {
    setStatus('Primero debe leerse una imagen.', true);
    return;
  }

  textInput.value = extractedText;
  translateText();
}

function registerInstallPrompt() {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredPrompt = event;
    installBtn.classList.remove('hidden');
  });

  installBtn.addEventListener('click', async () => {
    if (!deferredPrompt) {
      setStatus('La instalación aún no está disponible en este navegador.', true);
      return;
    }

    deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    deferredPrompt = null;
    installBtn.classList.add('hidden');
  });
}

function registerServiceWorker() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./service-worker.js').catch((error) => {
      console.error('Service worker error:', error);
    });
  }
}

document.querySelector('#translateBtn').addEventListener('click', translateText);
document.querySelector('#voiceBtn').addEventListener('click', startVoiceRecognition);
document.querySelector('#swapLangBtn').addEventListener('click', swapLanguages);
document.querySelector('#listenInputBtn').addEventListener('click', () => {
  const text = textInput.value.trim();
  if (!text) {
    setStatus('Escribe o habla algo antes de escuchar.', true);
    return;
  }

  speakText(text, sourceLang.value);
});
document.querySelector('#speakOutputBtn').addEventListener('click', () => {
  const text = translationOutput.textContent.trim();
  if (!text || text.includes('Aquí aparecerá') || text.includes('No se pudo')) {
    setStatus('Todavía no hay una traducción para reproducir.', true);
    return;
  }

  speakText(text, targetLang.value);
});
document.querySelector('#ocrBtn').addEventListener('click', readTextFromImage);
document.querySelector('#useExtractedBtn').addEventListener('click', useExtractedText);
document.querySelector('#translateImageBtn').addEventListener('click', translateImageText);
imageInput.addEventListener('change', handleImagePreview);
sourceLang.addEventListener('change', () => setStatus(`Idioma de entrada: ${sourceLang.options[sourceLang.selectedIndex].text}.`));
targetLang.addEventListener('change', () => setStatus(`Idioma de salida: ${targetLang.options[targetLang.selectedIndex].text}.`));

populateLanguageSelects();
registerInstallPrompt();
registerServiceWorker();
