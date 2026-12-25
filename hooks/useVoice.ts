import { useEffect, useRef, useState } from "react";
export function useVoice(
  setThoughtText: React.Dispatch<React.SetStateAction<string>>,
) {
  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef<{ stop(): void } | null>(null);
  useEffect(() => () => recognitionRef.current?.stop(), []);
  const handleVoiceInput = () => {
    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }
    type Voice = {
      stop(): void;
      start(): void;
      lang: string;
      continuous: boolean;
      interimResults: boolean;
      maxAlternatives: number;
      onstart(): void;
      onend(): void;
      onerror(): void;
      onresult(event: {
        resultIndex: number;
        results: SpeechRecognitionResultList;
      }): void;
    };
    const browser = window as Window & {
      SpeechRecognition?: new () => Voice;
      webkitSpeechRecognition?: new () => Voice;
    };
    const SpeechRecognition =
      browser.SpeechRecognition || browser.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert("Voice typing works best in Chrome or Edge!");
      return;
    }
    const recognition = new SpeechRecognition();
    recognitionRef.current = recognition;
    recognition.lang = "en-US";
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.onstart = () => setIsListening(true);
    recognition.onend = () => {
      setIsListening(false);
      recognitionRef.current = null;
    };
    recognition.onerror = () => {
      setIsListening(false);
      recognitionRef.current = null;
    };
    recognition.onresult = (event) => {
      let finalTranscript = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        if (event.results[i].isFinal)
          finalTranscript += event.results[i][0].transcript;
      }
      let cleaned = finalTranscript.trim();
      if (cleaned) {
        cleaned = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
        if (!/[.!?]$/.test(cleaned)) {
          const questionPattern =
            /^(what|why|how|when|where|who|whom|whose|which|is|are|am|was|were|can|could|do|does|did|will|would|shall|should|have|has|had)\b/i;
          cleaned += questionPattern.test(cleaned) ? "?" : ".";
        }
        setThoughtText((prev) => (prev ? `${prev} ${cleaned}` : cleaned));
      }
    };
    recognition.start();
  };

  return { isListening, handleVoiceInput };
}
