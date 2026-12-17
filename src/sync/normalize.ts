const STOPWORDS = new Set(
  (
    'a an the and or but if of to in on at by for with from as is are was were be been am ' +
    'i you he she it we they me him her us them my your his its our their this that these those ' +
    'do does did not no so up out just oh uh um ah hey yeah yes ok okay what who how why when where ' +
    'there here then than can will would could should have has had im youre its thats dont ' +
    'gonna wanna well like get got go'
  ).split(/\s+/),
);

/** Lowercase, drop sound tags ([music], (laughs), ♪ lyrics ♪), speaker labels and punctuation. */
export function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .replace(/♪[^♪]*♪?/g, ' ')
    .replace(/\[[^\]]*\]|\([^)]*\)|\*[^*]*\*/g, ' ')
    .replace(/^\s*-?\s*[a-z][a-z .']{0,20}:\s/gm, ' ') // "JOHN: hello"
    .replace(/['’`]/g, '') // don't -> dont (whisper and subs agree after this)
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function tokenize(text: string): string[] {
  const n = normalizeText(text);
  return n ? n.split(' ') : [];
}

export function isContentWord(token: string): boolean {
  return token.length >= 2 && !STOPWORDS.has(token);
}
