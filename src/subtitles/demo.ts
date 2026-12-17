import { languageName } from './languages';

/**
 * A short original script so the viewer can be tried without downloading anything. It exists in the
 * common languages, so the demo pairs the language being learned with the user's own language.
 */
const TIMES: [number, number][] = [
  [2.0, 5.0],
  [5.5, 9.5],
  [10.0, 14.0],
  [14.5, 18.5],
  [19.0, 23.0],
  [23.5, 27.5],
  [28.0, 32.0],
  [32.5, 37.0],
  [37.5, 42.0],
  [42.5, 46.5],
  [47.0, 51.0],
  [51.5, 55.5],
  [56.0, 60.0],
];

/** Line 5 (index 4) is wholly italic in every language, to show off-screen voices. */
export const DEMO_SCRIPTS: Record<string, string[]> = {
  en: [
    'Welcome to PureSubs.',
    'On top is the language\nyou’re learning.',
    'Below, smaller,\nis the translation.',
    'Tap “文A” to hide it\nand test yourself.',
    '<i>Off-screen voices\nare shown in italics.</i>',
    'Press and hold a line\nto save it.',
    'Your saved phrases\nare in the Library.',
    'Missed something?\nRecent lines shows the last ones.',
    'Out of sync? Tap what came first:\nthe voice or the subtitle.',
    'In the full app, “Sync”\nlistens to the film for a few seconds…',
    '…and jumps to exactly\nwhere it is.',
    'The screen stays on\nwhile you watch.',
    'Enjoy the movie!',
  ],
  es: [
    'Bienvenido a PureSubs.',
    'Arriba ves el idioma\nque estás aprendiendo.',
    'Debajo, más pequeña,\nestá la traducción.',
    'Toca «文A» para ocultarla\ny ponerte a prueba.',
    '<i>Las voces de fuera de escena\nsalen en cursiva.</i>',
    'Mantén pulsada una frase\npara guardarla.',
    'Tus frases guardadas\nestán en la Biblioteca.',
    '¿Te has perdido algo?\nEl historial muestra las últimas frases.',
    '¿Desincronizado? Toca lo que llegó primero:\nla voz o el subtítulo.',
    'En la app completa, «Sincronizar»\nescucha la película unos segundos…',
    '…y salta justo al momento\nen el que está.',
    'La pantalla se queda encendida\nmientras miras.',
    '¡Disfruta de la película!',
  ],
  fr: [
    'Bienvenue sur PureSubs.',
    'En haut, la langue\nque tu apprends.',
    'En dessous, en plus petit,\nla traduction.',
    'Touche « 文A » pour la masquer\net te mettre à l’épreuve.',
    '<i>Les voix hors champ\nsont en italique.</i>',
    'Maintiens une ligne appuyée\npour l’enregistrer.',
    'Tes phrases enregistrées\nsont dans la Bibliothèque.',
    'Tu as raté quelque chose ?\nL’historique montre les dernières lignes.',
    'Pas synchro ? Touche ce qui est arrivé en premier :\nla voix ou le sous-titre.',
    'Dans l’app complète, « Sync »\nécoute le film quelques secondes…',
    '…et saute exactement\nau bon moment.',
    'L’écran reste allumé\npendant que tu regardes.',
    'Bon film !',
  ],
  de: [
    'Willkommen bei PureSubs.',
    'Oben steht die Sprache,\ndie du lernst.',
    'Darunter, kleiner,\nsteht die Übersetzung.',
    'Tippe auf „文A“, um sie auszublenden\nund dich selbst zu testen.',
    '<i>Stimmen aus dem Off\nerscheinen kursiv.</i>',
    'Halte eine Zeile gedrückt,\num sie zu speichern.',
    'Deine gespeicherten Sätze\nfindest du in der Bibliothek.',
    'Etwas verpasst?\nDer Verlauf zeigt die letzten Zeilen.',
    'Nicht synchron? Tippe, was zuerst kam:\ndie Stimme oder der Untertitel.',
    'In der vollständigen App hört „Sync“\nein paar Sekunden lang zu…',
    '…und springt genau an die Stelle,\nan der der Film gerade ist.',
    'Der Bildschirm bleibt an,\nwährend du schaust.',
    'Viel Spaß mit dem Film!',
  ],
  it: [
    'Benvenuto su PureSubs.',
    'In alto c’è la lingua\nche stai imparando.',
    'Sotto, più piccola,\nc’è la traduzione.',
    'Tocca «文A» per nasconderla\ne metterti alla prova.',
    '<i>Le voci fuori campo\nsono in corsivo.</i>',
    'Tieni premuta una riga\nper salvarla.',
    'Le frasi salvate\nsono nella Libreria.',
    'Ti sei perso qualcosa?\nLa cronologia mostra le ultime righe.',
    'Fuori sincrono? Tocca cosa è arrivato prima:\nla voce o il sottotitolo.',
    'Nell’app completa, «Sync»\nascolta il film per qualche secondo…',
    '…e salta esattamente\nal punto giusto.',
    'Lo schermo resta acceso\nmentre guardi.',
    'Buona visione!',
  ],
  'pt-br': [
    'Bem-vindo ao PureSubs.',
    'Em cima está o idioma\nque você está aprendendo.',
    'Embaixo, menor,\nestá a tradução.',
    'Toque em “文A” para escondê-la\ne se testar.',
    '<i>Vozes fora de cena\naparecem em itálico.</i>',
    'Mantenha uma linha pressionada\npara salvá-la.',
    'Suas frases salvas\nficam na Biblioteca.',
    'Perdeu alguma coisa?\nO histórico mostra as últimas linhas.',
    'Fora de sincronia? Toque no que veio primeiro:\na voz ou a legenda.',
    'No app completo, “Sync”\nescuta o filme por alguns segundos…',
    '…e pula exatamente\npara o ponto certo.',
    'A tela fica ligada\nenquanto você assiste.',
    'Bom filme!',
  ],
  ja: [
    'PureSubsへようこそ。',
    '上に表示されるのは\n学習中の言語です。',
    'その下の小さい文字が\n翻訳です。',
    '「文A」をタップすると翻訳を隠して\n自分を試せます。',
    '<i>画面外の声は\n斜体で表示されます。</i>',
    '行を長押しすると\n保存できます。',
    '保存したフレーズは\nライブラリにあります。',
    '見逃しましたか？\n履歴に最近の行が表示されます。',
    'ずれていたら、先に来た方をタップ：\n声か、字幕か。',
    'フル版のアプリでは「同期」が\n数秒間、映画の音声を聞き取り…',
    '…今の場面に\nぴったり合わせます。',
    '視聴中は画面が\n消えません。',
    '映画を楽しんでください！',
  ],
  ko: [
    'PureSubs에 오신 것을 환영합니다.',
    '위에는 배우고 있는\n언어가 나옵니다.',
    '아래에 작게\n번역이 나옵니다.',
    '‘文A’를 눌러 번역을 숨기고\n스스로 테스트해 보세요.',
    '<i>화면 밖 목소리는\n기울임꼴로 표시됩니다.</i>',
    '줄을 길게 누르면\n저장됩니다.',
    '저장한 문장은\n보관함에 있습니다.',
    '놓친 게 있나요?\n기록에서 최근 줄을 볼 수 있어요.',
    '싱크가 안 맞나요? 먼저 나온 쪽을 누르세요:\n목소리 또는 자막.',
    '정식 앱에서는 ‘동기화’가\n몇 초 동안 영화 소리를 듣고…',
    '…지금 장면으로\n정확히 이동합니다.',
    '보는 동안 화면이\n꺼지지 않습니다.',
    '즐거운 감상 되세요!',
  ],
  'zh-cn': [
    '欢迎使用 PureSubs。',
    '上面是你\n正在学习的语言。',
    '下面较小的字\n是翻译。',
    '点按“文A”可以隐藏翻译，\n测试一下自己。',
    '<i>画外音\n以斜体显示。</i>',
    '长按一行字幕\n即可保存。',
    '保存的句子\n在“资料库”里。',
    '错过了什么？\n历史记录会显示最近的字幕。',
    '不同步？点按先出现的那个：\n声音还是字幕。',
    '在完整版应用中，“同步”\n会听几秒钟电影声音……',
    '……然后准确跳到\n当前的位置。',
    '观看时\n屏幕会保持常亮。',
    '观影愉快！',
  ],
};

/** One example line per language, for previews in onboarding and the settings pages. */
export const SAMPLE_LINES: Record<string, string> = {
  en: 'Where were you last night?',
  es: '¿Dónde estabas anoche?',
  fr: 'Où étais-tu hier soir ?',
  de: 'Wo warst du gestern Abend?',
  it: 'Dov’eri ieri sera?',
  'pt-br': 'Onde você estava ontem à noite?',
  ja: '昨日の夜、どこにいたの？',
  ko: '어젯밤에 어디 있었어?',
  'zh-cn': '你昨晚去哪儿了？',
};

/** Languages the demo and samples exist in. */
export const DEMO_LANGUAGES = Object.keys(DEMO_SCRIPTS);

/** Closest language we have a script for: exact, then same base language ("pt-pt" → "pt-br"). */
function available(code: string): string | undefined {
  if (DEMO_SCRIPTS[code]) return code;
  const base = code.split('-')[0];
  return DEMO_LANGUAGES.find((c) => c.split('-')[0] === base);
}

/**
 * The pair of languages to show: the learner's languages when we have them. A learning language we
 * don't have falls back to English (or Spanish for English speakers); the translation falls back to
 * English, or is left out when it would repeat the learning language.
 */
export function demoLanguages(learning: string, native: string): { learning: string; native: string | null } {
  const nat = native ? available(native) : undefined;
  const learn = available(learning) ?? (nat === 'en' ? 'es' : 'en');
  let tr: string | null = nat ?? 'en';
  if (tr === learn) tr = native ? null : learn === 'en' ? 'es' : 'en';
  return { learning: learn, native: tr };
}

function ts(sec: number): string {
  const ms = Math.round(sec * 1000);
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  const s = Math.floor((ms % 60_000) / 1000);
  const r = ms % 1000;
  const p = (n: number, w = 2) => String(n).padStart(w, '0');
  return `${p(h)}:${p(m)}:${p(s)},${p(r, 3)}`;
}

export function demoSrt(code: string): string {
  const lines = DEMO_SCRIPTS[available(code) ?? 'en'];
  return TIMES.map(([a, b], i) => `${i + 1}\n${ts(a)} --> ${ts(b)}\n${lines[i]}\n`).join('\n');
}

/** Everything needed to add the demo to the library for this learner. */
export function demoFor(learning: string, native: string) {
  const pair = demoLanguages(learning, native);
  return {
    srt: demoSrt(pair.learning),
    meta: {
      id: 'demo',
      title: 'PureSubs demo',
      subtitle: `A one-minute tour · ${languageName(pair.learning)}${pair.native ? ` with ${languageName(pair.native)}` : ''}`,
      release: 'Built-in demo',
      language: pair.learning,
      source: 'demo' as const,
    },
    translation: pair.native
      ? { content: demoSrt(pair.native), language: pair.native, release: 'Built-in demo' }
      : undefined,
  };
}

/** Example line pair for previews, in the learner's languages where we have them. */
export function sampleLines(learning: string, native: string): { main: string; translation: string | null } {
  const pair = demoLanguages(learning, native);
  return { main: SAMPLE_LINES[pair.learning], translation: pair.native ? SAMPLE_LINES[pair.native] : null };
}
