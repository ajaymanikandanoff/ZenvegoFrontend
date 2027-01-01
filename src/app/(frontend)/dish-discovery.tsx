'use client'

import Image from 'next/image'
import { useEffect, useRef, useState } from 'react'
import { detectScript } from '@/lib/india-languages'
import type { ShoppingLine } from '@/lib/local-market'
import { Icon, fieldStyle, light, solid } from './market-ui'

const examples = ['Palak paneer', 'Undhiyu', 'Avial', 'Litti chokha', 'Misal pav']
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

export function DishDiscovery({ add }: { add: (lines: ShoppingLine[]) => void }) {
  const [term, setTerm] = useState('')
  const [searched, setSearched] = useState('')
  const [edition, setEdition] = useState('en')
  const [results, setResults] = useState<Article[]>([])
  const [selected, setSelected] = useState(0)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [picks, setPicks] = useState<string[]>([])
  const [failed, setFailed] = useState('')
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => request.current?.abort(), [])

  function select(page: Article) {
    setSelected(page.pageid)
    setPicks(produce.filter((name) => new RegExp(`\\b(?:${name}s?|${alternate[name] ?? name})\\b`, 'i').test(page.extract)))
  }
  async function lookup(input: string) {
    const query = input.trim().slice(0, 90)
    if (!query) return
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(9000)])
    const language = detectScript(query)?.edition ?? 'en'
    setTerm(query); setSearched(query); setResults([]); setBusy(true); setNotice(''); setFailed('')
    try {
      const params = new URLSearchParams({
        origin: '*', action: 'query', generator: 'search', gsrsearch: query, gsrnamespace: '0',
        gsrlimit: '5', prop: 'extracts|pageimages', exintro: '1', explaintext: '1', exlimit: '5',
        piprop: 'thumbnail', pithumbsize: '700', format: 'json', formatversion: '2',
      })
      const response = await fetch(`https://${language}.wikipedia.org/w/api.php?${params}`, { signal, credentials: 'omit' })
      if (!response.ok) throw new Error()
      const data = await response.json()
      if (data.error) throw new Error()
      const key = query.normalize('NFC').toLowerCase()
      const articles: Article[] = (data.query?.pages ?? []).filter((page: Article) => typeof page.extract === 'string' && page.extract.trim())
      articles.sort((a, b) => Number(b.title.normalize('NFC').toLowerCase() === key) - Number(a.title.normalize('NFC').toLowerCase() === key) || (a.index ?? 0) - (b.index ?? 0))
      if (controller.signal.aborted) return
      setEdition(language)
      setResults(articles)
      if (articles[0]) select(articles[0])
      else setNotice('No article found. Try the dish’s alternate spelling or open a web search.')
    } catch {
      if (!controller.signal.aborted) setNotice('Wikipedia couldn’t be reached. Try again or open a web search.')
    } finally { if (!controller.signal.aborted) setBusy(false) }
  }

  const article = results.find((page) => page.pageid === selected)
  const image = photoUrl(article?.thumbnail?.source)
  const source = article && `https://${edition}.wikipedia.org/?curid=${article.pageid}`
  return <div className="mt-6 rounded-3xl bg-cream p-4 text-forest sm:p-6">
    <h3 className="font-editorial text-2xl font-semibold">Find any dish</h3>
    <p className="mt-1 text-sm">Search Wikipedia for a dish, its photo and produce mentioned in the article. This isn’t a measured recipe.</p>
    <form className="mt-4 flex flex-wrap gap-2" onSubmit={(event) => { event.preventDefault(); void lookup(term) }}>
      <input aria-label="Dish name" className={`${fieldStyle} flex-1 basis-40`} value={term} onChange={(event) => setTerm(event.target.value)} maxLength={90} placeholder="Try palak paneer or अवियल" required />
      <button className={solid} disabled={!term.trim()}><Icon name="search" size={17}/>Find dish</button>
    </form>
    <div className="mt-2 flex flex-wrap gap-x-3">
      {examples.map((name) => <button key={name} type="button" onClick={() => void lookup(name)} className="min-h-11 text-sm font-bold text-teal underline underline-offset-4">{name}</button>)}
    </div>
    <p role="status" className="text-sm">{busy ? 'Searching Wikipedia…' : notice}</p>
    {article && <div className="mt-4 space-y-4 border-t border-forest/15 pt-4">
      {results.length > 1 && <label className="block text-sm font-bold">Choose the matching article
        <select className={`${fieldStyle} mt-1`} value={selected} onChange={(e) => { const page = results.find((item) => item.pageid === Number(e.target.value)); if (page) select(page) }}>
          {results.map((page) => <option key={page.pageid} value={page.pageid}>{page.title}</option>)}
        </select>
      </label>}
      <div className="relative grid aspect-video place-items-center overflow-hidden rounded-2xl bg-leaf/15 text-teal">
        {image && failed !== image ? <Image src={image} alt={article.title} fill unoptimized sizes="(max-width: 768px) 90vw, 40vw" className="object-contain" onError={() => setFailed(image)}/> : <span className="flex items-center gap-2 text-sm font-bold"><Icon name="bowl"/>No source photo available</span>}
      </div>
      <h4 lang={edition} className="text-lg font-extrabold">{article.title}</h4>
      <p lang={edition} className="text-sm leading-relaxed wrap-anywhere">{article.extract.trim().slice(0, 550).replace(/\s+\S*$/, '')}…</p>
      <a href={source} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-2 text-sm font-bold text-teal underline">Wikipedia article &amp; photo credits <Icon name="upRight" size={15}/></a>
      {picks.length > 0 && <div className="flex flex-wrap gap-2">{picks.map((name) => <span className="rounded-full bg-leaf/15 px-3 py-1 text-sm font-bold" key={name}>{name}</span>)}</div>}
      <p className="text-sm">{picks.length ? 'These produce names appear in the article; confirm what your recipe needs.' : 'No produce names could be matched reliably. Check the source for ingredients.'}</p>
      {picks.length > 0 && <button className={light} onClick={() => add(picks.map((name) => ({ name, amount: '', done: false })))}>Add suggested produce to list</button>}
    </div>}
    {searched && !busy && <a className="mt-2 inline-flex min-h-11 items-center gap-2 text-sm font-bold text-teal underline" href={`https://duckduckgo.com/?q=${encodeURIComponent(`${searched} recipe ingredients`)}`} target="_blank" rel="noreferrer">Find full recipes on DuckDuckGo <Icon name="upRight" size={15}/></a>}
  </div>
}
