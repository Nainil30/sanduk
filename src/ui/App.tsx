import { useEffect } from 'react'
import { APP_NAME } from '../config/app.ts'
import { Check } from './Check.tsx'
import { Closet } from './Closet.tsx'
import { Guide } from './Guide.tsx'
import { useRoute } from './hooks.ts'
import { Packing } from './Packing.tsx'
import { PlanView } from './PlanView.tsx'
import { Settings } from './Settings.tsx'
import { Today } from './Today.tsx'
import { TripForm } from './TripForm.tsx'
import { Trips } from './Trips.tsx'
import { Work } from './Work.tsx'

const NAV = [['', 'Trips'], ['today', 'Today'], ['work', 'Work'], ['closet', 'Closet'], ['guide', 'Guide'], ['settings', 'Settings']] as const
export function App() {
  const [page = '', id = '', sub = ''] = useRoute()
  useEffect(() => { document.title = APP_NAME; void navigator.storage?.persist?.() }, [])
  const section = page === 'trip' ? (id === 'today' ? 'today' : '') : page === 'check' ? 'closet' : page
  return (
    <>
      <nav aria-label="Main" className="border-b border-line">
        <div className="mx-auto max-w-5xl px-4 flex flex-wrap items-center gap-x-3 sm:gap-x-5 py-2">
          <a href="#/" className="font-display text-xl mr-auto py-2">{APP_NAME}</a>
          {NAV.map(([path, label]) => <a key={path} href={`#/${path}`} aria-current={section === path ? 'page' : undefined} className={`py-2.5 border-b-2 ${section === path ? 'border-accent font-semibold' : 'border-transparent text-soft hover:text-ink'}`}>{label}</a>)}
        </div>
      </nav>
      <main className="mx-auto max-w-5xl px-4 pt-8 pb-24">
        {page === 'today' ? <Today /> : page === 'work' ? <Work /> : page === 'check' ? <Check demo={id === 'demo'} /> : page === 'closet' ? <Closet view={id} /> : page === 'guide' ? <Guide /> : page === 'settings' ? <Settings />
          : page === 'trip' && id === 'new' ? <TripForm key="new" id={null} /> : page === 'trip' && sub === 'edit' ? <TripForm key={id} id={id} />
          : page === 'trip' && sub === 'pack' ? <Packing id={id} /> : page === 'trip' ? <PlanView key={id} id={id} /> : <Trips />}
      </main>
    </>
  )
}
