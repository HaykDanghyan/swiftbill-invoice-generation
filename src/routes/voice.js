const express = require("express");
const multer = require("multer");
const { toFile } = require("openai");
const openai = require("../openaiClient");
const clients = require("../services/clients");
const {
  asyncHandler,
  HttpError,
  normalizePhone,
  isValidPhone,
  isValidEmail,
  normalizeCurrency,
} = require("../util");

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
});

const EXTRACTION_PROMPT = `You extract structured invoice details from a short voice message a business owner dictates about a client they want to bill.

Return ONLY a JSON object with these keys:
- "name": the client's full name (string, required)
- "phone": the client's phone number digits as spoken (string, required)
- "amount": the invoice amount as a number in the main currency unit, no currency symbol (number, required)
- "email": the client's email if mentioned, else "" (string, optional)
- "currency": "cad" or "usd" if clearly stated, else "cad"
- "description": a short description of the work/service if mentioned, else ""

Rules:
- If a field is not present, use "" for strings and null for amount.
- For phone, keep only the spoken digits (you may include a leading + if a country code is clearly stated).
- For amount, interpret things like "fifteen hundred" as 1500 and "two thousand five hundred" as 2500.
- Do not invent values that were not spoken.`;

async function transcribe(file) {
  const audio = await toFile(file.buffer, file.originalname || "audio.m4a", {
    type: file.mimetype || "audio/m4a",
  });
  const result = await openai.audio.transcriptions.create({
    file: audio,
    model: "whisper-1",
  });
  return (result.text || "").trim();
}

async function extractFields(transcript) {
  const completion = await openai.chat.completions.create({
    model: "gpt-4o-mini",
    temperature: 0,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: EXTRACTION_PROMPT },
      { role: "user", content: transcript },
    ],
  });
  const raw = completion.choices?.[0]?.message?.content || "{}";
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

async function processTranscript(transcript) {
  const text = String(transcript || "").trim();
  if (!text) {
    throw new HttpError(
      422,
      "Couldn't hear anything. Please try again and speak clearly."
    );
  }

  if (!openai) {
    throw new HttpError(
      503,
      "Voice features need OPENAI_API_KEY set in the server .env."
    );
  }

  const parsed = await extractFields(text);

  const name = String(parsed.name || "").trim();
  const phone = normalizePhone(parsed.phone || "");
  const amount = Number(parsed.amount);
  const email = String(parsed.email || "").trim();
  const currency = normalizeCurrency(parsed.currency);
  const description = String(parsed.description || "").trim();

  const missing = [];
  if (!name) missing.push("name");
  if (!phone || !isValidPhone(phone)) missing.push("phone number");
  if (!Number.isFinite(amount) || amount <= 0) missing.push("amount");

  if (missing.length) {
    throw new HttpError(
      422,
      `I couldn't get the ${missing.join(", ")} from that. Heard: "${text}"`
    );
  }

  const client = await clients.findOrCreate({
    name,
    phone,
    email: email && isValidEmail(email) ? email : "",
  });

  return {
    transcript: text,
    client,
    parsed: {
      name,
      phone,
      email: email && isValidEmail(email) ? email : "",
      amount,
      currency,
      description: description || "Services",
    },
  };
}

// POST /voice/parse-text  { "transcript": "..." }
// Used when the app transcribes on-device and sends the text directly.
router.post(
  "/parse-text",
  asyncHandler(async (req, res) => {
    const result = await processTranscript(req.body?.transcript);
    res.status(201).json(result);
  })
);

// POST /voice/parse  (multipart/form-data, field name: "audio")
router.post(
  "/parse",
  upload.single("audio"),
  asyncHandler(async (req, res) => {
    if (!openai) {
      throw new HttpError(
        503,
        "Voice features need OPENAI_API_KEY set in the server .env."
      );
    }
    if (!req.file) {
      throw new HttpError(400, "No audio uploaded (expected field 'audio').");
    }

    const transcript = await transcribe(req.file);
    const result = await processTranscript(transcript);
    res.status(201).json(result);
  })
);

module.exports = router;
