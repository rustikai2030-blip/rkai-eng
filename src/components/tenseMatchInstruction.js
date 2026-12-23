// src/components/tenseMatchInstruction.js

export const TENSE_MATCH_INSTRUCTION_TEXT =
  'Сопоставьте английские фразы русским по временам';

export function renderTenseMatchInstruction(escapeHtml) {
  const safeText = typeof escapeHtml === 'function'
    ? escapeHtml(TENSE_MATCH_INSTRUCTION_TEXT)
    : TENSE_MATCH_INSTRUCTION_TEXT;

  return `
    <p class="tense-match-instruction" role="note">
      ${safeText}
    </p>
  `;
}