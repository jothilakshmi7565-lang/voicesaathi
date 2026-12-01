import { useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import ReactMarkdown from "react-markdown";
import {
  Apple,
  ArrowUpRight,
  Bug,
  Carrot,
  ChevronDown,
  CloudSun,
  Droplets,
  ImagePlus,
  Landmark,
  Layers3,
  Leaf,
  LoaderCircle,
  MapPin,
  MessageSquarePlus,
  Mic,
  MicOff,
  Send,
  Sprout,
  Thermometer,
  Volume2,
  VolumeX,
  Wheat,
  Wind,
  X,
  type LucideIcon,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  assistantCopy,
  categoryOptions,
  languageOptions,
  starterQuestions,
  topicOptions,
  type LanguageCode,
} from "@/lib/assistant-config";
import { askFarmingAssistant } from "@/lib/assistant.functions";
import { getLocalWeather } from "@/lib/weather.functions";

type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  text: string;
  imageDataUrl?: string;
};

type WeatherSummary = {
  error: false;
  temperature: number;
  humidity: number;
  precipitation: number;
  weatherCode: number;
  wind: number;
  high: number | null;
  low: number | null;
  rainProbability: number | null;
};

type SpeechAlternativeLike = { transcript: string };
type SpeechResultLike = { item(index: number): SpeechAlternativeLike | undefined };
type SpeechEventLike = { results: { item(index: number): SpeechResultLike | undefined } };

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechEventLike) => void) | null;
  onerror: ((event: Event) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;
type SpeechWindow = Window & {
  SpeechRecognition?: SpeechRecognitionConstructor;
  webkitSpeechRecognition?: SpeechRecognitionConstructor;
};

const categoryIcons: Record<(typeof categoryOptions)[number]["icon"], LucideIcon> = {
  Wheat,
  Carrot,
  Apple,
  Layers3,
  Bug,
};

const topicIcons: Record<(typeof topicOptions)[number]["icon"], LucideIcon> = {
  Leaf,
  Sprout,
  Landmark,
};

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Ask Voice Saathi | Farming Help in Tamil, English & Hindi" },
      {
        name: "description",
        content:
          "Ask Voice Saathi about crops, pests, plant health, fertilizer, and local weather in Tamil, English, or Hindi.",
      },
      { property: "og:title", content: "Ask Voice Saathi | Farming Help in Tamil, English & Hindi" },
      {
        property: "og:description",
        content:
          "Practical crop and farm guidance, with voice questions and local weather, in Tamil, English, or Hindi.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: VoiceSaathi,
});

function VoiceSaathi() {
  const [language, setLanguage] = useState<LanguageCode>("ta");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [attachment, setAttachment] = useState<string | null>(null);
  const [isResponding, setIsResponding] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [weather, setWeather] = useState<WeatherSummary | null>(null);
  const [isWeatherLoading, setIsWeatherLoading] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const askAssistant = useServerFn(askFarmingAssistant);
  const getWeather = useServerFn(getLocalWeather);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const copy = assistantCopy[language];

  useEffect(() => {
    document.documentElement.lang = language;
    window.speechSynthesis?.cancel();
    setSpeakingId(null);
  }, [language]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, isResponding]);

  useEffect(
    () => () => {
      recognitionRef.current?.stop();
      window.speechSynthesis?.cancel();
    },
    [],
  );

  const addPrompt = (prompt: string, categoryId?: string) => {
    if (categoryId) setSelectedCategory(categoryId);
    setDraft(prompt);
    setNotice("");
    textareaRef.current?.focus();
  };

  const startNewConversation = () => {
    setMessages([]);
    setDraft("");
    setAttachment(null);
    setNotice("");
    setSelectedCategory(null);
    window.speechSynthesis?.cancel();
    setSpeakingId(null);
    textareaRef.current?.focus();
  };

  const handleSend = async () => {
    const text = draft.trim() || (attachment ? copy.photoPrompt : "");
    if ((!text && !attachment) || isResponding) return;

    const userMessage: ChatMessage = {
      id: createMessageId(),
      role: "user",
      text,
      ...(attachment ? { imageDataUrl: attachment } : {}),
    };
    const conversation = [...messages, userMessage];
    const requestMessages = conversation.map((message) => {
      if (message.role === "assistant") return { role: "assistant" as const, text: message.text };
      return {
        role: "user" as const,
        text: message.text,
        ...(message.imageDataUrl ? { imageDataUrl: message.imageDataUrl } : {}),
      };
    });

    setMessages(conversation);
    setDraft("");
    setAttachment(null);
    setNotice("");
    setIsResponding(true);

    try {
      const result = await askAssistant({ data: { language, messages: requestMessages } });
      if (result.error || !result.text) {
        setNotice(copy.assistantError);
        return;
      }

      setMessages((current) => [
        ...current,
        { id: createMessageId(), role: "assistant", text: result.text },
      ]);
    } catch {
      setNotice(copy.assistantError);
    } finally {
      setIsResponding(false);
    }
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void handleSend();
  };

  const handleTextareaKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void handleSend();
    }
  };

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setNotice(copy.photoError);
      return;
    }

    try {
      const imageDataUrl = await compressPhoto(file);
      if (imageDataUrl.length > 950_000) {
        setNotice(copy.photoError);
        return;
      }
      setAttachment(imageDataUrl);
      setNotice("");
    } catch {
      setNotice(copy.photoError);
    }
  };

  const toggleVoiceInput = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    const speechWindow = window as SpeechWindow;
    const Recognition = speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;
    if (!Recognition) {
      setNotice(copy.micUnsupported);
      return;
    }

    const recognition = new Recognition();
    recognition.lang = languageOptions.find((option) => option.code === language)?.speechLocale ?? "en-IN";
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.onresult = (event) => {
      const result = event.results.item(0);
      const transcript = result?.item(0)?.transcript.trim();
      if (transcript) {
        setDraft((current) => [current.trim(), transcript].filter(Boolean).join(" "));
        setNotice("");
      }
    };
    recognition.onerror = () => {
      setNotice(copy.micUnsupported);
      setIsListening(false);
    };
    recognition.onend = () => {
      setIsListening(false);
      recognitionRef.current = null;
    };
    recognitionRef.current = recognition;
    setNotice("");
    setIsListening(true);
    recognition.start();
  };

  const speakMessage = (message: ChatMessage) => {
    if (!("speechSynthesis" in window)) {
      setNotice(copy.micUnsupported);
      return;
    }

    if (speakingId === message.id) {
      window.speechSynthesis.cancel();
      setSpeakingId(null);
      return;
    }

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(message.text);
    utterance.lang = languageOptions.find((option) => option.code === language)?.speechLocale ?? "en-IN";
    utterance.onend = () => setSpeakingId(null);
    utterance.onerror = () => setSpeakingId(null);
    setSpeakingId(message.id);
    window.speechSynthesis.speak(utterance);
  };

  const updateWeather = async (latitude: number, longitude: number) => {
    try {
      const result = await getWeather({ data: { latitude, longitude } });
      if (result.error) {
        setNotice(copy.weatherServiceError);
      } else {
        setWeather(result);
        setNotice("");
      }
    } catch {
      setNotice(copy.weatherServiceError);
    } finally {
      setIsWeatherLoading(false);
    }
  };

  const checkWeather = () => {
    if (!navigator.geolocation) {
      setNotice(copy.locationUnavailable);
      return;
    }

    setNotice("");
    setIsWeatherLoading(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        void updateWeather(position.coords.latitude, position.coords.longitude);
      },
      () => {
        setNotice(copy.weatherLocationError);
        setIsWeatherLoading(false);
      },
      { enableHighAccuracy: false, maximumAge: 300_000, timeout: 10_000 },
    );
  };

  const askAboutWeather = () => {
    if (!weather) {
      checkWeather();
      return;
    }

    const rain =
      weather.rainProbability === null
        ? `${weather.precipitation.toFixed(1)} mm`
        : `${weather.rainProbability}%`;
    addPrompt(
      `${copy.weatherAsk}\n\n${copy.temperature}: ${weather.temperature.toFixed(1)}°C; ${copy.humidity}: ${weather.humidity}%; ${copy.rain}: ${rain}; ${copy.wind}: ${weather.wind} km/h.`,
    );
  };

  const selectedCategoryInfo = categoryOptions.find((category) => category.id === selectedCategory);
  const conditionLabel = weather ? getWeatherCondition(weather.weatherCode, language) : "";

  return (
    <div className="app-shell">
      <aside className="sidebar" aria-label={copy.online}>
        <div className="sidebar-brand">
          <div className="brand-mark" aria-hidden="true"><Sprout /></div>
          <div>
            <p className="brand-name">Voice Saathi</p>
            <p className="brand-tagline">{copy.tagline}</p>
          </div>
        </div>

        <Button
          type="button"
          variant="outline"
          className="new-conversation-button"
          onClick={startNewConversation}
        >
          <MessageSquarePlus aria-hidden="true" />
          {copy.newConversation}
        </Button>

        <div className="sidebar-section">
          <p className="sidebar-section-heading">{copy.categories}</p>
          <nav className="sidebar-list" aria-label={copy.categories}>
            {categoryOptions.map((category) => {
              const Icon = categoryIcons[category.icon];
              return (
                <Button
                  key={category.id}
                  type="button"
                  variant="ghost"
                  className={`sidebar-list-button${selectedCategory === category.id ? " is-selected" : ""}`}
                  onClick={() => addPrompt(category.prompt[language], category.id)}
                >
                  <Icon aria-hidden="true" />
                  {category.label[language]}
                </Button>
              );
            })}
          </nav>
        </div>

        <div className="sidebar-section">
          <p className="sidebar-section-heading">{copy.tools}</p>
          <nav className="sidebar-list" aria-label={copy.tools}>
            {topicOptions.map((topic) => {
              const Icon = topicIcons[topic.icon];
              return (
                <Button
                  key={topic.id}
                  type="button"
                  variant="ghost"
                  className="sidebar-list-button"
                  onClick={() => addPrompt(topic.prompt[language])}
                >
                  <Icon aria-hidden="true" />
                  {topic.label[language]}
                </Button>
              );
            })}
          </nav>
        </div>

        <div className="sidebar-footer">
          <p>{copy.localConditions}</p>
        </div>
      </aside>

      <div className="workspace">
        <header className="topbar">
          <div className="mobile-brand" aria-label="Voice Saathi">
            <div className="brand-mark" aria-hidden="true"><Sprout /></div>
            <div>
              <p className="brand-name">Voice Saathi</p>
              <p className="brand-tagline">{copy.tagline}</p>
            </div>
          </div>
          <div className="topbar-status">
            <span className="status-dot" aria-hidden="true" />
            {copy.online}
          </div>
          <div className="topbar-actions">
            <Button
              type="button"
              variant="outline"
              className="weather-top-button"
              onClick={checkWeather}
              disabled={isWeatherLoading}
              aria-label={weather ? `${copy.weatherTitle}: ${weather.temperature.toFixed(1)}°C, ${conditionLabel}` : copy.weatherTitle}
            >
              {isWeatherLoading ? <LoaderCircle className="spin-icon" aria-hidden="true" /> : <CloudSun aria-hidden="true" />}
              <span className="weather-top-label">{weather ? `${weather.temperature.toFixed(0)}°C` : copy.weatherTitle}</span>
              {weather ? <span className="weather-top-condition">· {conditionLabel}</span> : null}
            </Button>
            <label className="language-select-wrap">
              <span className="screen-reader-only">Language</span>
              <select
                className="language-select"
                value={language}
                onChange={(event) => {
                  const option = languageOptions.find((item) => item.code === event.target.value);
                  if (option) setLanguage(option.code);
                }}
              >
                {languageOptions.map((option) => (
                  <option key={option.code} value={option.code}>{option.label}</option>
                ))}
              </select>
              <ChevronDown aria-hidden="true" />
            </label>
          </div>
        </header>

        <nav className="mobile-topic-bar" aria-label={copy.categories}>
          {[...categoryOptions, ...topicOptions].map((item) => (
            <Button
              key={item.id}
              type="button"
              variant="outline"
              className="mobile-topic-button"
              onClick={() => addPrompt(item.prompt[language], "id" in item && item.id in categoryOptions.map((category) => category.id) ? item.id : undefined)}
            >
              {item.label[language]}
            </Button>
          ))}
        </nav>

        <main className="workspace-body">
          <div className="content-grid">
            <section className="conversation-column" aria-label="Voice Saathi chat">
              <div className="conversation-scroll">
                {messages.length === 0 ? (
                  <div className="welcome-state">
                    <div className="welcome-image">
                      <img src="/images/voice-saathi-paddy.jpg" alt="A farmer checking rice seedlings in a paddy field" />
                    </div>
                    <div className="welcome-copy">
                      <div className="assistant-kicker"><Sprout aria-hidden="true" />Voice Saathi AI</div>
                      <h1 className="welcome-heading">{copy.hello}</h1>
                      <p className="welcome-description">{copy.intro}</p>
                    </div>

                    <div className="topic-groups">
                      <section>
                        <h2 className="topic-group-heading">{copy.categories}</h2>
                        <div className="topic-pill-list">
                          {categoryOptions.map((category) => {
                            const Icon = categoryIcons[category.icon];
                            return (
                              <Button
                                key={category.id}
                                type="button"
                                variant="outline"
                                className="topic-pill"
                                onClick={() => addPrompt(category.prompt[language], category.id)}
                              >
                                <Icon aria-hidden="true" />
                                {category.label[language]}
                              </Button>
                            );
                          })}
                        </div>
                      </section>
                      <section>
                        <h2 className="topic-group-heading">{copy.tools}</h2>
                        <div className="topic-pill-list">
                          {topicOptions.map((topic) => {
                            const Icon = topicIcons[topic.icon];
                            return (
                              <Button
                                key={topic.id}
                                type="button"
                                variant="outline"
                                className="topic-pill"
                                onClick={() => addPrompt(topic.prompt[language])}
                              >
                                <Icon aria-hidden="true" />
                                {topic.label[language]}
                              </Button>
                            );
                          })}
                        </div>
                      </section>
                    </div>

                    <h2 className="suggestion-heading">{selectedCategoryInfo ? selectedCategoryInfo.label[language] : copy.suggested}</h2>
                    <div className="suggestion-grid">
                      {(selectedCategoryInfo ? [selectedCategoryInfo.prompt[language], ...starterQuestions[language].slice(0, 3)] : starterQuestions[language]).map((question) => (
                        <Button
                          key={question}
                          type="button"
                          variant="outline"
                          className="suggestion-button"
                          onClick={() => addPrompt(question)}
                        >
                          <ArrowUpRight aria-hidden="true" />
                          <span>{question}</span>
                        </Button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="conversation-feed" aria-live="polite">
                    {messages.map((message) => (
                      <article key={message.id} className={`message-row${message.role === "user" ? " is-user" : ""}`}>
                        {message.role === "assistant" ? (
                          <div className="message-avatar" aria-hidden="true"><Sprout /></div>
                        ) : null}
                        <div className="message-content">
                          <div className="message-meta">
                            {message.role === "assistant" ? "Voice Saathi AI" : language === "ta" ? "நீங்கள்" : language === "hi" ? "आप" : "You"}
                          </div>
                          <div className="message-bubble">
                            {message.imageDataUrl ? <img className="message-photo" src={message.imageDataUrl} alt="Attached crop photo" /> : null}
                            {message.role === "assistant" ? (
                              <div className="markdown-body"><ReactMarkdown>{message.text}</ReactMarkdown></div>
                            ) : <p>{message.text}</p>}
                          </div>
                          {message.role === "assistant" ? (
                            <div className="message-actions">
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="message-action-button"
                                onClick={() => speakMessage(message)}
                                aria-label={speakingId === message.id ? copy.stopSpeaking : copy.speak}
                                title={speakingId === message.id ? copy.stopSpeaking : copy.speak}
                              >
                                {speakingId === message.id ? <VolumeX aria-hidden="true" /> : <Volume2 aria-hidden="true" />}
                              </Button>
                            </div>
                          ) : null}
                        </div>
                      </article>
                    ))}
                    {isResponding ? (
                      <div className="thinking-row" role="status">
                        <LoaderCircle aria-hidden="true" />
                        {copy.thinking}
                      </div>
                    ) : null}
                    <div ref={messagesEndRef} />
                  </div>
                )}
              </div>

              <div className="composer-dock">
                {notice ? <div className="notice-banner" role="status">{notice}</div> : null}
                <form className="composer-form" onSubmit={handleSubmit}>
                  <div className="composer-box">
                    {attachment ? (
                      <div className="attachment-preview">
                        <img src={attachment} alt="Crop photo selected for analysis" />
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="attachment-remove"
                          aria-label={copy.removePhoto}
                          title={copy.removePhoto}
                          onClick={() => setAttachment(null)}
                        >
                          <X aria-hidden="true" />
                        </Button>
                      </div>
                    ) : null}
                    <textarea
                      ref={textareaRef}
                      className="composer-textarea"
                      value={draft}
                      onChange={(event) => setDraft(event.target.value)}
                      onKeyDown={handleTextareaKeyDown}
                      placeholder={copy.placeholder}
                      rows={2}
                      aria-label={copy.placeholder}
                      disabled={isResponding}
                    />
                    <div className="composer-controls">
                      <div className="composer-tools">
                        <input
                          ref={fileInputRef}
                          className="file-input-hidden"
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          onChange={(event) => void handleFileChange(event)}
                          aria-label={copy.attachPhoto}
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="composer-icon-button"
                          onClick={() => fileInputRef.current?.click()}
                          aria-label={copy.attachPhoto}
                          title={copy.attachPhoto}
                          disabled={isResponding}
                        >
                          <ImagePlus aria-hidden="true" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className={`composer-icon-button${isListening ? " is-listening" : ""}`}
                          onClick={toggleVoiceInput}
                          aria-label={isListening ? copy.listening : copy.voice}
                          title={isListening ? copy.listening : copy.voice}
                          aria-pressed={isListening}
                          disabled={isResponding}
                        >
                          {isListening ? <MicOff aria-hidden="true" /> : <Mic aria-hidden="true" />}
                        </Button>
                        {isListening ? <span className="listening-label" role="status">{copy.listening}</span> : null}
                      </div>
                      <div className="composer-submit-group">
                        <Button type="submit" className="composer-send-button" disabled={isResponding || (!draft.trim() && !attachment)}>
                          <Send aria-hidden="true" />
                          {copy.send}
                        </Button>
                      </div>
                    </div>
                  </div>
                  <p className="composer-footnote">{attachment ? copy.photoGuidance : copy.localConditions}</p>
                </form>
              </div>
            </section>

            <aside className="context-rail" aria-label={copy.weatherTitle}>
              <section className="weather-panel">
                <div className="weather-panel-heading">
                  <div>
                    <h2>{copy.weatherTitle}</h2>
                    <p className="weather-caption"><MapPin aria-hidden="true" />{weather ? copy.weatherCondition : copy.weatherUseLocation}</p>
                  </div>
                  <CloudSun aria-hidden="true" />
                </div>
                {weather ? (
                  <>
                    <div className="weather-summary">
                      <span className="weather-temperature">{weather.temperature.toFixed(0)}°</span>
                      <span className="weather-condition">
                        {conditionLabel}
                        {weather.high !== null && weather.low !== null ? (
                          <span className="weather-range">{weather.high.toFixed(0)}° / {weather.low.toFixed(0)}°</span>
                        ) : null}
                      </span>
                    </div>
                    <dl className="weather-metrics">
                      <div className="weather-metric"><dt>{copy.humidity}</dt><dd><Droplets aria-hidden="true" />{weather.humidity}%</dd></div>
                      <div className="weather-metric"><dt>{copy.rain}</dt><dd>{weather.rainProbability === null ? `${weather.precipitation.toFixed(1)} mm` : `${weather.rainProbability}%`}</dd></div>
                      <div className="weather-metric"><dt>{copy.wind}</dt><dd><Wind aria-hidden="true" />{weather.wind} km/h</dd></div>
                      <div className="weather-metric"><dt>{copy.temperature}</dt><dd><Thermometer aria-hidden="true" />°C</dd></div>
                    </dl>
                  </>
                ) : null}
                <Button
                  type="button"
                  variant="outline"
                  className="weather-action"
                  onClick={weather ? askAboutWeather : checkWeather}
                  disabled={isWeatherLoading}
                >
                  {isWeatherLoading ? <LoaderCircle className="spin-icon" aria-hidden="true" /> : <MapPin aria-hidden="true" />}
                  {isWeatherLoading ? copy.weatherLoading : weather ? copy.weatherAsk : copy.weatherUseLocation}
                </Button>
                {weather ? <p className="weather-guidance">{copy.localConditions}</p> : null}
              </section>

              <div className="guidance-note">
                <Leaf aria-hidden="true" />
                <p>{copy.localConditions}</p>
              </div>
            </aside>
          </div>
        </main>
      </div>
    </div>
  );
}

function createMessageId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

async function compressPhoto(file: File) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) {
    bitmap.close();
    throw new Error("Could not prepare this image.");
  }
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.78);
}

function getWeatherCondition(code: number, language: LanguageCode) {
  const labels = {
    ta: { clear: "தெளிவான வானம்", cloudy: "மேகமூட்டம்", fog: "மூடுபனி", rain: "மழை", snow: "பனி", storm: "இடியுடன் கூடிய மழை" },
    en: { clear: "Clear sky", cloudy: "Cloudy", fog: "Fog", rain: "Rain", snow: "Snow", storm: "Thunderstorm" },
    hi: { clear: "साफ़ आसमान", cloudy: "बादल", fog: "कोहरा", rain: "बारिश", snow: "बर्फ़", storm: "आँधी-तूफ़ान" },
  };
  const local = labels[language];
  if (code === 0) return local.clear;
  if (code === 1 || code === 2 || code === 3) return local.cloudy;
  if (code === 45 || code === 48) return local.fog;
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return local.rain;
  if (code >= 71 && code <= 77) return local.snow;
  if (code >= 95) return local.storm;
  return local.cloudy;
}
