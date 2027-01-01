import type { ShoppingLine } from './local-market'

type Ingredients = Record<string, number>
type MealPlan = {
  name: string
  aliases: string[]
  photo?: string
  vegetables: Ingredients
  greens: Ingredients
  pantry: string
  note: string
}

// Editable shopping plans for one home-style version, not quantities inferred from an article.
export const mealPlans: MealPlan[] = [
  {
    name: 'Garden sambar', aliases: ['sambar', 'sambhar', 'sambaar', 'vegetable sambar', 'mixed vegetable sambar', 'சாம்பார்', 'सांभर', 'సాంబారు'],
    photo: '/sambar.webp',
    vegetables: { Tomato: 60, Drumstick: 50, Brinjal: 50, Carrot: 40, Shallots: 25 },
    greens: { 'Curry leaves': 1, Coriander: 2 },
    pantry: 'Toor dal, tamarind, sambar powder and mustard seeds.',
    note: 'Cook the drumstick and carrot first. Add brinjal and tomato later so they hold their shape. Temper with curry leaves and finish with chopped coriander.',
  },
  {
    name: 'Tomato rice', aliases: ['thakkali sadam', 'தக்காளி சாதம்', 'टमाटर चावल'],
    photo: '/tomato-rice.webp',
    vegetables: { Tomato: 150, Onion: 50, Ginger: 5, 'Green chilli': 3 },
    greens: { Coriander: 5, 'Curry leaves': 1 },
    pantry: 'Cooked rice, oil, mustard seeds, turmeric and cashews.',
    note: 'Cook the tomatoes down to a thick paste before folding in cooled rice.',
  },
  {
    name: 'Kosambari', aliases: ['kosambri', 'kosumalli', 'ಕೋಸಂಬರಿ'],
    photo: '/kosambari.webp',
    vegetables: { Cucumber: 100, Carrot: 50, Lemon: 15, Coconut: 15 },
    greens: { Coriander: 5 },
    pantry: 'Soaked and drained split moong dal, mustard seeds and salt.',
    note: 'Dice the cucumber finely. Add salt and lemon right before serving so the salad stays crisp.',
  },
  {
    name: 'Palak paneer', aliases: ['पालक पनीर', 'பாலக் பன்னீர்', 'spinach paneer'],
    vegetables: { Onion: 25, Tomato: 30, Garlic: 3, Ginger: 3, 'Green chilli': 2 },
    greens: { Spinach: 100 },
    pantry: 'Paneer, cumin, garam masala and oil or ghee.',
    note: 'Blanch the spinach briefly, then blend it. Stir the purée into the cooked masala before adding paneer.',
  },
  {
    name: 'Avial', aliases: ['aviyal', 'அவியல்', 'അവിയൽ', 'अवियल'],
    vegetables: { 'Raw banana': 40, 'Ash gourd': 40, Carrot: 30, Drumstick: 35, Yam: 30, Coconut: 25, 'Green chilli': 2 },
    greens: { 'Curry leaves': 1 },
    pantry: 'Plain curd, cumin, coconut oil and salt.',
    note: 'Cut the vegetables into batons so they cook evenly. Add the curd off the heat.',
  },
  {
    name: 'Aloo gobi', aliases: ['aloo gobhi', 'आलू गोभी'],
    vegetables: { Potato: 110, Cauliflower: 130, Onion: 30, Tomato: 40, Ginger: 3 },
    greens: { Coriander: 3 },
    pantry: 'Cumin, turmeric, ground coriander and oil.',
    note: 'Cut the potato smaller than the cauliflower so both turn tender at the same time.',
  },
  {
    name: 'Vegetable biryani', aliases: ['veg biryani', 'vegetable biriyani', 'veg biriyani', 'வெஜ் பிரியாணி', 'वेज बिरयानी'],
    vegetables: { Onion: 60, Carrot: 40, 'Green beans': 30, Peas: 35, Potato: 50, Tomato: 40 },
    greens: { Mint: 5, Coriander: 5 },
    pantry: 'Basmati rice, curd, ginger-garlic paste and biryani spices.',
    note: 'Save some browned onions, mint and coriander for layering with the rice.',
  },
]

const normalize = (value: string) => value.normalize('NFC').toLowerCase()
  .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim()

export function findMealPlan(query: string) {
  const name = normalize(query).replace(/^(?:(?:how to make|recipe for|ingredients for)\s+)/, '')
    .replace(/\s+(?:recipe|ingredients)$/, '')
  return mealPlans.find((plan) => [plan.name, ...plan.aliases].some((alias) => normalize(alias) === name))
}

export function weighedLines(ingredients: Ingredients, servings: number): ShoppingLine[] {
  return Object.entries(ingredients).map(([name, grams]) => ({ name, amount: `${grams * servings} g`, done: false }))
}

export function isDishMatch(query: string, title: string, extract: string) {
  const name = normalize(query).replace(/^(?:how to make|recipe for|ingredients for)\s+/, '').replace(/\s+(?:recipe|ingredients)$/, '')
  if (!name || !` ${normalize(title)} `.includes(` ${name} `)) return false
  const lead = extract.replace(/\([^)]*\)/g, '').split(/(?<=[.!?।])\s/u)[0].slice(0, 360)
  if (/\b(?:sports equipment|protective equipment|cricket|disambiguation|may refer to|film|novel|television series)\b/i.test(lead)) return false
  return /\b(?:dish|stew|soup|salad|dessert|snack|flatbread|pancake|noodles|porridge|pastry|sandwich|dumpling|bread|curry|drink|condiment|food|sweet)\b/i.test(lead)
    || /உணவு|குழம்பு|சாதம்|వ్యంజనం|వంటకం|ಆಹಾರ|ಖಾದ್ಯ|വിഭവം|ഭക്ഷണം|व्यंजन|पकवान|मिठाई|খাবার|খাদ্য|વાનગી|ਭੋਜਨ/u.test(lead)
}
