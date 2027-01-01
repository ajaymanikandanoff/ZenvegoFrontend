'use client'

import Image from 'next/image'
import { useEffect, useRef, useState } from 'react'
import { detectScript } from '@/lib/india-languages'
import type { ShoppingLine } from '@/lib/local-market'
import { findMealPlan, isDishMatch, weighedLines } from '@/lib/meal-plans'
import { Icon, fieldStyle, light, solid } from './market-ui'

const examples = ['Sambar', 'Palak paneer', 'Avial', 'Aloo gobi', 'Vegetable biryani']
const produce = ['Tomato', 'Onion', 'Spinach', 'Mustard greens', 'Potato', 'Carrot', 'Cucumber', 'Brinjal',
  'Cauliflower', 'Cabbage', 'Ginger', 'Garlic', 'Coriander', 'Coconut', 'Lemon', 'Peas', 'Green chilli', 'Okra', 'Yam', 'Drumstick']
const alternate: Record<string, string> = { Brinjal: 'eggplants?|aubergines?', 'Green chilli': 'green chil(?:l)?i(?:es)?', Potato: 'potato(?:es)?', Tomato: 'tomato(?:es)?' }
type Article = { pageid: number; title: string; extract: string; thumbnail?: { source: string }; index?: number }

function photoUrl(value?: string) {
  if (!value) return ''
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && ['upload.wikimedia.org', 'thumb.wikimedia.org'].includes(url.hostname) ? url.href : ''
  } catch { return '' }
}

export function DishDiscovery({ add, servings, setServings }: {
  add: (lines: ShoppingLine[]) => void
  servings: number
  setServings: (value: number) => void
}) {
  const [term, setTerm] = useState('')
  const [searched, setSearched] = useState('')
  const [edition, setEdition] = useState('en')
  const [results, setResults] = useState<Article[]>([])
  const [selected, setSelected] = useState(0)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [picks, setPicks] = useState<string[]>([])
  const [failed, setFailed] = useState('')
  const plan = findMealPlan(searched)
  const groups = plan ? [
    { name: 'Vegetables & produce', lines: weighedLines(plan.vegetables, servings) },
    { name: 'Greens & herbs', lines: weighedLines(plan.greens, servings) },
  ] : []
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => request.current?.abort(), [])

  function select(page: Article) {
    setSelected(page.pageid)
    const description = page.extract.split(/(?<=[.!?])\s+/u).slice(0, 2).join(' ')
    setPicks(produce.filter((name) => new RegExp(`\\b(?:${name}s?|${alternate[name] ?? name})\\b`, 'i').test(description)))
  }
  async function lookup(input: string) {
    const query = input.trim().slice(0, 90)
    if (!query) return
    request.current?.abort()
    setTerm(query); setSearched(query); setResults([]); setNotice(''); setFailed('')
    const local = findMealPlan(query)
    if (local?.photo) {
      setBusy(false)
      return
    }
    const controller = new AbortController()
    request.current = controller
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(9000)])
    const language = detectScript(query)?.edition ?? 'en'
    setBusy(!local)
    try {
      const params = new URLSearchParams({
        origin: '*', action: 'query', generator: 'search', gsrsearch: query, gsrnamespace: '0',
        gsrlimit: '8', prop: 'extracts|pageimages', exintro: '1', explaintext: '1', exlimit: '8',
        piprop: 'thumbnail', pithumbsize: '640', format: 'json', formatversion: '2',
      })
      const response = await fetch(`https://${language}.wikipedia.org/w/api.php?${params}`, { signal, credentials: 'omit' })
      if (!response.ok) throw new Error()
      const data = await response.json()
      if (data.error) throw new Error()
      const key = query.normalize('NFC').toLowerCase()
      const articles: Article[] = (data.query?.pages ?? []).filter((page: Article) =>
        typeof page.title === 'string' && typeof page.extract === 'string' && isDishMatch(local?.name ?? query, page.title, page.extract))
      articles.sort((a, b) => Number(b.title.normalize('NFC').toLowerCase() === key) - Number(a.title.normalize('NFC').toLowerCase() === key) || (a.index ?? 0) - (b.index ?? 0))
      if (controller.signal.aborted) return
      setEdition(language)
      setResults(articles)
      if (articles[0]) select(articles[0])
      else if (!local) setNotice('No matching food dish found. Try the full dish name, or choose a weighed plan above.')
    } catch {
      if (!controller.signal.aborted && !local) setNotice('Dish lookup couldn’t connect. The weighed plans above are still available.')
    } finally { if (!controller.signal.aborted) setBusy(false) }
  }

  const article = results.find((page) => page.pageid === selected)
  const image = plan?.photo ?? photoUrl(article?.thumbnail?.source)
  const source = article && `https://${edition}.wikipedia.org/?curid=${article.pageid}`
  const excerpt = article?.extract.trim() ?? ''
  const summary = excerpt.length > 550 ? `${excerpt.slice(0, 550).replace(/\s+\S*$/, '')}…` : excerpt
  return <div className="mt-4 rounded-3xl bg-cream p-4 text-forest sm:p-7">
    <p className="flex items-center gap-2 text-sm font-bold text-teal"><Icon name="bowl" size={18}/> From recipe to market</p>
    <h3 className="mt-2 font-editorial text-3xl font-semibold sm:text-4xl">Build a shopping list from a dish</h3>
    <p className="mt-2 max-w-xl text-sm leading-relaxed">Search for food dishes only. Choose a weighed plan for quantities, or look up another dish for ingredient ideas.</p>
    <form className="mt-4 flex flex-wrap gap-2" onSubmit={(event) => { event.preventDefault(); void lookup(term) }}>
      <input aria-label="Dish name" className={`${fieldStyle} min-w-0 flex-1 basis-40`} value={term} onChange={(event) => setTerm(event.target.value)} maxLength={90} placeholder="Try sambar or சாம்பார்" required />
      <button className={solid} disabled={!term.trim()}><Icon name="search" size={17}/>Find dish</button>
    </form>
    <div className="mt-2 flex flex-wrap gap-x-3">
      {examples.map((name) => <button key={name} type="button" onClick={() => void lookup(name)} className="min-h-11 text-sm font-bold text-teal underline underline-offset-4">{name}</button>)}
    </div>
    <p role="status" className={notice ? 'mt-3 rounded-xl bg-leaf/15 px-4 py-3 text-sm font-semibold' : 'text-sm'}>{busy ? 'Looking for a matching dish…' : notice}</p>
    {plan && <section aria-label={`${plan.name} weighed shopping plan`} className="mt-4 overflow-hidden rounded-2xl border border-forest/15 bg-white">
      <div className="grid md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <div className="relative grid min-h-44 place-content-center justify-items-center gap-2 overflow-hidden bg-teal p-4 text-center text-cream md:min-h-full">
          {image && failed !== image ? <Image src={image} alt={plan.name} fill sizes="(max-width: 768px) 100vw, 33vw" loading="eager" unoptimized onError={() => setFailed(image)} className="object-cover" /> : <><Icon name="bowl" size={38}/><span className="text-sm font-semibold">Home-style recipe</span></>}
        </div>
        <div className="min-w-0 space-y-4 p-4 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-sm font-bold text-teal">Weighed shopping plan</p>
              <h4 className="font-editorial text-3xl font-semibold">{plan.name}</h4>
            </div>
            <label className="flex min-h-11 items-center gap-2 text-sm font-bold">Servings
              <select className={`${fieldStyle} w-auto`} value={servings} onChange={(event) => setServings(Number(event.target.value))}>
                {Array.from({ length: 12 }, (_, index) => index + 1).map((count) => <option key={count}>{count}</option>)}
              </select>
            </label>
          </div>
          <p className="text-sm leading-relaxed">Estimated raw weights for this version. Check what you have before you shop.</p>
          <div aria-live="polite" className="grid gap-3 sm:grid-cols-2">
            {groups.map((group) => <div key={group.name} className="min-w-0 rounded-xl bg-cream p-3">
              <h5 className="mb-1 text-sm font-bold text-teal">{group.name}</h5>
              <ul className="divide-y divide-forest/10">{group.lines.map((line) => <li key={line.name} className="flex justify-between gap-2 py-1.5 text-sm">
                <span>{line.name}</span><strong className="shrink-0 tabular-nums">{line.amount}</strong>
              </li>)}</ul>
            </div>)}
          </div>
          <p className="text-sm"><strong>Check the pantry:</strong> {plan.pantry}</p>
          <p className="text-sm">{plan.note}</p>
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className={solid} onClick={() => add(groups.flatMap((group) => group.lines))}><Icon name="list" size={17}/>Add weighed produce to my list</button>
            {source && <a href={source} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-2 text-sm font-bold text-teal underline">About the dish &amp; photo <Icon name="upRight" size={15}/></a>}
          </div>
        </div>
      </div>
    </section>}
    {!plan && article && <div className="mt-4 space-y-4 border-t border-forest/15 pt-4">
      {results.length > 1 && <label className="block text-sm font-bold">Choose the matching article
        <select className={`${fieldStyle} mt-1`} value={selected} onChange={(e) => { const page = results.find((item) => item.pageid === Number(e.target.value)); if (page) select(page) }}>
          {results.map((page) => <option key={page.pageid} value={page.pageid}>{page.title}</option>)}
        </select>
      </label>}
      <div className="grid items-start gap-5 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className="relative grid aspect-[4/3] place-items-center overflow-hidden rounded-2xl bg-leaf/15 p-4 text-center text-teal">
          {image && failed !== image ? <Image src={image} alt={article.title} fill unoptimized loading="eager" sizes="(max-width: 768px) 90vw, 40vw" className="object-contain" onError={() => setFailed(image)}/> : <span className="flex items-center gap-2 text-sm font-bold"><Icon name="bowl"/>{image ? 'Photo couldn’t load' : 'No photo in this article'}</span>}
        </div>
        <div className="min-w-0 space-y-3">
          <h4 lang={edition} className="font-editorial text-2xl font-semibold wrap-anywhere">{article.title}</h4>
          <p lang={edition} className="text-sm leading-relaxed wrap-anywhere">{summary}</p>
          <a href={source} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-2 text-sm font-bold text-teal underline">Read on Wikipedia <Icon name="upRight" size={15}/></a>
          {picks.length > 0 && <div className="flex flex-wrap gap-2">{picks.map((name) => <span className="rounded-full bg-leaf/15 px-3 py-1 text-sm font-bold" key={name}>{name}</span>)}</div>}
          <p className="text-sm">{picks.length ? 'No weighed plan for this dish yet. Add these ideas and set quantities from your recipe.' : 'No weighed plan for this dish yet. Try a full recipe for ingredients and quantities.'}</p>
          {picks.length > 0 && <button className={light} onClick={() => add(picks.map((name) => ({ name, amount: '', done: false })))}>Add produce to my list</button>}
        </div>
      </div>
    </div>}
    {!plan && article && <a className="mt-2 inline-flex min-h-11 items-center gap-2 text-sm font-bold text-teal underline" href={`https://duckduckgo.com/?q=${encodeURIComponent(`${article.title} recipe ingredients`)}`} target="_blank" rel="noreferrer">Find a full recipe <Icon name="upRight" size={15}/></a>}
  </div>
}
