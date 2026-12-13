import OpenAI from 'openai'
import { config } from '../config.js'
import { llm as log } from '../helpers/logger.js'

function nowKyiv() {
  return new Date().toLocaleString('uk-UA', { timeZone: 'Europe/Kyiv', hour12: false })
}

async function chat(prompt, model = config.openrouterModel) {
  if (!config.openrouterApiKey) throw new Error('Note search requires OPENROUTER_API_KEY.')
  const client = new OpenAI({
    baseURL: 'https://openrouter.ai/api/v1',
    apiKey: config.openrouterApiKey,
  })
  log.info({ model }, 'LLM search request')
  const res = await client.chat.completions.create({
    model, messages: [{ role: 'user', content: prompt }],
  })
  return res.choices[0].message.content
}

/** Extract source excerpts for the optional AI search command. */
export async function extractRelevantChunks({ question, notesContent }) {
  return chat(`You are a retrieval system. Given a user's question and their notes, extract ONLY the sections/lines that are relevant to answering the question.

Current date/time: ${nowKyiv()}

${notesContent}

User's question: "${question}"

Rules:
- Return only the relevant excerpts, each prefixed with its source filename (e.g. "from recipe_notes.md:").
- Copy text verbatim — do not paraphrase, reformat, or summarize.
- If nothing is relevant, respond with exactly: NO_RELEVANT_CONTENT
- Do not add any commentary or explanation — just the raw excerpts.`, config.retrievalModel)
}

/** Answer from retrieved excerpts. Capture and editing never call this module. */
export async function answerFromChunks({ question, chunks }) {
  return chat(`You are a personal note assistant. Answer the user's question using ONLY the excerpts from their notes provided below.

Current date/time: ${nowKyiv()}

${chunks}

User's question: "${question}"

Rules:
- Answer grounded in the provided excerpts only. Do not invent information.
- Use the same language as the question. If the user writes in Ukrainian, answer in Ukrainian.
- You may use Telegram-compatible Markdown: *bold*, _italic_, \`code\`. Avoid unsupported syntax like ## headers.
- Do not add preambles like "Based on your notes..." — answer the question directly.
- Reproduce the exact formatting from the source (e.g. if notes use "- [ ]" checkboxes, keep them as-is).
- Cite the source file when relevant (e.g. "recipe_notes.md").
- If the information is not in the excerpts, say so briefly.
- Be concise.`)
}
