import type { TSub } from "@src/models/types";

// Lines are translated about two minutes ahead of the playhead, in one request…
export const WINDOW_MS = 120_000;
// …once a line in the next 30 s has no translation yet, so the next window is ready before it's needed
export const LOOKAHEAD_MS = 30_000;
// Batch limits every translator accepts: DeepL takes 50 texts, Google about 5000 characters
export const MAX_BATCH_LINES = 50;
export const MAX_BATCH_CHARS = 4500;

type TWindowParams = {
  subs: TSub[];
  // Video time, ms
  time: number;
  // Translations by line text, and the lines being translated
  translations: Record<string, string>;
  pendings: Record<string, boolean>;
};

// Keep each source line separate through batching and caching. Reassemble only
// when every translation is available, including repeated lines in the same cue.
export const translationLines = (sub: TSub) => sub.lines ?? [sub.cleanedText];

export function translatedCue(sub: TSub, translations: Record<string, string>) {
  if (!sub.lines) return translations[sub.cleanedText];
  const lines = sub.lines.map((text) => translations[text]);
  return lines.includes(undefined) ? undefined : lines.join("\n");
}

function missing(text: string, { translations, pendings }: Pick<TWindowParams, "translations" | "pendings">) {
  return text.trim() !== "" && !(text in translations) && !pendings[text];
}

export function collectBatch(params: Omit<TWindowParams, "time">): string[] {
  const texts = new Set<string>();
  let chars = 0;
  for (const sub of params.subs) {
    for (const text of translationLines(sub)) {
      if (!missing(text, params) || texts.has(text)) continue;
      if (texts.size === MAX_BATCH_LINES || (texts.size > 0 && chars + text.length > MAX_BATCH_CHARS))
        return [...texts];
      texts.add(text);
      chars += text.length;
    }
  }
  return [...texts];
}

export function nextTranslationBatch(params: TWindowParams): string[] {
  const { subs, time } = params;
  const comingUp = subs.some(
    (sub) =>
      sub.end > time && sub.start < time + LOOKAHEAD_MS && translationLines(sub).some((text) => missing(text, params)),
  );
  if (!comingUp) return [];
  return collectBatch({ ...params, subs: subs.filter((sub) => sub.end > time && sub.start < time + WINDOW_MS) });
}
