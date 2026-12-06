/**
 * gemini.service.js — Google Gemini API Service
 * Midiscanai Medical Intelligence Platform
 *
 * Centralized wrapper for all Google Gemini API calls.
 * Uses the official @google/generative-ai SDK with structured JSON gatekeeping,
 * multimodal Vision classification, and disambiguated HTTP 400 error handling.
 */

import {
  GoogleGenerativeAI,
  HarmCategory,
  HarmBlockThreshold,
  SchemaType
} from '@google/generative-ai';

export function getGeminiApiKey() {
  return process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '';
}

export function getGenAIClient() {
  return new GoogleGenerativeAI(getGeminiApiKey());
}

// Model name from environment variable with fallback
const MODEL_NAME = process.env.GEMINI_MODEL || 'gemini-2.5-flash';

// Safety settings — configured permissively for medical content
// Medical reports contain clinical language that default safety filters may block
export const SAFETY_SETTINGS = [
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

const GATEKEEPER_SCHEMA = {
  type: SchemaType.OBJECT,
  properties: {
    isValidMedicalReport: { type: SchemaType.BOOLEAN },
    detectedDocumentCategory: { type: SchemaType.STRING },
    confidence: { type: SchemaType.NUMBER },
    rejectionReason: { type: SchemaType.STRING },
    extractedClinicalText: { type: SchemaType.STRING }
  },
  required: ['isValidMedicalReport', 'detectedDocumentCategory', 'confidence', 'rejectionReason']
};

function serializeErrorDetails(err) {
  try {
    if (Array.isArray(err?.errorDetails)) {
      return JSON.stringify(err.errorDetails);
    }
    if (err?.errorDetails) {
      return String(err.errorDetails);
    }
  } catch (_) {}
  return '';
}

function isGeminiAuthError(err) {
  const msg = err?.message || '';
  const details = serializeErrorDetails(err);
  if (err?.status === 401 || err?.status === 403) {
    return true;
  }
  return (
    msg.includes('API_KEY_INVALID') ||
    msg.includes('API key not valid') ||
    msg.includes('API_KEY_SERVICE_BLOCKED') ||
    details.includes('API_KEY_INVALID') ||
    details.includes('API key not valid') ||
    details.includes('API_KEY_SERVICE_BLOCKED')
  );
}

function isGeminiQuotaError(err) {
  const msg = err?.message || '';
  return err?.status === 429 || msg.includes('RESOURCE_EXHAUSTED') || msg.toLowerCase().includes('quota');
}

function isGeminiInvalidImageError(err) {
  const msg = (err?.message || '').toLowerCase();
  const details = serializeErrorDetails(err).toLowerCase();
  const combined = `${msg} ${details}`;
  if (isGeminiAuthError(err)) return false;
  return (
    err?.status === 400 &&
    (combined.includes('image') ||
      combined.includes('invalid_argument') ||
      combined.includes('unable to process') ||
      combined.includes('could not decode') ||
      combined.includes('unsupported mime'))
  ) || (
    combined.includes('unable to process input image') ||
    combined.includes('invalid image')
  );
}

function parseJSONWithFallback(rawText) {
  try {
    return JSON.parse(rawText);
  } catch (_) {}

  const stripped = rawText
    .replace(/^```(?:json)?\s*/im, '')
    .replace(/\s*```\s*$/m, '')
    .trim();
  try {
    return JSON.parse(stripped);
  } catch (_) {}

  const jsonMatch = stripped.match(/\{[\s\S]*\}/);
  if (jsonMatch) {
    try {
      return JSON.parse(jsonMatch[0]);
    } catch (_) {}
  }

  throw new Error(`GEMINI_PARSE_FAILED: Could not parse Gemini response as JSON. Raw response preview: ${rawText.slice(0, 300)}`);
}

/**
 * Calls the Gemini API with a system prompt and user prompt.
 * Returns the raw text response from the model.
 * Includes 3-attempt retry logic for transient failures.
 *
 * @param {string} systemPrompt - The system instruction for the model
 * @param {string} userPrompt - The user message containing the medical report
 * @param {object} options - Optional config overrides
 * @param {number} options.maxOutputTokens - Max tokens (default 2048)
 * @param {number} options.temperature - Temperature (default 0.1 for medical accuracy)
 * @returns {Promise<string>} - Raw text response from Gemini
 */
export async function callGemini(systemPrompt, userPrompt, options = {}) {
  if (!validateApiKey()) {
    throw new Error('GEMINI_AUTH_ERROR: Google API key is not configured. Please check GOOGLE_API_KEY or GEMINI_API_KEY in .env.');
  }

  const maxOutputTokens = options.maxOutputTokens || 2048;
  const temperature = options.temperature ?? 0.1;

  const model = getGenAIClient().getGenerativeModel({
    model: MODEL_NAME,
    systemInstruction: systemPrompt,
    safetySettings: SAFETY_SETTINGS,
    generationConfig: {
      maxOutputTokens,
      temperature,
      responseMimeType: 'application/json'
    }
  });

  let lastError = null;

  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      console.log(`[GeminiService] Attempt ${attempt} — model: ${MODEL_NAME}`);

      const result = await model.generateContent(userPrompt);
      const response = result.response;

      if (!response || !response.candidates || response.candidates.length === 0) {
        throw new Error('GEMINI_BLOCKED: Response was blocked by safety filters or returned empty.');
      }

      const candidate = response.candidates[0];

      if (candidate.finishReason === 'SAFETY') {
        throw new Error('GEMINI_SAFETY_BLOCK: Content was blocked by Gemini safety filters. The medical report may contain flagged content.');
      }

      if (candidate.finishReason === 'RECITATION') {
        throw new Error('GEMINI_RECITATION: Response blocked due to recitation policy.');
      }

      const text = response.text();

      if (!text || text.trim().length === 0) {
        throw new Error('GEMINI_EMPTY: Gemini returned an empty response.');
      }

      console.log(`[GeminiService] Attempt ${attempt} succeeded — ${text.length} chars returned`);
      return text.trim();

    } catch (err) {
      lastError = err;

      if (isGeminiAuthError(err)) {
        throw new Error('GEMINI_AUTH_ERROR: Invalid Google API key. Please check your GOOGLE_API_KEY in the .env file. Get a valid key from https://aistudio.google.com/apikey');
      }

      if (isGeminiQuotaError(err)) {
        throw new Error('GEMINI_QUOTA_EXCEEDED: Google Gemini API quota exceeded. Please check your usage at https://aistudio.google.com or upgrade your plan.');
      }

      if (err.message?.startsWith('GEMINI_SAFETY_BLOCK:') || err.message?.startsWith('GEMINI_BLOCKED:')) {
        throw err;
      }

      if (err.status === 400) {
        throw new Error(`GEMINI_FAILED: Gemini rejected the request (HTTP 400): ${err.message || 'Bad request'}`);
      }

      if (attempt < 3) {
        const waitMs = attempt * 2000;
        console.warn(`[GeminiService] Attempt ${attempt} failed: ${err.message} — retrying in ${waitMs}ms`);
        await new Promise(r => setTimeout(r, waitMs));
      }
    }
  }

  throw new Error(`GEMINI_FAILED: Gemini API failed after 3 attempts. Last error: ${lastError?.message || 'Unknown error'}`);
}

/**
 * Calls Gemini and parses the response as JSON.
 * Handles JSON extraction from response text with multiple fallback strategies.
 *
 * @param {string} systemPrompt - System instruction
 * @param {string} userPrompt - User message
 * @param {object} options - Optional config overrides
 * @returns {Promise<object>} - Parsed JSON object from Gemini response
 */
export async function callGeminiJSON(systemPrompt, userPrompt, options = {}) {
  const rawText = await callGemini(systemPrompt, userPrompt, options);
  return parseJSONWithFallback(rawText);
}

/**
 * Stage 2 Gatekeeper: Classifies whether a scrubbed text document or image upload
 * is an authentic clinical/medical document using Gemini structured JSON output.
 *
 * @param {object} params
 * @param {Buffer} [params.imageBuffer] - Raw image bytes for Vision classification
 * @param {string} [params.mimeType] - Image MIME type
 * @param {string} [params.ocrText] - PII-scrubbed OCR text hint (never raw unredacted PII)
 * @param {string} [params.scrubbedText] - PII-scrubbed text for PDF/TXT classification
 * @returns {Promise<{
 *   isValidMedicalReport: boolean,
 *   detectedDocumentCategory: string,
 *   confidence: number,
 *   rejectionReason: string,
 *   extractedClinicalText: string
 * }>}
 */
export async function classifyMedicalDocument({ imageBuffer, mimeType, ocrText, scrubbedText }) {
  if (!validateApiKey()) {
    throw new Error('GEMINI_AUTH_ERROR: Google API key is not configured. Please check GOOGLE_API_KEY or GEMINI_API_KEY in .env.');
  }

  const isVision = Buffer.isBuffer(imageBuffer) && imageBuffer.length > 0;
  const systemInstruction = `You are a strict clinical document gatekeeper for MediScan AI.
Your sole responsibility is to determine whether an uploaded document or image is an AUTHENTIC medical/clinical document (laboratory blood/urine/pathology report, diagnostic imaging/radiology report, ECG/cardiac report, doctor's prescription, discharge summary, or clinical consultation note).

You MUST reject (isValidMedicalReport: false):
- Resumes, CVs, cover letters, job applications — EVEN IF the applicant is a doctor, nurse, pharmacist, or healthcare worker.
- Invoices, receipts, billing statements without clinical findings, commercial or pet shop inventories.
- Photos of animals, people, food, nature, selfies, objects, memes, blank screens, or screenshots of code/websites/chats.
- Generic non-clinical articles, textbooks, or vague documents with no real patient clinical measurements, prescriptions, or diagnostic findings.

When isValidMedicalReport is false:
- Set detectedDocumentCategory to a clear, specific category (e.g., "Professional Resume / Curriculum Vitae", "Cover Letter", "Invoice / Receipt", "Pet / Animal Photograph", "Non-Medical Photograph", "Blank or Unreadable Image", "Software / Technical Document").
- Set rejectionReason to 1-2 clear sentences explaining what the document actually is and why it cannot be analyzed as a medical report.
- Set extractedClinicalText to "".

When isValidMedicalReport is true:
- Set detectedDocumentCategory to the clinical document type (e.g., "Complete Blood Count (CBC) Report", "Blood Glucose / Diabetes Panel", "Prescription / Medication Order", "Radiology / X-Ray Report", "Clinical Consultation Note").
- Set rejectionReason to "".
- If an image is provided and readable clinical text is visible (especially if OCR hint is sparse or incomplete), transcribe the visible clinical measurements, reference ranges, medications, or findings into extractedClinicalText accurately without fabricating any values.`;

  const model = getGenAIClient().getGenerativeModel({
    model: MODEL_NAME,
    systemInstruction,
    safetySettings: SAFETY_SETTINGS,
    generationConfig: {
      maxOutputTokens: 1024,
      temperature: 0.1,
      responseMimeType: 'application/json',
      responseSchema: GATEKEEPER_SCHEMA
    }
  });

  let requestInput;
  if (isVision) {
    const normalizedMime = mimeType === 'image/jpg' ? 'image/jpeg' : (mimeType || 'image/png');
    const safeOcrHint = typeof ocrText === 'string' && ocrText.trim().length > 0
      ? `\n\nAuxiliary PII-redacted OCR text extracted from this image (may be noisy or empty):\n${ocrText.slice(0, 4000)}`
      : '\n\nAuxiliary OCR detected little or no readable text. Inspect the image pixels directly.';
    const prompt = `Inspect this uploaded image carefully and classify whether it is an authentic medical report, clinical lab test, prescription, or diagnostic imaging summary.${safeOcrHint}`;
    requestInput = [
      prompt,
      {
        inlineData: {
          data: imageBuffer.toString('base64'),
          mimeType: normalizedMime
        }
      }
    ];
  } else {
    const safeText = typeof scrubbedText === 'string' ? scrubbedText.slice(0, 12000) : '';
    requestInput = `Inspect this PII-redacted document text carefully and classify whether it is an authentic medical report, clinical lab test, prescription, or diagnostic summary.\n\nDocument text:\n${safeText}`;
  }

  let lastError = null;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      console.log(`[GeminiService][Gatekeeper] Attempt ${attempt} (${isVision ? 'vision' : 'text'}) — model: ${MODEL_NAME}`);
      const result = await model.generateContent(requestInput);
      const response = result.response;

      if (!response || !response.candidates || response.candidates.length === 0) {
        throw new Error('GEMINI_BLOCKED: Response was blocked by safety filters or returned empty.');
      }

      const candidate = response.candidates[0];
      if (candidate.finishReason === 'SAFETY') {
        throw new Error('GEMINI_SAFETY_BLOCK: Content was blocked by Gemini safety filters.');
      }
      if (candidate.finishReason === 'RECITATION') {
        throw new Error('GEMINI_RECITATION: Response blocked due to recitation policy.');
      }

      const rawText = response.text();
      if (!rawText || !rawText.trim()) {
        throw new Error('GEMINI_EMPTY: Gemini returned an empty gatekeeper response.');
      }

      const parsed = parseJSONWithFallback(rawText.trim());
      const rawConf = Number(parsed.confidence);
      const confidence = Number.isFinite(rawConf) ? Math.max(0, Math.min(1, rawConf)) : 0.9;
      const isValid = Boolean(parsed.isValidMedicalReport);
      const category = typeof parsed.detectedDocumentCategory === 'string' && parsed.detectedDocumentCategory.trim()
        ? parsed.detectedDocumentCategory.trim()
        : (isValid ? 'General Medical Report' : 'Non-Medical Document');
      const reason = typeof parsed.rejectionReason === 'string' && parsed.rejectionReason.trim()
        ? parsed.rejectionReason.trim()
        : (isValid ? '' : `This document was classified as ${category} rather than an authentic medical report.`);
      const extractedClinicalText = typeof parsed.extractedClinicalText === 'string'
        ? parsed.extractedClinicalText.trim()
        : '';

      return {
        isValidMedicalReport: isValid,
        detectedDocumentCategory: category,
        confidence,
        rejectionReason: isValid ? '' : reason,
        extractedClinicalText
      };
    } catch (err) {
      lastError = err;

      if (isGeminiAuthError(err)) {
        throw new Error('GEMINI_AUTH_ERROR: Invalid Google API key. Please check your GOOGLE_API_KEY in the .env file.');
      }
      if (isGeminiQuotaError(err)) {
        throw new Error('GEMINI_QUOTA_EXCEEDED: Google Gemini API quota exceeded. Please try again later.');
      }
      if (isVision && isGeminiInvalidImageError(err)) {
        console.warn(`[GeminiService][Gatekeeper] Vision rejected unreadable/corrupted image (HTTP 400): ${err.message}`);
        return {
          isValidMedicalReport: false,
          detectedDocumentCategory: 'Unreadable or Corrupted Image',
          confidence: 1.0,
          rejectionReason: 'The uploaded image file could not be decoded or processed as a valid medical document. Please upload a clear, uncorrupted PNG, JPG, or WEBP image.',
          extractedClinicalText: ''
        };
      }
      if (err.message?.startsWith('GEMINI_SAFETY_BLOCK:') || err.message?.startsWith('GEMINI_BLOCKED:')) {
        throw err;
      }
      if (err.status === 400) {
        throw new Error(`GEMINI_FAILED: Gemini gatekeeper rejected the request (HTTP 400): ${err.message || 'Bad request'}`);
      }

      if (attempt < 3) {
        const waitMs = attempt * 1500;
        console.warn(`[GeminiService][Gatekeeper] Attempt ${attempt} failed: ${err.message} — retrying in ${waitMs}ms`);
        await new Promise(r => setTimeout(r, waitMs));
      }
    }
  }

  throw new Error(`GEMINI_FAILED: Gemini gatekeeper failed after 3 attempts. Last error: ${lastError?.message || 'Unknown error'}`);
}

/**
 * Returns the current Gemini model name being used.
 * Useful for logging and audit purposes.
 * @returns {string}
 */
export function getModelName() {
  return MODEL_NAME;
}

/**
 * Validates that the GOOGLE_API_KEY / GEMINI_API_KEY environment variable is set.
 * Call this at server startup to fail fast if the key is missing.
 * @returns {boolean}
 */
export function validateApiKey() {
  const key = getGeminiApiKey();
  if (!key || key === 'your_google_gemini_api_key_here' || key === 'your_google_api_key_from_aistudio') {
    console.error('[GeminiService] ✗ GEMINI_API_KEY / GOOGLE_API_KEY is not configured');
    console.error('[GeminiService] Get your API key from: https://aistudio.google.com/apikey');
    return false;
  }
  console.log(`[GeminiService] ✓ Gemini API key is configured — model: ${MODEL_NAME}`);
  return true;
}
