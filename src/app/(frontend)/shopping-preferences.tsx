'use client'

import { useState } from 'react'
import { indiaLanguages } from '@/lib/india-languages'
import type { IndiaLanguage } from '@/lib/india-languages'
import { fieldStyle, light } from './market-ui'

export type Preferences = {
  language: IndiaLanguage | ''
  household: number
  interests: string[]
}
const interests = ['Vegetables', 'Fruits', 'Herbs', 'Plants', 'Budget picks']

export function ShoppingPreferences({ value, save }: { value: Preferences; save: (next: Preferences) => void }) {
  const [draft, setDraft] = useState(value)
  const [saved, setSaved] = useState(false)
  return <form className="mt-6 space-y-4 rounded-2xl border border-forest/15 bg-white p-4" onSubmit={(e) => { e.preventDefault(); save(draft); setSaved(true) }}>
    <div>
      <h3 className="font-editorial text-2xl font-semibold">Shopping preferences</h3>
      <p className="mt-1 text-sm">Used for weekly basket suggestions, cart ideas and the browser’s voice starting language. Changes last for this visit only.</p>
    </div>
    <label className="block text-sm font-bold">Preferred language
      <select className={`${fieldStyle} mt-1`} value={draft.language} onChange={(e) => { setSaved(false); setDraft({ ...draft, language: e.target.value as Preferences['language'] }) }}>
        <option value="">Use device language</option>
        {indiaLanguages.map(([code, name]) => <option lang={code} value={code} key={code}>{name}</option>)}
      </select>
    </label>
    <label className="block text-sm font-bold">People you usually cook for
      <select className={`${fieldStyle} mt-1`} value={draft.household} onChange={(e) => { setSaved(false); setDraft({ ...draft, household: Number(e.target.value) }) }}>
        {Array.from({length: 12}, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
      </select>
    </label>
    <fieldset>
      <legend className="mb-2 text-sm font-bold">Show me more of</legend>
      <div className="flex flex-wrap gap-2">{interests.map((name) => <button key={name} type="button" className={`${light} ${draft.interests.includes(name) ? 'bg-leaf/20' : ''}`} aria-pressed={draft.interests.includes(name)} onClick={() => {
        setSaved(false)
        setDraft({ ...draft, interests: draft.interests.includes(name) ? draft.interests.filter((item) => item !== name) : [...draft.interests, name] })
      }}>{name}</button>)}</div>
    </fieldset>
    <button className={light}>Apply for this visit</button>
    {saved && <p className="text-sm font-bold text-teal" role="status">Preferences applied for this visit.</p>}
  </form>
}
