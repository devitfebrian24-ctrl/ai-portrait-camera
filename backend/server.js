import express from "express";
import cors from "cors";
import multer from "multer";
import dotenv from "dotenv";
import OpenAI, { toFile } from "openai";

dotenv.config();

const app = express();
const port = Number(process.env.PORT || 3000);
const apiKey = process.env.OPENAI_API_KEY;

if (!apiKey) {
  console.error("Missing OPENAI_API_KEY. Copy .env.example to .env and configure it.");
  process.exit(1);
}

const openai = new OpenAI({ apiKey });
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = ["image/jpeg", "image/png", "image/webp"];
    cb(allowed.includes(file.mimetype) ? null : new Error("Only JPG, PNG, and WEBP images are supported."),
       allowed.includes(file.mimetype));
  }
});

app.use(cors({ origin: process.env.CORS_ORIGIN || "*" }));
app.get("/health", (_req, res) => res.json({ ok: true, service: "AI Portrait Camera" }));

const PORTRAIT_PROMPT = `Edit this photo into an ultra-high-resolution professional full-frame portrait captured on a Sony A7R V with an 85mm f/1.2 GM prime lens, camera settings: 85mm, f/1.2, 1/1000s, ISO 100. Strictly preserve and lock the exact facial identity, facial features, expression, skin texture, body pose, clothing details, all foreground objects, and the exact original location and architectural/environmental layout without altering or adding any elements. Enhance optical realism with razor-sharp focus locked strictly on the subject's eyes and eyelashes, realistic micro-skin pores, and natural hair strands. Apply an authentic, ultra-shallow depth of field that smoothly melts the existing background into rich, creamy optical bokeh with soft circular bokeh highlights, while keeping the environment recognizable. Upgrade lighting to soft natural golden hour directional sunlight with gentle rim light on hair and shoulders, rich dynamic range, true-to-life natural skin tones, and subtle filmic color grading. Raw unedited photographic look, zero AI smoothing, no plastic skin.

CRITICAL PRESERVATION RULES: Treat the uploaded photograph as the source of truth. Do not redesign, beautify, reconstruct, age, de-age, or replace the person. Do not change face shape, eyes, nose, lips, jaw, ears, hairstyle, expression, body proportions, pose, clothing, accessories, objects, or scene layout. Do not invent background objects. If a requested lighting or blur effect conflicts with identity or scene preservation, prioritize preservation. Keep the original framing and composition.`;

app.post("/api/portrait", upload.single("photo"), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: "Missing photo file (field name: photo)." });

    const imageFile = await toFile(req.file.buffer, req.file.originalname || "portrait.jpg", {
      type: req.file.mimetype
    });

    const result = await openai.images.edit({
      model: "gpt-image-2.5-flare",
      image: imageFile,
      prompt: PORTRAIT_PROMPT,
      quality: "max",
      output_compression: 100,
      size: "auto",
      output_format: "jpeg"
    });

    const encoded = result.data?.[0]?.b64_json;
    if (!encoded) return res.status(502).json({ error: "AI did not return an image." });

    res.json({
      imageBase64: encoded,
      mimeType: "image/jpeg",
      revisedPrompt: result.data?.[0]?.revised_prompt || null
    });
  } catch (error) {
    console.error("Portrait edit failed:", error?.message || error);
    const status = error?.status && Number.isInteger(error.status) ? error.status : 500;
    res.status(status).json({ error: error?.message || "Portrait editing failed." });
  }
});

app.use((err, _req, res, _next) => {
  res.status(400).json({ error: err?.message || "Invalid upload." });
});

app.listen(port, "0.0.0.0", () => {
  console.log(`AI Portrait Camera backend running on http://0.0.0.0:${port}`);
});
