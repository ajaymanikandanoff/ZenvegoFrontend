export const indiaLanguages = [
  ['en', 'English'], ['as', 'অসমীয়া'], ['bn', 'বাংলা'], ['brx', 'बड़ो'],
  ['doi', 'डोगरी'], ['gu', 'ગુજરાતી'], ['hi', 'हिन्दी'], ['kn', 'ಕನ್ನಡ'],
  ['ks', 'کٲشُر'], ['kok', 'कोंकणी'], ['mai', 'मैथिली'], ['ml', 'മലയാളം'],
  ['mni', 'ꯃꯤꯇꯩ ꯂꯣꯟ'], ['mr', 'मराठी'], ['ne', 'नेपाली'], ['or', 'ଓଡ଼ିଆ'],
  ['pa', 'ਪੰਜਾਬੀ'], ['sa', 'संस्कृतम्'], ['sat', 'ᱥᱟᱱᱛᱟᱲᱤ'], ['sd', 'سنڌي'],
  ['ta', 'தமிழ்'], ['te', 'తెలుగు'], ['ur', 'اردو'],
] as const

export type IndiaLanguage = (typeof indiaLanguages)[number][0]

const scripts: [RegExp, string, IndiaLanguage][] = [
  [/\p{Script=Tamil}/u, 'Tamil', 'ta'], [/\p{Script=Telugu}/u, 'Telugu', 'te'],
  [/\p{Script=Kannada}/u, 'Kannada', 'kn'], [/\p{Script=Malayalam}/u, 'Malayalam', 'ml'],
  [/\p{Script=Gujarati}/u, 'Gujarati', 'gu'], [/\p{Script=Gurmukhi}/u, 'Gurmukhi', 'pa'],
  [/\p{Script=Oriya}/u, 'Odia', 'or'], [/\p{Script=Ol_Chiki}/u, 'Ol Chiki', 'sat'],
  [/\p{Script=Meetei_Mayek}/u, 'Meitei Mayek', 'mni'],
  [/\p{Script=Bengali}/u, 'Bengali–Assamese script', 'bn'],
  [/\p{Script=Devanagari}/u, 'Devanagari', 'hi'],
  [/\p{Script=Arabic}/u, 'Arabic-derived script', 'ur'],
]

export function detectScript(text: string) {
  const match = scripts.find(([pattern]) => pattern.test(text))
  return match ? { name: match[1], edition: match[2] } : null
}

export function preferredSpeechLocale(preferred: IndiaLanguage | '') {
  return preferred ? `${preferred}-IN` : navigator.languages.find((tag) =>
    indiaLanguages.some(([code]) => code === tag.split('-')[0] && code !== 'en'),
  ) || (navigator.language?.startsWith('en') ? 'en-IN' : navigator.language) || 'en-IN'
}
