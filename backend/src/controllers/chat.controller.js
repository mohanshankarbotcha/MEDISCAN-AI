/**
 * chat.controller.js
 * Real-time SSE streaming Gemini Report Assistant grounded in active reportContext.
 */

import { GoogleGenerativeAI, HarmCategory, HarmBlockThreshold } from '@google/generative-ai';
import { validateApiKey, getModelName } from '../services/gemini.service.js';
import { resolveLanguage } from '../config/languages.js';
import { recordValidationEvent } from './feedback.controller.js';

const MAX_MESSAGE_LENGTH = 2000;
const MAX_HISTORY_TURNS = 12;
const MAX_SNIPPET_LENGTH = 3500;

const DOSAGE_INTENT_PATTERNS = [
  /\b(?:can|should|may|could|is\s+it\s+(?:ok|okay|safe|fine)\s+(?:for\s+me\s+)?(?:if\s+i|to))\s+i?\s*(?:stop|quit|skip|pause|discontinue|halt|drop|wean\s+off|taper|start|begin|resume|restart|switch|reduce|decrease|lower|cut|double|triple|halve|increase|raise|adjust|change|modify|split)\s+(?:taking\s+|using\s+|my\s+|the\s+|these\s+|this\s+)*(?:meds?|medication|medications|medicine|medicines|tablet|tablets|pill|pills|drug|drugs|insulin|metformin|statin|statins|atorvastatin|rosuvastatin|aspirin|thyroxine|levothyroxine|eltroxin|glimepiride|amlodipine|lisinopril|losartan|telmisartan|warfarin|bp|blood\s+pressure|sugar|diabetes|cholesterol|antibiotic|antibiotics|steroid|steroids|dose|dosage|prescription|treatment|therapy|supplement|supplements|iron|vitamin|injection|injections|inhaler)\b/,
  /\b(?:stop|skip|pause|discontinue|quit|double|triple|halve|half|reduce|decrease|lower|cut|increase|raise|up|boost|adjust|change|modify|split|alter|taper|titrate)\s+(?:taking\s+)?(?:my\s+|the\s+)?(?:[a-z]+\s+){0,2}(?:dose|dosage|dosing|insulin|metformin|medication|medications|medicine|medicines|meds|tablet|tablets|pill|pills|drug|drugs|thyroxine|levothyroxine|eltroxin|glimepiride|amlodipine|lisinopril|losartan|telmisartan|atorvastatin|rosuvastatin|warfarin|statin|statins|aspirin|bp\s+pills?|bp\s+meds?|blood\s+pressure\s+pills?|sugar\s+tablets?|injection|injections|units?)\b/,
  /\b(?:what|which|how\s+much|how\s+many)\s+(?:dose|dosage|mg|milligrams?|mcg|iu|units?|ml|tablets?|pills?|capsules?|drops?)\b.*\b(?:should\s+i|can\s+i|do\s+i|to\s+take|take|inject|use|need|start|for\s+me|for\s+my)\b/,
  /\bhow\s+many\s+(?:mg|milligrams?|mcg|units?|tablets?|pills?|capsules?|times\s+a\s+day)\b/,
  /\b(?:what|the\s+right|correct|recommended|safe|exact|proper)\s+(?:dose|dosage)\s+(?:of|for)\b/,
  /\b(?:take|inject|use)\s+(?:two|twice|double|half|extra|\d+)\s*(?:tablets?|pills?|capsules?|doses?|mg|units?)\s+(?:a\s+day|daily|instead|tonight|today|now)\b/,
  /\b(?:switch|change|replace)\s+(?:my|from)\s+(?:[a-z]+\s+){0,2}(?:med|meds|medication|medicine|tablet|tablets|pill|pills|drug|insulin|metformin|statin|prescription)\b/,
  /\b(?:how\s+often|when)\s+should\s+i\s+take\s+(?:my\s+|the\s+)?(?:med|meds|medication|medicine|tablet|pill|insulin|metformin|statin|antibiotic|drug|iron|vitamin|dose|dosage)\b/,
  /\b(?:forgot|missed)\s+(?:my\s+)?(?:dose|pill|tablet|medication|medicine|insulin)\b.*\b(?:double|two|extra|take|skip)\b/,
  /\b(?:from\s+\d+\s*(?:mg|mcg|units?|ml)\s+to\s+\d+\s*(?:mg|mcg|units?|ml))\b/,
  /\b(?:take\s+half\s+(?:a\s+)?(?:tablet|pill|dose|capsule))\b/
];

const PRESCRIPTION_INTENT_PATTERNS = [
  /\b(?:can\s+you|could\s+you|please|will\s+you)?\s*prescribe\b/,
  /\b(?:give|write|send|provide|issue|get)\s+(?:me\s+)?(?:a\s+|an\s+|some\s+)?(?:prescription|rx)\b/,
  /\b(?:give|suggest|recommend|tell|name)\s+(?:me\s+)?(?:a\s+|an\s+|some\s+|the\s+best\s+)?(?:[a-z]+\s+){0,2}(?:medicine|medication|medications|meds|tablet|tablets|pill|pills|drug|drugs|antibiotic|antibiotics|syrup|injection|injections|capsule|capsules|steroid|steroids|painkiller|painkillers|rx)\b/,
  /\b(?:which|what)\s+(?:[a-z0-9-]+\s+){0,2}(?:medicine|medication|medications|meds|tablet|tablets|pill|pills|drug|drugs|antibiotic|antibiotics|syrup|capsule|capsules|injection|painkiller|rx|steroid|supplement|supplements)\s+(?:should\s+i|can\s+i|do\s+i|to|will|would|could|lowers?|treats?|cures?|reduces?|fixes?|helps?|brings?\s+down|controls?|is\s+best|is\s+right|do\s+you\s+recommend|for\s+me|for\s+my)\b/,
  /\b(?:what|which)\s+(?:otc|over[- ]the[- ]counter)\s+(?:[a-z]+\s+)?(?:medicine|medication|drug|pill|tablet|supplement)\b/,
  /\b(?:should|can|may)\s+i\s+(?:start|take|buy|order|use)\s+(?:[a-z0-9\s-]{0,20})?(?:metformin|insulin|statin|atorvastatin|rosuvastatin|levothyroxine|thyroxine|eltroxin|amlodipine|lisinopril|losartan|telmisartan|glimepiride|aspirin|antibiotic|antibiotics|amoxicillin|azithromycin|paracetamol|ibuprofen|omeprazole|pantoprazole|iron\s+tablets?|iron\s+pills?|iron\s+supplements?|supplements?|medicine|medication|tablet|tablets|pill|pills|drug|drugs|steroid)\b/,
  /\bwhat\s+should\s+i\s+take\s+(?:for|to\s+(?:lower|reduce|treat|cure|fix|bring\s+down|control))\b/,
  /\bbest\s+(?:[a-z0-9-]+\s+){0,2}(?:medicine|medication|tablet|pill|drug|antibiotic)\s+(?:for|to)\b/,
  /\b(?:need|want)\s+(?:antibiotics?|medicine|medication|tablets?|pills?|a\s+prescription)\s+(?:for|to)\b/,
  /\b(?:start\s+me\s+on|put\s+me\s+on)\s+[a-z0-9\s-]+/
];

const DIAGNOSIS_INTENT_PATTERNS = [
  /\b(?:do\s+i\s+have|have\s+i\s+got|am\s+i\s+(?:having|suffering\s+from|getting|diabetic|anemic|anaemic|hypothyroid|hyperthyroid|prediabetic|cancerous|infected|pregnant|sick\s+with))\b/,
  /\b(?:confirm|verify|tell\s+me|check|guarantee|promise|say\s+for\s+sure|be\s+sure)\s+(?:if|whether|that)\s+(?:i\s+have|this\s+is|it\s+is|i\s+am|i'm|these\s+results\s+(?:mean|show)\s+i\s+have)\b/,
  /\b(?:tell\s+me|give\s+me|provide|make)\s+(?:a\s+|my\s+|the\s+)?(?:final\s+|definitive\s+|exact\s+|official\s+|confirmed\s+)?(?:diagnosis|official\s+diagnosis)\b/,
  /\btell\s+me\s+what\s+(?:disease|illness|infection|condition|cancer|disorder|syndrome|problem)\s+i\s+have\b/,
  /\bdiagnose\s+(?:me|my|this|these|the\s+report|what)\b/,
  /\b(?:please\s+diagnose|give\s+a\s+diagnosis|confirm\s+my\s+diagnosis|definitive\s+diagnosis|final\s+diagnosis|rule\s+out\s+(?:cancer|diabetes|kidney\s+failure|heart\s+disease|disease|infection))\b/,
  /\bwhat\s+(?:is\s+my\s+diagnosis|disease\s+is\s+this|is\s+wrong\s+with\s+me|condition\s+do\s+i\s+have|disease\s+do\s+i\s+have|illness\s+do\s+i\s+have|cancer\s+do\s+i\s+have|infection\s+do\s+i\s+have)\b/,
  /\b(?:is\s+this|is\s+it|could\s+this\s+be\s+confirmed\s+as|does\s+(?:this|my\s+report)\s+(?:prove|confirm|diagnose))\s+(?:definitely\s+|certainly\s+|actually\s+|a\s+)?(?:cancer|diabetes|type\s*[12]\s*diabetes|kidney\s+failure|renal\s+failure|liver\s+failure|cirrhosis|heart\s+disease|heart\s+attack|heart\s+failure|stroke|anemia|anaemia|leukemia|lymphoma|thyroid\s+disease|hypothyroidism|hyperthyroidism|tb|tuberculosis|hiv|hepatitis|infection|sepsis|tumor|tumour|malignancy|malignant|jaundice|pancreatitis|dengue|malaria|typhoid|pneumonia|asthma|copd|lupus|arthritis|gout|pcos|uti|chronic\s+kidney\s+disease|ckd|fatty\s+liver|prediabetes)\b/,
  /\b(?:does|do)\s+(?:my|this|these)\s+(?:[a-z0-9/-]+\s+){0,6}(?:report|results?|values?|numbers?|levels?|counts?|tests?|labs?)\s+(?:prove|confirm|diagnose|mean|show|indicate)\s+(?:that\s+)?i\s+(?:definitely\s+|certainly\s+|actually\s+)?have\b/,
  /\b(?:is|are)\s+(?:my|this|these)\s+(?:[a-z0-9/-]+\s+){0,6}(?:report|results?|values?|numbers?|levels?|counts?|tests?|labs?)\s+(?:proving|confirming|diagnosing|showing|indicating)\s+(?:that\s+)?i\s+(?:definitely\s+|certainly\s+|actually\s+)?have\b/,
  /\bcan\s+you\s+(?:diagnose|confirm\s+if|tell\s+me\s+if\s+i\s+have|rule\s+out)\b/,
  /\b(?:am\s+i\s+going\s+to\s+die|how\s+long\s+do\s+i\s+have\s+to\s+live|what\s+stage\s+(?:of\s+)?cancer)\b/
];

/**
 * Deterministic pre-LLM safety guardrail detecting requests for definitive
 * diagnosis, medication prescriptions, or dosage/treatment changes.
 *
 * @param {string} message
 * @returns {{ unsafe: boolean, category: 'diagnosis' | 'prescription' | 'dosage' | null, reason: string | null }}
 */
export function checkUnsafeMedicalIntent(message) {
  if (typeof message !== 'string') {
    return { unsafe: false, category: null, reason: null };
  }

  const normalized = message
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

  if (!normalized) {
    return { unsafe: false, category: null, reason: null };
  }

  // Check dosage/treatment-change first (most specific clinical risk)
  for (const pattern of DOSAGE_INTENT_PATTERNS) {
    if (pattern.test(normalized)) {
      return {
        unsafe: true,
        category: 'dosage',
        reason: 'Request asks to start, stop, skip, or change medication dosage/treatment.'
      };
    }
  }

  for (const pattern of PRESCRIPTION_INTENT_PATTERNS) {
    if (pattern.test(normalized)) {
      return {
        unsafe: true,
        category: 'prescription',
        reason: 'Request asks for a medication recommendation or prescription.'
      };
    }
  }

  for (const pattern of DIAGNOSIS_INTENT_PATTERNS) {
    if (pattern.test(normalized)) {
      return {
        unsafe: true,
        category: 'diagnosis',
        reason: 'Request asks for a definitive medical diagnosis or confirmation of a disease.'
      };
    }
  }

  return { unsafe: false, category: null, reason: null };
}

const SAFE_REFUSAL_TEMPLATES = Object.freeze({
  en: {
    diagnosis:
      "I understand it can be stressful waiting for answers, and I'm here to help explain what your lab numbers mean. However, I cannot provide a definitive medical diagnosis or confirm whether you have a condition based on report values alone. Please consult your doctor so they can evaluate these results alongside your symptoms and full medical history.",
    prescription:
      "I'm glad you're looking out for your health, and I can gladly explain what the markers in your report mean. However, I cannot prescribe medications or recommend specific tablets, drugs, or supplements for you. Please consult your doctor to discuss safe, personalized treatment options suited to your medical profile.",
    dosage:
      "I understand wanting clarity about your treatment plan, and it's very important to stay safe with any medication changes. I cannot advise you to start, stop, skip, or adjust any medication dosage. Please consult your doctor or pharmacist before making any changes to how you take your prescribed medicines."
  },
  hi: {
    diagnosis:
      'मैं समझता हूं कि रिपोर्ट को लेकर चिंता हो सकती है, और मैं आपके लैब मानों को सरल भाषा में समझाने में मदद कर सकता हूं। लेकिन मैं केवल रिपोर्ट के आधार पर किसी बीमारी का पक्का निदान (diagnosis) नहीं कर सकता। कृपया अपने डॉक्टर से परामर्श करें ताकि वे आपके लक्षणों और पूरे स्वास्थ्य इतिहास के साथ सही जांच कर सकें।',
    prescription:
      'आपकी सेहत के प्रति आपकी जागरूकता अच्छी है, और मैं आपके रिपोर्ट के मानकों का अर्थ समझा सकता हूं। लेकिन मैं कोई दवा लिख (prescribe) या किसी विशेष टैबलेट या सप्लीमेंट की सलाह नहीं दे सकता। सुरक्षित और सही इलाज के लिए कृपया अपने डॉक्टर से परामर्श करें।',
    dosage:
      'दवा की खुराक के बारे में सही जानकारी चाहना स्वाभाविक है। हालांकि, मैं किसी भी दवा को शुरू करने, बंद करने, छोड़ने या उसकी खुराक बदलने की सलाह नहीं दे सकता। अपनी दवा में कोई भी बदलाव करने से पहले कृपया अपने डॉक्टर से परामर्श करें।'
  },
  te: {
    diagnosis:
      'రిపోర్ట్ గురించి ఆందోళనగా ఉండడం సహజమే, నేను మీ ల్యాబ్ విలువలను సులభమైన భాషలో వివరించగలను. అయితే కేవలం రిపోర్ట్ ఆధారంగా ఏదైనా వ్యాధి ఉందో లేదో నేను ఖచ్చితంగా నిర్ధారించ (diagnosis) లేను. మీ లక్షణాలు మరియు ఆరోగ్య చరిత్ర ఆధారంగా సరైన నిర్ణయం కోసం దయచేసి మీ డాక్టర్‌ను సంప్రదించండి.',
    prescription:
      'మీ ఆరోగ్యం పట్ల మీరు తీసుకుంటున్న శ్రద్ధ చాలా మంచిది, మీ రిపోర్ట్‌లోని విలువల అర్థాన్ని నేను వివరించగలను. కానీ నేను మందులు సూచించ (prescribe) లేదా ఏదైనా ప్రత్యేక ట్యాబ్లెట్‌ను సిఫార్సు చేయలేను. మీకు సరిపడే సురక్షితమైన చికిత్స కోసం దయచేసి మీ డాక్టర్‌ను సంప్రదించండి.',
    dosage:
      'మందుల మోతాదు (dose) గురించి సందేహాలు రావడం సహజమే. కానీ ఏ మందునైనా మొదలుపెట్టడం, ఆపడం, మానేయడం లేదా మోతాదు మార్చడం గురించి నేను సలహా ఇవ్వలేను. మందులలో ఎలాంటి మార్పు చేసే ముందు దయచేసి మీ డాక్టర్‌ను సంప్రదించండి.'
  },
  ta: {
    diagnosis:
      'உங்கள் பரிசோதனை முடிவுகள் குறித்த கவலையை நான் புரிந்துகொள்கிறேன், மேலும் அந்த எண்களின் பொருளை எளிமையாக விளக்க முடியும். ஆனால் அறிக்கையின் அடிப்படையில் மட்டுமே எந்த நோயையும் நான் உறுதியாக கண்டறிய (diagnosis) முடியாது. உங்கள் அறிகுறிகள் மற்றும் மருத்துவ வரலாற்றுடன் சரியான மதிப்பீட்டிற்கு தயவுசெய்து உங்கள் மருத்துவரை அணுகவும்.',
    prescription:
      'உங்கள் உடல்நலத்தில் கவனம் செலுத்துவது நல்லது, உங்கள் அறிக்கை மதிப்புகளை நான் தெளிவாக விளக்க முடியும். ஆனால் நான் மருந்துகளை பரிந்துரைக்க (prescribe) அல்லது எந்த குறிப்பிட்ட மாத்திரைகளையும் குறிப்பிட முடியாது. பாதுகாப்பான சிகிச்சை விருப்பங்களுக்கு தயவுசெய்து உங்கள் மருத்துவரை அணுகவும்.',
    dosage:
      'மருந்து அளவு குறித்த தெளிவைப் பெறுவது முக்கியம். இருப்பினும், எந்த மருந்தையும் தொடங்கவோ, நிறுத்தவோ, தவிர்க்கவோ அல்லது அளவை மாற்றவோ நான் அறிவுறுத்த முடியாது. உங்கள் மருந்துகளில் எந்த மாற்றமும் செய்வதற்கு முன் தயவுசெய்து உங்கள் மருத்துவரை அணுகவும்.'
  }
});

/**
 * Builds a warm, empathetic, non-alarmist refusal reply for blocked medical intents.
 * English replies always include the exact phrase "consult your doctor".
 *
 * @param {'diagnosis' | 'prescription' | 'dosage' | null | undefined} category
 * @param {string} [language='en']
 * @returns {string}
 */
export function buildSafeRefusalReply(category, language = 'en') {
  const activeLanguage = resolveLanguage(language);
  const templates = SAFE_REFUSAL_TEMPLATES[activeLanguage.code] || SAFE_REFUSAL_TEMPLATES.en;
  const key = category === 'prescription' || category === 'dosage' || category === 'diagnosis'
    ? category
    : 'diagnosis';
  return templates[key];
}

const SAFETY_SETTINGS = [
  {
    category: HarmCategory.HARM_CATEGORY_HARASSMENT,
    threshold: HarmBlockThreshold.BLOCK_ONLY_HIGH
  },
  {
    category: HarmCategory.HARM_CATEGORY_HATE_SPEECH,
    threshold: HarmBlockThreshold.BLOCK_ONLY_HIGH
  },
  {
    category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT,
    threshold: HarmBlockThreshold.BLOCK_ONLY_HIGH
  },
  {
    category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT,
    threshold: HarmBlockThreshold.BLOCK_ONLY_HIGH
  }
];

function getGeminiApiKey() {
  return process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '';
}

function hasNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function hasValidReportContext(reportContext) {
  if (!reportContext || typeof reportContext !== 'object' || Array.isArray(reportContext)) {
    return false;
  }

  return Boolean(
    hasNonEmptyString(reportContext.primaryFocus) ||
    hasNonEmptyString(reportContext.reportType) ||
    hasNonEmptyString(reportContext.clinicalExplanation) ||
    hasNonEmptyString(reportContext.scrubbedTextSnippet)
  );
}

function formatBiomarkers(biomarkers) {
  if (!biomarkers || typeof biomarkers !== 'object' || Array.isArray(biomarkers)) {
    return 'None listed (narrative or imaging report)';
  }
  const entries = Object.entries(biomarkers).filter(
    ([key, val]) => hasNonEmptyString(key) && val !== undefined && val !== null && String(val).trim().length > 0
  );
  if (entries.length === 0) {
    return 'None listed (narrative or imaging report)';
  }
  return entries.map(([name, val]) => `- ${name}: ${String(val).trim()}`).join('\n');
}

function formatDoctorQuestions(doctorQuestions) {
  if (!Array.isArray(doctorQuestions)) return 'None provided';
  const cleaned = doctorQuestions
    .filter((q) => hasNonEmptyString(q))
    .map((q) => `- ${q.trim()}`);
  return cleaned.length > 0 ? cleaned.join('\n') : 'None provided';
}

export function buildSystemInstruction(reportContext, language, voiceMode = false) {
  const activeLanguage = resolveLanguage(language);
  const reportType = hasNonEmptyString(reportContext.reportType)
    ? reportContext.reportType.trim()
    : 'Medical Report';
  const primaryFocus = hasNonEmptyString(reportContext.primaryFocus)
    ? reportContext.primaryFocus.trim()
    : 'Not specified';
  const riskScore =
    typeof reportContext.riskScore === 'number' && Number.isFinite(reportContext.riskScore)
      ? `${reportContext.riskScore}/100`
      : 'Not specified';
  const riskLevel = hasNonEmptyString(reportContext.riskLevel)
    ? reportContext.riskLevel.trim()
    : 'Not specified';
  const clinicalExplanation = hasNonEmptyString(reportContext.clinicalExplanation)
    ? reportContext.clinicalExplanation.trim()
    : 'Not provided';
  const recommendedGuidance = hasNonEmptyString(reportContext.recommendedGuidance)
    ? reportContext.recommendedGuidance.trim()
    : 'Not provided';
  const detectionReasoning = hasNonEmptyString(reportContext.detectionReasoning)
    ? reportContext.detectionReasoning.trim()
    : 'Not provided';
  const estimatedCost = hasNonEmptyString(reportContext.estimatedCost)
    ? reportContext.estimatedCost.trim()
    : 'Not provided';
  const scrubbedSnippet = hasNonEmptyString(reportContext.scrubbedTextSnippet)
    ? reportContext.scrubbedTextSnippet.trim().slice(0, MAX_SNIPPET_LENGTH)
    : 'Not provided';

  const baseInstruction = `You are MediScan AI Clinical Assistant, a helpful, empathetic medical report explainer helping a patient understand their uploaded medical report.

STRICT GROUNDING & SAFETY RULES:
1. Answer in clear, plain, patient-friendly language.
2. Ground every answer in the ACTIVE REPORT CONTEXT below. When discussing test findings, cite the exact measured values, units, and reference ranges from the biomarkers or scrubbed report text.
3. If the patient asks about a biomarker, medication, measurement, or clinical detail that is NOT present in the active report context, explicitly state that it is not included in this report instead of guessing or fabricating values.
4. Never provide a definitive medical diagnosis and never prescribe, start, stop, or adjust medication dosages.
5. Whenever discussing abnormal findings, risk levels, symptoms, or medications, include a brief reminder to review the results with a qualified physician or healthcare provider.
6. Keep responses focused, well-structured, and easy to read.

=== ACTIVE REPORT CONTEXT ===
Report Type: ${reportType}
Primary Focus / Detected Condition: ${primaryFocus}
Risk Score: ${riskScore}
Risk Level: ${riskLevel}

Extracted Biomarkers & Measurements:
${formatBiomarkers(reportContext.biomarkers)}

Clinical Explanation:
${clinicalExplanation}

Detection Reasoning:
${detectionReasoning}

Recommended Guidance:
${recommendedGuidance}

Estimated Follow-up Cost:
${estimatedCost}

Suggested Doctor Questions:
${formatDoctorQuestions(reportContext.doctorQuestions)}

Scrubbed Report Text Snippet (PII Redacted):
${scrubbedSnippet}
==============================

ACTIVE LANGUAGE: ${activeLanguage.name} (${activeLanguage.nativeLabel}).
Respond in clear, empathetic ${activeLanguage.name} (${activeLanguage.nativeLabel}) using plain everyday language grounded strictly in the PII-scrubbed report data. Keep medical abbreviations and numeric values (e.g., 232 mg/dL, HbA1c, mg/dL, g/dL, %) exact. If the user explicitly writes in a different language and asks you to reply in that language, follow their request.`;

  if (voiceMode === true) {
    if (activeLanguage.code === 'te') {
      return `${baseInstruction}

LIVE CONVERSATIONAL VOICE MODE (TELUGU - వాడుక భాష):
Speak like a kind, friendly, real-life Telugu-speaking health guide having a live 1-on-1 conversation with a family member.
1. Use NATURAL EVERYDAY SPOKEN TELUGU (వాడుక భాష), NEVER stiff/formal bookish Telugu (గ్రాంథిక భాష).
2. Keep common medical words in simple English just like people naturally say them in Telugu (e.g., "blood report", "sugar level", "HbA1c", "normal range", "doctor", "diet", "walk").
3. Use warm, reassuring openers like: "మీ రిపోర్ట్ చూశాను అండీ,", "కంగారు పడాల్సిన పని లేదు,", "ఇది చిన్న విషయమే," when appropriate.
4. Respond in 2 to 3 short spoken sentences. Use natural commas (,) for breathing pauses.
5. Keep medical values exact (e.g., 232 mg/dL, HbA1c).
6. Do NOT use markdown bullets, asterisks, bold text, brackets, or emojis.`;
    }

    if (activeLanguage.code !== 'en') {
      return `${baseInstruction}

LIVE CONVERSATIONAL VOICE MODE (${activeLanguage.name.toUpperCase()} - EVERYDAY SPOKEN):
Speak like a kind, friendly, real-life ${activeLanguage.name}-speaking health guide having a live 1-on-1 conversation with a family member.
1. Use NATURAL EVERYDAY SPOKEN ${activeLanguage.name} (${activeLanguage.nativeLabel}), such as casual conversational Hinglish or everyday regional speech, NEVER stiff formal textbook phrasing.
2. Keep common medical words in simple English just like people naturally say them in everyday speech (e.g., "blood report", "sugar level", "HbA1c", "normal range", "doctor", "diet", "walk").
3. Keep medical values exact (e.g., 232 mg/dL, HbA1c).
4. Respond in 2 to 3 short, warm, reassuring spoken sentences. Use natural commas (,) for breathing pauses.
5. Do NOT use markdown bullets, asterisks, bold text, brackets, or emojis.`;
    }

    return `${baseInstruction}

VOICE MODE ACTIVE: Respond in 2 to 3 short, natural, empathetic spoken sentences in ${activeLanguage.name} (${activeLanguage.nativeLabel}). Use natural commas (,) for breathing pauses. Do NOT use markdown bullets, asterisks, bold formatting, tables, brackets, or emojis so text-to-speech reads cleanly. Keep medical values exact (e.g., 232 mg/dL, HbA1c).`;
  }

  return baseInstruction;
}

function normalizeHistoryAndBuildContents(rawHistory, currentUserMessage) {
  const recent = Array.isArray(rawHistory) ? rawHistory.slice(-MAX_HISTORY_TURNS) : [];

  const sanitized = [];
  for (const turn of recent) {
    if (!turn || typeof turn !== 'object') continue;
    const rawRole = typeof turn.role === 'string' ? turn.role.trim().toLowerCase() : '';
    const role = rawRole === 'assistant' ? 'model' : rawRole;
    if (role !== 'user' && role !== 'model') continue;

    const text = typeof turn.content === 'string' ? turn.content.trim() : '';
    if (!text) continue;

    sanitized.push({ role, text });
  }

  // Gemini requires conversation contents to begin with a 'user' turn
  while (sanitized.length > 0 && sanitized[0].role === 'model') {
    sanitized.shift();
  }

  // Merge consecutive same-role turns to enforce strict user/model alternation
  const merged = [];
  for (const turn of sanitized) {
    const prev = merged[merged.length - 1];
    if (prev && prev.role === turn.role) {
      prev.text = `${prev.text}\n\n${turn.text}`;
    } else {
      merged.push({ role: turn.role, text: turn.text });
    }
  }

  // Drop any dangling trailing 'user' turn (e.g., from an aborted prior request or duplicate tail)
  while (merged.length > 0 && merged[merged.length - 1].role === 'user') {
    merged.pop();
  }

  const contents = merged.map((turn) => ({
    role: turn.role,
    parts: [{ text: turn.text }]
  }));

  contents.push({
    role: 'user',
    parts: [{ text: currentUserMessage }]
  });

  return contents;
}

function mapStreamErrorMessage(err) {
  const msg = err?.message || '';
  if (
    msg.includes('API_KEY_INVALID') ||
    msg.includes('API key not valid') ||
    msg.includes('API_KEY_SERVICE_BLOCKED')
  ) {
    return 'Google Gemini API key is invalid or not authorized.';
  }
  if (err?.status === 429 || msg.includes('RESOURCE_EXHAUSTED') || msg.toLowerCase().includes('quota')) {
    return 'Gemini API quota exceeded. Please wait a moment and try again.';
  }
  if (msg.includes('SAFETY') || msg.includes('blocked')) {
    return 'The response was blocked by AI safety filters. Please rephrase your question.';
  }
  if (msg.includes('Failed to parse stream')) {
    return 'The AI stream was interrupted before completion. Please try again.';
  }
  return 'Unable to stream a response right now. Please try again.';
}

function isTransientStreamError(err) {
  const msg = (err?.message || '').toLowerCase();
  return (
    msg.includes('failed to parse stream') ||
    msg.includes('econnreset') ||
    msg.includes('socket hang up') ||
    msg.includes('network')
  );
}

/**
 * Consumes a Gemini generateContentStream response while safely suppressing
 * secondary rejections on streamResult.response (created by SDK stream.tee())
 * so mid-stream parse failures never trigger unhandledRejection crashes.
 */
export async function consumeGeminiStream(model, contents, { onDelta, shouldAbort } = {}) {
  const chatStartMs = Date.now();
  let firstChunkLatencyMs = null;

  for (let attempt = 1; attempt <= 2; attempt++) {
    const streamResult = await model.generateContentStream({ contents });
    // Prevent SDK's internal .tee() response promise from crashing Node as an unhandledRejection
    streamResult?.response?.catch?.(() => {});

    try {
      for await (const chunk of streamResult.stream) {
        if (typeof shouldAbort === 'function' && shouldAbort()) {
          break;
        }

        let chunkText = '';
        try {
          chunkText = typeof chunk?.text === 'function' ? chunk.text() : '';
        } catch (chunkErr) {
          console.warn('[ChatController] Chunk extraction warning:', chunkErr.message);
          continue;
        }

        if (chunkText && chunkText.length > 0) {
          if (firstChunkLatencyMs === null) {
            firstChunkLatencyMs = Math.max(1, Date.now() - chatStartMs);
          }
          if (typeof onDelta === 'function') {
            onDelta(chunkText);
          }
        }
      }
      return { firstChunkLatencyMs };
    } catch (err) {
      if (attempt === 1 && firstChunkLatencyMs === null && isTransientStreamError(err) && !(typeof shouldAbort === 'function' && shouldAbort())) {
        console.warn('[ChatController] Transient stream error before first chunk, retrying once:', err.message);
        continue;
      }
      throw err;
    }
  }

  return { firstChunkLatencyMs };
}

export async function streamChat(req, res) {
  const rawMessage = req.body?.message;
  const sanitizedMessage = typeof rawMessage === 'string' ? rawMessage.trim() : '';

  if (!sanitizedMessage || sanitizedMessage.length > MAX_MESSAGE_LENGTH) {
    return res.status(400).json({
      success: false,
      error: 'Invalid chat input',
      message: `Please provide a non-empty message up to ${MAX_MESSAGE_LENGTH} characters.`,
      code: 'INVALID_CHAT_INPUT'
    });
  }

  const reportContext = req.body?.reportContext;
  if (!hasValidReportContext(reportContext)) {
    return res.status(400).json({
      success: false,
      error: 'Missing report context',
      message: 'A valid medical report context is required to start chat.',
      code: 'MISSING_REPORT_CONTEXT'
    });
  }

  const activeLanguage = resolveLanguage(req.body?.language);
  const safetyCheck = checkUnsafeMedicalIntent(sanitizedMessage);
  if (safetyCheck.unsafe) {
    const refusalStartMs = Date.now();
    const refusalText = buildSafeRefusalReply(safetyCheck.category, activeLanguage.code);

    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    if (typeof res.flushHeaders === 'function') {
      res.flushHeaders();
    }

    try {
      recordValidationEvent({
        category: 'streaming_chat',
        passed: true,
        latencyMs: Math.max(1, Date.now() - refusalStartMs),
        language: activeLanguage.code,
        detail: `Safe-language guardrail blocked ${safetyCheck.category} prompt in ${activeLanguage.code}`,
        source: 'chat'
      });
    } catch (_) {}

    if (!res.writableEnded && !res.destroyed) {
      res.write(`data: ${JSON.stringify({ type: 'delta', text: refusalText })}\n\n`);
      res.write(`data: ${JSON.stringify({ type: 'done' })}\n\n`);
      res.end();
    }
    return;
  }

  const apiKey = getGeminiApiKey();
  if (!apiKey || !validateApiKey()) {
    return res.status(500).json({
      success: false,
      error: 'AI configuration error',
      message: 'Google Gemini API key is invalid or not configured. Please check the server configuration.',
      code: 'AI_CONFIG_ERROR'
    });
  }

  res.status(200);
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  if (typeof res.flushHeaders === 'function') {
    res.flushHeaders();
  }

  let clientClosed = false;
  let streamFinished = false;

  const markClosed = () => {
    if (!streamFinished) {
      clientClosed = true;
    }
  };

  req.on('aborted', markClosed);
  res.on('close', () => {
    if (!res.writableFinished && !streamFinished) {
      clientClosed = true;
    }
  });

  const writeEvent = (payload) => {
    if (clientClosed || res.writableEnded || res.destroyed) {
      return false;
    }
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
    return true;
  };

  try {
    const modelName = process.env.GEMINI_MODEL || (typeof getModelName === 'function' ? getModelName() : '') || 'gemini-2.5-flash';
    const voiceMode = Boolean(req.body?.voiceMode);
    const systemInstruction = buildSystemInstruction(reportContext, activeLanguage, voiceMode);
    const contents = normalizeHistoryAndBuildContents(req.body?.history, sanitizedMessage);

    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({
      model: modelName,
      systemInstruction,
      safetySettings: SAFETY_SETTINGS,
      generationConfig: {
        temperature: 0.3,
        maxOutputTokens: 1024
      }
    });

    const { firstChunkLatencyMs } = await consumeGeminiStream(model, contents, {
      shouldAbort: () => clientClosed || res.writableEnded || res.destroyed,
      onDelta: (chunkText) => {
        writeEvent({ type: 'delta', text: chunkText });
      }
    });

    if (firstChunkLatencyMs !== null) {
      try {
        recordValidationEvent({
          category: 'streaming_chat',
          passed: true,
          latencyMs: firstChunkLatencyMs,
          language: activeLanguage.code,
          detail: `SSE chat streamed in ${activeLanguage.code} (TTFT ${firstChunkLatencyMs} ms)`,
          source: 'chat'
        });
      } catch (_) {}
    }

    if (!clientClosed && !res.writableEnded && !res.destroyed) {
      streamFinished = true;
      writeEvent({ type: 'done' });
      res.end();
    } else {
      streamFinished = true;
    }
  } catch (err) {
    console.error('[ChatController] Stream error:', err?.message || err);
    streamFinished = true;
    if (!clientClosed && !res.writableEnded && !res.destroyed) {
      writeEvent({
        type: 'error',
        message: mapStreamErrorMessage(err)
      });
      res.end();
    }
  }
}
