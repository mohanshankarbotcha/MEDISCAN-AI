export type SupportedLanguageCode =
  | 'en'
  | 'te'
  | 'hi'
  | 'ta'
  | 'kn'
  | 'ml'
  | 'bn'
  | 'mr'
  | 'gu'
  | 'pa';

export interface LanguageConfig {
  code: SupportedLanguageCode;
  name: string;
  nativeLabel: string;
  speechLocale: string;
  direction: 'ltr';
  script: string;
  fontStack: string;
  region: string;
}

export interface UiLabels {
  languageLabel: string;
  outputLanguage: string;
  runAnalysis: string;
  analyzing: string;
  translating: string;
  askFollowUpPlaceholder: string;
  suggestedQuestions: string;
  clinicalFindingsHeading: string;
  detectedPrimaryFocus: string;
  outOfRangeBiomarkers: string;
  riskStratification: string;
  piiScrubbed: string;
  biomarkerVisualizer: string;
  filterAll: string;
  filterFlagged: string;
  filterInRange: string;
  clinicalExplanation: string;
  recommendedGuidance: string;
  doctorQuestions: string;
  estimatedCost: string;
  reportAssistant: string;
  send: string;
  stop: string;
  clearChat: string;
  copy: string;
  copied: string;
  disclaimer: string;
  promptFlaggedBiomarker: string;
  promptExplainBiomarker: string;
  promptConnectBiomarkers: string;
  promptPrimaryFocusMeaning: string;
  promptDoctorFollowUp: string;
  promptLifestyleSteps: string;
}

export const SUPPORTED_LANGUAGES: readonly LanguageConfig[] = [
  {
    code: 'en',
    name: 'English',
    nativeLabel: 'English',
    speechLocale: 'en-IN',
    direction: 'ltr',
    script: 'Latin',
    fontStack: "var(--font-sans), 'Inter', sans-serif",
    region: 'Pan-India Default',
  },
  {
    code: 'te',
    name: 'Telugu',
    nativeLabel: 'తెలుగు',
    speechLocale: 'te-IN',
    direction: 'ltr',
    script: 'Telugu',
    fontStack: "var(--font-noto-telugu), 'Noto Sans Telugu', var(--font-sans), sans-serif",
    region: 'Andhra Pradesh & Telangana',
  },
  {
    code: 'hi',
    name: 'Hindi',
    nativeLabel: 'हिन्दी',
    speechLocale: 'hi-IN',
    direction: 'ltr',
    script: 'Devanagari',
    fontStack: "var(--font-noto-devanagari), 'Noto Sans Devanagari', var(--font-sans), sans-serif",
    region: 'North & Central India',
  },
  {
    code: 'ta',
    name: 'Tamil',
    nativeLabel: 'தமிழ்',
    speechLocale: 'ta-IN',
    direction: 'ltr',
    script: 'Tamil',
    fontStack: "var(--font-noto-tamil), 'Noto Sans Tamil', var(--font-sans), sans-serif",
    region: 'Tamil Nadu',
  },
  {
    code: 'kn',
    name: 'Kannada',
    nativeLabel: 'ಕನ್ನಡ',
    speechLocale: 'kn-IN',
    direction: 'ltr',
    script: 'Kannada',
    fontStack: "var(--font-noto-kannada), 'Noto Sans Kannada', var(--font-sans), sans-serif",
    region: 'Karnataka',
  },
  {
    code: 'ml',
    name: 'Malayalam',
    nativeLabel: 'മലയാളം',
    speechLocale: 'ml-IN',
    direction: 'ltr',
    script: 'Malayalam',
    fontStack: "var(--font-noto-malayalam), 'Noto Sans Malayalam', var(--font-sans), sans-serif",
    region: 'Kerala',
  },
  {
    code: 'bn',
    name: 'Bengali',
    nativeLabel: 'বাংলা',
    speechLocale: 'bn-IN',
    direction: 'ltr',
    script: 'Bengali',
    fontStack: "var(--font-noto-bengali), 'Noto Sans Bengali', var(--font-sans), sans-serif",
    region: 'West Bengal',
  },
  {
    code: 'mr',
    name: 'Marathi',
    nativeLabel: 'मराठी',
    speechLocale: 'mr-IN',
    direction: 'ltr',
    script: 'Devanagari',
    fontStack: "var(--font-noto-devanagari), 'Noto Sans Devanagari', var(--font-sans), sans-serif",
    region: 'Maharashtra',
  },
  {
    code: 'gu',
    name: 'Gujarati',
    nativeLabel: 'ગુજરાતી',
    speechLocale: 'gu-IN',
    direction: 'ltr',
    script: 'Gujarati',
    fontStack: "var(--font-noto-gujarati), 'Noto Sans Gujarati', var(--font-sans), sans-serif",
    region: 'Gujarat',
  },
  {
    code: 'pa',
    name: 'Punjabi',
    nativeLabel: 'ਪੰਜਾਬੀ',
    speechLocale: 'pa-IN',
    direction: 'ltr',
    script: 'Gurmukhi',
    fontStack: "var(--font-noto-gurmukhi), 'Noto Sans Gurmukhi', var(--font-sans), sans-serif",
    region: 'Punjab',
  },
] as const;

export const SPEECH_LOCALE_MAP: Record<string, string> = SUPPORTED_LANGUAGES.reduce(
  (acc, lang) => {
    acc[lang.code] = lang.speechLocale;
    return acc;
  },
  {} as Record<string, string>
);

export const LANGUAGE_MAP: Record<SupportedLanguageCode, LanguageConfig> =
  SUPPORTED_LANGUAGES.reduce(
    (acc, lang) => {
      acc[lang.code] = lang;
      return acc;
    },
    {} as Record<SupportedLanguageCode, LanguageConfig>
  );

export const SUPPORTED_LANGUAGE_CODES: readonly SupportedLanguageCode[] =
  SUPPORTED_LANGUAGES.map((l) => l.code);

export function isSupportedLanguageCode(value: string): value is SupportedLanguageCode {
  return Object.prototype.hasOwnProperty.call(LANGUAGE_MAP, value);
}

/**
 * Normalizes an incoming language code (e.g., "te-IN", "HI_in", "Tamil")
 * to a canonical SupportedLanguageCode, defaulting to "en".
 */
export function resolveLanguageCode(code?: string | null): SupportedLanguageCode {
  if (!code || typeof code !== 'string') return 'en';
  const normalized = code.trim().toLowerCase().replace(/_/g, '-');
  if (!normalized) return 'en';

  const base = normalized.split('-')[0];
  if (isSupportedLanguageCode(base)) {
    return base;
  }

  const byName = SUPPORTED_LANGUAGES.find(
    (lang) =>
      lang.name.toLowerCase() === normalized ||
      lang.nativeLabel.toLowerCase() === normalized
  );
  return byName ? byName.code : 'en';
}

/**
 * Returns the canonical LanguageConfig for an incoming code, defaulting to English.
 */
export function resolveLanguage(code?: string | null): LanguageConfig {
  return LANGUAGE_MAP[resolveLanguageCode(code)];
}

/**
 * Returns the BCP-47 speech recognition locale (e.g., "te-IN") for an incoming
 * language code, defaulting to "en-IN".
 */
export function getSpeechLocale(code?: string | null): string {
  return resolveLanguage(code).speechLocale;
}

export const UI_LABELS: Record<SupportedLanguageCode, UiLabels> = {
  en: {
    languageLabel: 'Language',
    outputLanguage: 'Output Language',
    runAnalysis: 'Run Analysis',
    analyzing: 'Analyzing...',
    translating: 'Translating...',
    askFollowUpPlaceholder: 'Ask a follow-up question...',
    suggestedQuestions: 'Suggested Report Questions',
    clinicalFindingsHeading: 'Clinical findings & biomarker profile',
    detectedPrimaryFocus: 'Detected Primary Focus',
    outOfRangeBiomarkers: 'Out-of-Range Biomarkers',
    riskStratification: 'Risk Stratification',
    piiScrubbed: 'PII Scrubbed',
    biomarkerVisualizer: 'Biomarker Range Visualizer',
    filterAll: 'All',
    filterFlagged: 'Flagged',
    filterInRange: 'In Range',
    clinicalExplanation: 'Clinical Explanation',
    recommendedGuidance: 'Recommended Guidance',
    doctorQuestions: 'Questions to ask your doctor',
    estimatedCost: 'Estimated Cost',
    reportAssistant: 'Gemini Report Assistant',
    send: 'Send',
    stop: 'Stop',
    clearChat: 'Clear',
    copy: 'Copy',
    copied: 'Copied',
    disclaimer:
      'Educational clinical decision support only. Always confirm findings with a qualified physician.',
    promptFlaggedBiomarker:
      'Why is my {name} ({value}) flagged outside {ref}?',
    promptExplainBiomarker:
      'Explain my {name} ({value}) result in plain terms.',
    promptConnectBiomarkers:
      'How do {first} and {second} connect to {focus}?',
    promptPrimaryFocusMeaning:
      'What does "{focus}" mean for my day-to-day health?',
    promptDoctorFollowUp:
      'What follow-up tests or questions should I discuss with my doctor?',
    promptLifestyleSteps:
      'What lifestyle or dietary steps are safe while addressing a {score}/100 risk score?',
  },
  te: {
    languageLabel: 'భాష',
    outputLanguage: 'రిపోర్ట్ భాష',
    runAnalysis: 'విశ్లేషణ ప్రారంభించండి',
    analyzing: 'విశ్లేషిస్తోంది...',
    translating: 'అనువదిస్తోంది...',
    askFollowUpPlaceholder: 'తదుపరి సందేహం అడగండి...',
    suggestedQuestions: 'సూచించిన రిపోర్ట్ ప్రశ్నలు',
    clinicalFindingsHeading: 'క్లినికల్ ఫలితాలు & బయోమార్కర్ వివరాలు',
    detectedPrimaryFocus: 'గుర్తించిన ప్రధాన అంశం',
    outOfRangeBiomarkers: 'పరిధి దాటిన బయోమార్కర్లు',
    riskStratification: 'ప్రమాద స్థాయి',
    piiScrubbed: 'వ్యక్తిగత వివరాలు తొలగించబడ్డాయి',
    biomarkerVisualizer: 'బయోమార్కర్ పరిధి సూచిక',
    filterAll: 'అన్నీ',
    filterFlagged: 'గుర్తించినవి',
    filterInRange: 'సాధారణ పరిధిలో',
    clinicalExplanation: 'వైద్య వివరణ',
    recommendedGuidance: 'సూచించిన మార్గదర్శకం',
    doctorQuestions: 'డాక్టర్‌ను అడగవలసిన ప్రశ్నలు',
    estimatedCost: 'అంచనా వ్యయం',
    reportAssistant: 'జెమిని రిపోర్ట్ సహాయకుడు',
    send: 'పంపండి',
    stop: 'ఆపండి',
    clearChat: 'క్లియర్',
    copy: 'కాపీ',
    copied: 'కాపీ అయింది',
    disclaimer:
      'ఇది విద్యాపరమైన సమాచారం మాత్రమే. తుది నిర్ధారణ కోసం తప్పనిసరిగా వైద్యుడిని సంప్రదించండి.',
    promptFlaggedBiomarker:
      'నా {name} ({value}) సాధారణ పరిధి ({ref}) కంటే భిన్నంగా ఎందుకు ఉంది?',
    promptExplainBiomarker:
      'నా {name} ({value}) ఫలితాన్ని సులభమైన భాషలో వివరించండి.',
    promptConnectBiomarkers:
      '{first} మరియు {second} ఫలితాలు {focus} తో ఎలా సంబంధం కలిగి ఉన్నాయి?',
    promptPrimaryFocusMeaning:
      '"{focus}" నా రోజువారీ ఆరోగ్యంపై ఎలాంటి ప్రభావం చూపుతుంది?',
    promptDoctorFollowUp:
      'నేను డాక్టర్‌తో ఏ తదుపరి పరీక్షలు లేదా ప్రశ్నల గురించి చర్చించాలి?',
    promptLifestyleSteps:
      '{score}/100 రిస్క్ స్కోర్‌కు అనుగుణంగా ఏ సురక్షితమైన ఆహార మరియు జీవనశైలి మార్పులు పాటించాలి?',
  },
  hi: {
    languageLabel: 'भाषा',
    outputLanguage: 'रिपोर्ट की भाषा',
    runAnalysis: 'विश्लेषण शुरू करें',
    analyzing: 'विश्लेषण हो रहा है...',
    translating: 'अनुवाद हो रहा है...',
    askFollowUpPlaceholder: 'कोई अगला प्रश्न पूछें...',
    suggestedQuestions: 'सुझाए गए रिपोर्ट प्रश्न',
    clinicalFindingsHeading: 'नैदानिक निष्कर्ष और बायोमार्कर प्रोफ़ाइल',
    detectedPrimaryFocus: 'मुख्य पहचान',
    outOfRangeBiomarkers: 'सीमा से बाहर बायोमार्कर',
    riskStratification: 'जोखिम स्तर',
    piiScrubbed: 'व्यक्तिगत डेटा हटाया गया',
    biomarkerVisualizer: 'बायोमार्कर रेंज विज़ुअलाइज़र',
    filterAll: 'सभी',
    filterFlagged: 'असामान्य',
    filterInRange: 'सामान्य सीमा में',
    clinicalExplanation: 'चिकित्सीय व्याख्या',
    recommendedGuidance: 'सुझाया गया मार्गदर्शन',
    doctorQuestions: 'डॉक्टर से पूछने योग्य प्रश्न',
    estimatedCost: 'अनुमानित लागत',
    reportAssistant: 'जेमिनी रिपोर्ट सहायक',
    send: 'भेजें',
    stop: 'रोकें',
    clearChat: 'साफ़ करें',
    copy: 'कॉपी',
    copied: 'कॉपी किया गया',
    disclaimer:
      'यह केवल शैक्षिक निर्णय सहायता के लिए है। कृपया किसी योग्य डॉक्टर से परामर्श अवश्य लें।',
    promptFlaggedBiomarker:
      'मेरा {name} ({value}) सामान्य सीमा ({ref}) से बाहर क्यों दिख रहा है?',
    promptExplainBiomarker:
      'मेरे {name} ({value}) परिणाम को सरल भाषा में समझाएं।',
    promptConnectBiomarkers:
      '{first} और {second} का {focus} से क्या संबंध है?',
    promptPrimaryFocusMeaning:
      '"{focus}" का मेरे दैनिक स्वास्थ्य के लिए क्या अर्थ है?',
    promptDoctorFollowUp:
      'मुझे अपने डॉक्टर से किन अनुवर्ती जांचों या प्रश्नों पर चर्चा करनी चाहिए?',
    promptLifestyleSteps:
      '{score}/100 जोखिम स्कोर के लिए कौन से सुरक्षित आहार और जीवनशैली कदम मददगार हैं?',
  },
  ta: {
    languageLabel: 'மொழி',
    outputLanguage: 'அறிக்கை மொழி',
    runAnalysis: 'பகுப்பாய்வை இயக்கு',
    analyzing: 'பகுப்பாய்வு செய்கிறது...',
    translating: 'மொழிபெயர்க்கிறது...',
    askFollowUpPlaceholder: 'தொடர் கேள்வியைக் கேளுங்கள்...',
    suggestedQuestions: 'பரிந்துரைக்கப்பட்ட அறிக்கை கேள்விகள்',
    clinicalFindingsHeading: 'மருத்துவ முடிவுகள் & உயிரியல் குறியீடுகள்',
    detectedPrimaryFocus: 'கண்டறியப்பட்ட முக்கிய நிலை',
    outOfRangeBiomarkers: 'வரம்புக்கு அப்பாற்பட்ட குறியீடுகள்',
    riskStratification: 'ஆபத்து நிலை',
    piiScrubbed: 'தனிப்பட்ட தகவல் நீக்கப்பட்டது',
    biomarkerVisualizer: 'பயோமார்க்கர் வரம்பு காட்டி',
    filterAll: 'அனைத்தும்',
    filterFlagged: 'குறிக்கப்பட்டவை',
    filterInRange: 'இயல்பான வரம்பு',
    clinicalExplanation: 'மருத்துவ விளக்கம்',
    recommendedGuidance: 'பரிந்துரைக்கப்பட்ட வழிகாட்டுதல்',
    doctorQuestions: 'மருத்துவரிடம் கேட்க வேண்டிய கேள்விகள்',
    estimatedCost: 'மதிப்பிடப்பட்ட செலவு',
    reportAssistant: 'ஜெமினி அறிக்கை உதவியாளர்',
    send: 'அனுப்பு',
    stop: 'நிறுத்து',
    clearChat: 'அழி',
    copy: 'நகலெடு',
    copied: 'நகலெடுக்கப்பட்டது',
    disclaimer:
      'இது கல்வி சார்ந்த தகவல் மட்டுமே. தகுதியான மருத்துவரிடம் உறுதிப்படுத்தவும்.',
    promptFlaggedBiomarker:
      'என் {name} ({value}) ஏன் {ref} வரம்புக்கு வெளியே குறிக்கப்பட்டுள்ளது?',
    promptExplainBiomarker:
      'என் {name} ({value}) முடிவை எளிய தமிழில் விளக்குங்கள்.',
    promptConnectBiomarkers:
      '{first} மற்றும் {second} ஆகியவை {focus} உடன் எவ்வாறு தொடர்புடையவை?',
    promptPrimaryFocusMeaning:
      '"{focus}" என்பது என் அன்றாட ஆரோக்கியத்திற்கு என்ன அர்த்தம்?',
    promptDoctorFollowUp:
      'என் மருத்துவரிடம் எந்த தொடர் பரிசோதனைகள் அல்லது கேள்விகளைப் பற்றி பேச வேண்டும்?',
    promptLifestyleSteps:
      '{score}/100 ஆபத்து மதிப்பெண்ணிற்கு பாதுகாப்பான உணவு மற்றும் வாழ்க்கை முறை மாற்றங்கள் என்ன?',
  },
  kn: {
    languageLabel: 'ಭಾಷೆ',
    outputLanguage: 'ವರದಿ ಭಾಷೆ',
    runAnalysis: 'ವಿಶ್ಲೇಷಣೆ ಪ್ರಾರಂಭಿಸಿ',
    analyzing: 'ವಿಶ್ಲೇಷಿಸಲಾಗುತ್ತಿದೆ...',
    translating: 'ಅನುವಾದಿಸಲಾಗುತ್ತಿದೆ...',
    askFollowUpPlaceholder: 'ಮುಂದಿನ ಪ್ರಶ್ನೆಯನ್ನು ಕೇಳಿ...',
    suggestedQuestions: 'ಸೂಚಿಸಲಾದ ವರದಿ ಪ್ರಶ್ನೆಗಳು',
    clinicalFindingsHeading: 'ಕ್ಲಿನಿಕಲ್ ಫಲಿತಾಂಶಗಳು ಮತ್ತು ಬಯೋಮಾರ್ಕರ್ ವಿವರ',
    detectedPrimaryFocus: 'ಪತ್ತೆಯಾದ ಮುಖ್ಯ ಅಂಶ',
    outOfRangeBiomarkers: 'ಮಿತಿಯ ಹೊರಗಿನ ಬಯೋಮಾರ್ಕರ್‌ಗಳು',
    riskStratification: 'ಅಪಾಯದ ಮಟ್ಟ',
    piiScrubbed: 'ವೈಯಕ್ತಿಕ ಮಾಹಿತಿ ಅಳಿಸಲಾಗಿದೆ',
    biomarkerVisualizer: 'ಬಯೋಮಾರ್ಕರ್ ಶ್ರೇಣಿ ದರ್ಶಕ',
    filterAll: 'ಎಲ್ಲಾ',
    filterFlagged: 'ಗುರುತಿಸಿದವು',
    filterInRange: 'ಸಾಮಾನ್ಯ ಮಿತಿಯಲ್ಲಿ',
    clinicalExplanation: 'ವೈದ್ಯಕೀಯ ವಿವರಣೆ',
    recommendedGuidance: 'ಶಿಫಾರಸು ಮಾಡಿದ ಮಾರ್ಗದರ್ಶನ',
    doctorQuestions: 'ವೈದ್ಯರನ್ನು ಕೇಳಬೇಕಾದ ಪ್ರಶ್ನೆಗಳು',
    estimatedCost: 'ಅಂದಾಜು ವೆಚ್ಚ',
    reportAssistant: 'ಜೆಮಿನಿ ವರದಿ ಸಹಾಯಕ',
    send: 'ಕಳುಹಿಸಿ',
    stop: 'ನಿಲ್ಲಿಸಿ',
    clearChat: 'ತೆರವುಗೊಳಿಸಿ',
    copy: 'ನಕಲಿಸಿ',
    copied: 'ನಕಲಿಸಲಾಗಿದೆ',
    disclaimer:
      'ಇದು ಶೈಕ್ಷಣಿಕ ಮಾಹಿತಿ ಮಾತ್ರ. ದಯವಿಟ್ಟು ಅರ್ಹ ವೈದ್ಯರಿಂದ ದೃಢಪಡಿಸಿಕೊಳ್ಳಿ.',
    promptFlaggedBiomarker:
      'ನನ್ನ {name} ({value}) ಸಾಮಾನ್ಯ ಮಿತಿ ({ref}) ಗಿಂತ ಹೊರಗಿದೆ ಏಕೆ?',
    promptExplainBiomarker:
      'ನನ್ನ {name} ({value}) ಫಲಿತಾಂಶವನ್ನು ಸರಳ ಭಾಷೆಯಲ್ಲಿ ವಿವರಿಸಿ.',
    promptConnectBiomarkers:
      '{first} ಮತ್ತು {second} ಫಲಿತಾಂಶಗಳು {focus} ಗೆ ಹೇಗೆ ಸಂಬಂಧಿಸಿವೆ?',
    promptPrimaryFocusMeaning:
      '"{focus}" ನನ್ನ ದೈನಂದಿನ ಆರೋಗ್ಯದ ಮೇಲೆ ಏನು ಪರಿಣಾಮ ಬೀರುತ್ತದೆ?',
    promptDoctorFollowUp:
      'ನಾನು ವೈದ್ಯರೊಂದಿಗೆ ಯಾವ ಮುಂದಿನ ಪರೀಕ್ಷೆಗಳು ಅಥವಾ ಪ್ರಶ್ನೆಗಳನ್ನು ಚರ್ಚಿಸಬೇಕು?',
    promptLifestyleSteps:
      '{score}/100 ಅಪಾಯದ ಸ್ಕೋರ್‌ಗೆ ಸುರಕ್ಷಿತ ಆಹಾರ ಮತ್ತು ಜೀವನಶೈಲಿ ಕ್ರಮಗಳು ಯಾವುವು?',
  },
  ml: {
    languageLabel: 'ഭാഷ',
    outputLanguage: 'റിപ്പോർട്ട് ഭാഷ',
    runAnalysis: 'വിശകലനം ആരംഭിക്കുക',
    analyzing: 'വിശകലനം ചെയ്യുന്നു...',
    translating: 'വിവർത്തനം ചെയ്യുന്നു...',
    askFollowUpPlaceholder: 'തുടർചോദ്യം ചോദിക്കുക...',
    suggestedQuestions: 'നിർദ്ദേശിച്ച റിപ്പോർട്ട് ചോദ്യങ്ങൾ',
    clinicalFindingsHeading: 'ക്ലിനിക്കൽ കണ്ടെത്തലുകളും ബയോമാർക്കർ വിവരങ്ങളും',
    detectedPrimaryFocus: 'പ്രധാന കണ്ടെത്തൽ',
    outOfRangeBiomarkers: 'പരിധിക്ക് പുറത്തുള്ള ബയോമാർക്കറുകൾ',
    riskStratification: 'അപകടസാധ്യത നില',
    piiScrubbed: 'സ്വകാര്യ വിവരങ്ങൾ നീക്കം ചെയ്തു',
    biomarkerVisualizer: 'ബയോമാർക്കർ റേഞ്ച് വിഷ്വലൈസർ',
    filterAll: 'എല്ലാം',
    filterFlagged: 'അസാധാരണമായവ',
    filterInRange: 'സാധാരണ പരിധിയിൽ',
    clinicalExplanation: 'വൈദ്യശാസ്ത്ര വിശദീകരണം',
    recommendedGuidance: 'നിർദ്ദേശിച്ച മാർഗ്ഗനിർദ്ദേശം',
    doctorQuestions: 'ഡോക്ടറോട് ചോദിക്കേണ്ട ചോദ്യങ്ങൾ',
    estimatedCost: 'ഏകദേശ ചെലവ്',
    reportAssistant: 'ജെമിനി റിപ്പോർട്ട് സഹായി',
    send: 'അയയ്ക്കുക',
    stop: 'നിർത്തുക',
    clearChat: 'മായ്ക്കുക',
    copy: 'പകർത്തുക',
    copied: 'പകർത്തി',
    disclaimer:
      'ഇത് വിദ്യാഭ്യാസപരമായ വിവരങ്ങൾ മാത്രമാണ്. യോഗ്യനായ ഡോക്ടറുടെ ഉപദേശം തേടുക.',
    promptFlaggedBiomarker:
      'എന്റെ {name} ({value}) സാധാരണ പരിധിക്ക് ({ref}) പുറത്തായത് എന്തുകൊണ്ടാണ്?',
    promptExplainBiomarker:
      'എന്റെ {name} ({value}) ഫലം ലളിതമായി വിശദീകരിക്കാമോ?',
    promptConnectBiomarkers:
      '{first}, {second} എന്നിവ {focus} ഉമായി എങ്ങനെ ബന്ധപ്പെട്ടിരിക്കുന്നു?',
    promptPrimaryFocusMeaning:
      '"{focus}" എന്റെ ദൈനംദിന ആരോഗ്യത്തിന് എന്താണ് അർത്ഥമാക്കുന്നത്?',
    promptDoctorFollowUp:
      'ഡോക്ടറുമായി ഏതൊക്കെ തുടർ പരിശോധനകളും ചോദ്യങ്ങളുമാണ് ഞാൻ ചർച്ച ചെയ്യേണ്ടത്?',
    promptLifestyleSteps:
      '{score}/100 റിസ്ക് സ്കോറിന് അനുയോജ്യമായ സുരക്ഷിത ഭക്ഷണ-ജീവിതശൈലി മാറ്റങ്ങൾ എന്തൊക്കെയാണ്?',
  },
  bn: {
    languageLabel: 'ভাষা',
    outputLanguage: 'রিপোর্টের ভাষা',
    runAnalysis: 'বিশ্লেষণ শুরু করুন',
    analyzing: 'বিশ্লেষণ চলছে...',
    translating: 'অনুবাদ হচ্ছে...',
    askFollowUpPlaceholder: 'পরবর্তী প্রশ্ন জিজ্ঞাসা করুন...',
    suggestedQuestions: 'প্রস্তাবিত রিপোর্ট প্রশ্ন',
    clinicalFindingsHeading: 'ক্লিনিক্যাল ফলাফল ও বায়োমার্কার প্রোফাইল',
    detectedPrimaryFocus: 'শনাক্তকৃত মূল বিষয়',
    outOfRangeBiomarkers: 'সীমার বাইরের বায়োমার্কার',
    riskStratification: 'ঝুঁকির স্তর',
    piiScrubbed: 'ব্যক্তিগত তথ্য মুছে ফেলা হয়েছে',
    biomarkerVisualizer: 'বায়োমার্কার রেঞ্জ ভিজ্যুয়ালাইজার',
    filterAll: 'সবগুলো',
    filterFlagged: 'চিহ্নিত',
    filterInRange: 'স্বাভাবিক সীমায়',
    clinicalExplanation: 'চিকিৎসাগত ব্যাখ্যা',
    recommendedGuidance: 'প্রস্তাবিত নির্দেশনা',
    doctorQuestions: 'ডাক্তারকে জিজ্ঞাসা করার প্রশ্ন',
    estimatedCost: 'আনুমানিক খরচ',
    reportAssistant: 'জেমিনি রিপোর্ট সহকারী',
    send: 'পাঠান',
    stop: 'থামান',
    clearChat: 'মুছুন',
    copy: 'কপি',
    copied: 'কপি হয়েছে',
    disclaimer:
      'এটি কেবল শিক্ষামূলক তথ্য। অনুগ্রহ করে একজন যোগ্য চিকিৎসকের পরামর্শ নিন।',
    promptFlaggedBiomarker:
      'আমার {name} ({value}) স্বাভাবিক সীমা ({ref})-এর বাইরে কেন দেখানো হয়েছে?',
    promptExplainBiomarker:
      'আমার {name} ({value}) ফলাফলটি সহজ ভাষায় বুঝিয়ে বলুন।',
    promptConnectBiomarkers:
      '{first} এবং {second} কীভাবে {focus}-এর সাথে সম্পর্কিত?',
    promptPrimaryFocusMeaning:
      '"{focus}" আমার দৈনন্দিন স্বাস্থ্যের জন্য কী অর্থ বহন করে?',
    promptDoctorFollowUp:
      'আমার ডাক্তারের সাথে কোন পরবর্তী পরীক্ষা বা প্রশ্ন নিয়ে আলোচনা করা উচিত?',
    promptLifestyleSteps:
      '{score}/100 ঝুঁকির স্কোরের জন্য কোন নিরাপদ খাদ্য ও জীবনধারার পদক্ষেপ উপকারী?',
  },
  mr: {
    languageLabel: 'भाषा',
    outputLanguage: 'अहवालाची भाषा',
    runAnalysis: 'विश्लेषण सुरू करा',
    analyzing: 'विश्लेषण सुरू आहे...',
    translating: 'भाषांतर होत आहे...',
    askFollowUpPlaceholder: 'पुढील प्रश्न विचारा...',
    suggestedQuestions: 'सुचवलेले अहवाल प्रश्न',
    clinicalFindingsHeading: 'वैद्यकीय निष्कर्ष आणि बायोमार्कर तपशील',
    detectedPrimaryFocus: 'ओळखलेला मुख्य विषय',
    outOfRangeBiomarkers: 'मर्यादेबाहेरील बायोमार्कर',
    riskStratification: 'धोक्याची पातळी',
    piiScrubbed: 'वैयक्तिक माहिती काढली',
    biomarkerVisualizer: 'बायोमार्कर श्रेणी दर्शक',
    filterAll: 'सर्व',
    filterFlagged: 'असामान्य',
    filterInRange: 'सामान्य मर्यादेत',
    clinicalExplanation: 'वैद्यकीय स्पष्टीकरण',
    recommendedGuidance: 'शिफारस केलेले मार्गदर्शन',
    doctorQuestions: 'डॉक्टरांना विचारण्याचे प्रश्न',
    estimatedCost: 'अंदाजे खर्च',
    reportAssistant: 'जेमिनी अहवाल सहाय्यक',
    send: 'पाठवा',
    stop: 'थांबवा',
    clearChat: 'साफ करा',
    copy: 'कॉपी',
    copied: 'कॉपी केले',
    disclaimer:
      'ही केवळ शैक्षणिक माहिती आहे. कृपया पात्र डॉक्टरांचा सल्ला अवश्य घ्या.',
    promptFlaggedBiomarker:
      'माझा {name} ({value}) सामान्य मर्यादेच्या ({ref}) बाहेर का दिसत आहे?',
    promptExplainBiomarker:
      'माझा {name} ({value}) निकाल सोप्या भाषेत समजावून सांगा.',
    promptConnectBiomarkers:
      '{first} आणि {second} यांचा {focus} शी काय संबंध आहे?',
    promptPrimaryFocusMeaning:
      '"{focus}" चा माझ्या दैनंदिन आरोग्यासाठी काय अर्थ होतो?',
    promptDoctorFollowUp:
      'मी डॉक्टरांशी कोणत्या पुढील चाचण्या किंवा प्रश्नांवर चर्चा करावी?',
    promptLifestyleSteps:
      '{score}/100 जोखीम गुणांसाठी कोणते सुरक्षित आहार आणि जीवनशैलीचे उपाय उपयुक्त आहेत?',
  },
  gu: {
    languageLabel: 'ભાષા',
    outputLanguage: 'રિપોર્ટની ભાષા',
    runAnalysis: 'વિશ્લેષણ શરૂ કરો',
    analyzing: 'વિશ્લેષણ થઈ રહ્યું છે...',
    translating: 'અનુવાદ થઈ રહ્યો છે...',
    askFollowUpPlaceholder: 'આગળનો પ્રશ્ન પૂછો...',
    suggestedQuestions: 'સૂચવેલા રિપોર્ટ પ્રશ્નો',
    clinicalFindingsHeading: 'ક્લિનિકલ તારણો અને બાયોમાર્કર વિગત',
    detectedPrimaryFocus: 'મુખ્ય તારણ',
    outOfRangeBiomarkers: 'મર્યાદા બહારના બાયોમાર્કર્સ',
    riskStratification: 'જોખમ સ્તર',
    piiScrubbed: 'વ્યક્તિગત વિગતો દૂર કરી',
    biomarkerVisualizer: 'બાયોમાર્કર રેન્જ વિઝ્યુઅલાઇઝર',
    filterAll: 'બધા',
    filterFlagged: 'ચિહ્નિત',
    filterInRange: 'સામાન્ય મર્યાદામાં',
    clinicalExplanation: 'તબીબી સમજૂતી',
    recommendedGuidance: 'સૂચવેલ માર્ગદર્શન',
    doctorQuestions: 'ડૉક્ટરને પૂછવાના પ્રશ્નો',
    estimatedCost: 'અંદાજિત ખર્ચ',
    reportAssistant: 'જેમિની રિપોર્ટ સહાયક',
    send: 'મોકલો',
    stop: 'રોકો',
    clearChat: 'સાફ કરો',
    copy: 'કૉપિ',
    copied: 'કૉપિ થયું',
    disclaimer:
      'આ માત્ર શૈક્ષણિક માહિતી છે. કૃપા કરીને લાયક ડૉક્ટરની સલાહ લો.',
    promptFlaggedBiomarker:
      'મારું {name} ({value}) સામાન્ય મર્યાદા ({ref}) ની બહાર કેમ છે?',
    promptExplainBiomarker:
      'મારા {name} ({value}) પરિણામને સરળ ભાષામાં સમજાવો.',
    promptConnectBiomarkers:
      '{first} અને {second} કેવી રીતે {focus} સાથે જોડાયેલા છે?',
    promptPrimaryFocusMeaning:
      '"{focus}" નો મારા દૈનિક સ્વાસ્થ્ય માટે શું અર્થ થાય છે?',
    promptDoctorFollowUp:
      'મારે મારા ડૉક્ટર સાથે કયા ફોલો-અપ ટેસ્ટ અથવા પ્રશ્નોની ચર્ચા કરવી જોઈએ?',
    promptLifestyleSteps:
      '{score}/100 જોખમ સ્કોર માટે કયા સુરક્ષિત આહાર અને જીવનશૈલીના પગલાં મદદરૂપ છે?',
  },
  pa: {
    languageLabel: 'ਭਾਸ਼ਾ',
    outputLanguage: 'ਰਿਪੋਰਟ ਦੀ ਭਾਸ਼ਾ',
    runAnalysis: 'ਵਿਸ਼ਲੇਸ਼ਣ ਸ਼ੁਰੂ ਕਰੋ',
    analyzing: 'ਵਿਸ਼ਲੇਸ਼ਣ ਹੋ ਰਿਹਾ ਹੈ...',
    translating: 'ਅਨੁਵਾਦ ਹੋ ਰਿਹਾ ਹੈ...',
    askFollowUpPlaceholder: 'ਅਗਲਾ ਸਵਾਲ ਪੁੱਛੋ...',
    suggestedQuestions: 'ਸੁਝਾਏ ਗਏ ਰਿਪੋਰਟ ਸਵਾਲ',
    clinicalFindingsHeading: 'ਕਲੀਨਿਕਲ ਨਤੀਜੇ ਅਤੇ ਬਾਇਓਮਾਰਕਰ ਵੇਰਵਾ',
    detectedPrimaryFocus: 'ਮੁੱਖ ਪਛਾਣ',
    outOfRangeBiomarkers: 'ਸੀਮਾ ਤੋਂ ਬਾਹਰ ਬਾਇਓਮਾਰਕਰ',
    riskStratification: 'ਜੋਖਮ ਪੱਧਰ',
    piiScrubbed: 'ਨਿੱਜੀ ਜਾਣਕਾਰੀ ਹਟਾਈ ਗਈ',
    biomarkerVisualizer: 'ਬਾਇਓਮਾਰਕਰ ਰੇਂਜ ਵਿਜ਼ੂਅਲਾਈਜ਼ਰ',
    filterAll: 'ਸਾਰੇ',
    filterFlagged: 'ਨਿਸ਼ਾਨਬੱਧ',
    filterInRange: 'ਆਮ ਸੀਮਾ ਵਿੱਚ',
    clinicalExplanation: 'ਡਾਕਟਰੀ ਵਿਆਖਿਆ',
    recommendedGuidance: 'ਸੁਝਾਈ ਗਈ ਸੇਧ',
    doctorQuestions: 'ਡਾਕਟਰ ਨੂੰ ਪੁੱਛਣ ਵਾਲੇ ਸਵਾਲ',
    estimatedCost: 'ਅੰਦਾਜ਼ਨ ਖਰਚਾ',
    reportAssistant: 'ਜੇਮਿਨੀ ਰਿਪੋਰਟ ਸਹਾਇਕ',
    send: 'ਭੇਜੋ',
    stop: 'ਰੋਕੋ',
    clearChat: 'ਸਾਫ਼ ਕਰੋ',
    copy: 'ਕਾਪੀ',
    copied: 'ਕਾਪੀ ਹੋ ਗਿਆ',
    disclaimer:
      'ਇਹ ਸਿਰਫ਼ ਸਿੱਖਿਆਦਾਇਕ ਜਾਣਕਾਰੀ ਹੈ। ਕਿਰਪਾ ਕਰਕੇ ਯੋਗ ਡਾਕਟਰ ਨਾਲ ਸਲਾਹ ਜ਼ਰੂਰ ਕਰੋ।',
    promptFlaggedBiomarker:
      'ਮੇਰਾ {name} ({value}) ਆਮ ਸੀਮਾ ({ref}) ਤੋਂ ਬਾਹਰ ਕਿਉਂ ਦਿਖਾਇਆ ਗਿਆ ਹੈ?',
    promptExplainBiomarker:
      'ਮੇਰੇ {name} ({value}) ਨਤੀਜੇ ਨੂੰ ਆਸਾਨ ਭਾਸ਼ਾ ਵਿੱਚ ਸਮਝਾਓ।',
    promptConnectBiomarkers:
      '{first} ਅਤੇ {second} ਦਾ {focus} ਨਾਲ ਕੀ ਸਬੰਧ ਹੈ?',
    promptPrimaryFocusMeaning:
      '"{focus}" ਦਾ ਮੇਰੀ ਰੋਜ਼ਾਨਾ ਸਿਹਤ ਲਈ ਕੀ ਮਤਲਬ ਹੈ?',
    promptDoctorFollowUp:
      'ਮੈਨੂੰ ਆਪਣੇ ਡਾਕਟਰ ਨਾਲ ਕਿਹੜੇ ਅਗਲੇ ਟੈਸਟਾਂ ਜਾਂ ਸਵਾਲਾਂ ਬਾਰੇ ਗੱਲ ਕਰਨੀ ਚਾਹੀਦੀ ਹੈ?',
    promptLifestyleSteps:
      '{score}/100 ਜੋਖਮ ਸਕੋਰ ਲਈ ਕਿਹੜੇ ਸੁਰੱਖਿਅਤ ਖੁਰਾਕ ਅਤੇ ਜੀਵਨਸ਼ੈਲੀ ਕਦਮ ਮਦਦਗਾਰ ਹਨ?',
  },
};

export function getUiLabels(code?: string | null): UiLabels {
  return UI_LABELS[resolveLanguageCode(code)];
}

export function formatUiPrompt(
  template: string,
  vars: Record<string, string | number>
): string {
  return template.replace(/\{(\w+)\}/g, (match, key) =>
    Object.prototype.hasOwnProperty.call(vars, key) ? String(vars[key]) : match
  );
}
