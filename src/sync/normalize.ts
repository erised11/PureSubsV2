// Turns subtitle text and Whisper output into comparable word tokens, in any language written with
// spaces. Accents are dropped for matching only ("über" = "uber"), since either side may lose them.

const STOPWORDS = new Set(
  (
    // English
    'a an the and or but if of to in on at by for with from as is are was were be been am ' +
    'i you he she it we they me him her us them my your his its our their this that these those ' +
    'do does did not no so up out just oh uh um ah hey yeah yes ok okay what who how why when where ' +
    'there here then than can will would could should have has had im youre its thats dont ' +
    'gonna wanna well like get got go ' +
    // German
    'der die das den dem des ein eine einen einem einer und oder aber ich du er sie es wir ihr mich dich ' +
    'mir dir ist bin bist sind war nicht nein ja zu im am um mit von auf fur aus so was wie wo da hier ' +
    'auch noch nur schon mal doch jetzt dann denn hab habe hat haben wird werden kann ' +
    // Spanish / Portuguese
    'el la los las un una unos unas y o pero de del al en que es eres soy son esta estas estoy ' +
    'yo tu te se me lo le les mi su por para con no si muy ya bien eso esto aqui ' +
    'o os as um uma e em do da dos das na no eu voce ele ela nao sim isso isto ' +
    // French
    'le les une des et ou mais je il elle nous vous ils elles ce cet cette du au aux est suis sont ' +
    'pas ne oui non qui quoi bien ca moi toi lui sur avec pour dans ' +
    // Italian
    'il lo gli una e ed sono sei io lei noi voi loro di da con per tra che non ma come ' +
    // Dutch
    'de het een en of maar ik jij hij zij wij jullie niet ja nee dat dit wat hoe waar met voor op ' +
    'aan van naar ben bent zijn'
  ).split(/\s+/),
);

/** Lowercase, drop sound tags ([music], (laughs), ♪ lyrics ♪), speaker labels, accents and punctuation. */
export function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .replace(/♪[^♪]*♪?/g, ' ')
    .replace(/\[[^\]]*\]|\([^)]*\)|\*[^*]*\*/g, ' ')
    .replace(/^\s*-?\s*\p{L}[\p{L} .']{0,20}:\s/gmu, ' ') // "JOHN: hello"
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .replace(/ß/g, 'ss')
    .replace(/['’`]/g, '') // don't -> dont (whisper and subs agree after this)
    .replace(/&/g, ' and ')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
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
