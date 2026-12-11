import { useState } from 'react';
import { call } from './backend';
import { Busy } from './Busy';

export interface Found { accountId: string; name: string }

/** Pick a person of the site by name. Nobody has to know an account id. (The same picker as in Made By.) */
export function PeoplePicker({ verb, onPick }: { verb: string; onPick: (person: Found) => void }) {
  const [query, setQuery] = useState('');
  const [people, setPeople] = useState<Found[] | null>(null);
  const [note, setNote] = useState('');
  async function find() {
    setNote('');
    const r = await call<{ people: Found[]; notice?: string }>('findPeople', { query }).catch(() => ({ people: [] as Found[], notice: 'Could not read: people of this site. Try again.' }));
    setPeople(r.people);
    setNote(r.notice ?? '');
  }
  return (
    <div>
      <div className="row">
        <label className="field">Find a person by name<input value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void find(); }} /></label>
        <Busy onClick={find} disabled={query.trim().length < 2}>Find</Busy>
      </div>
      {note && <p className="errline">{note}</p>}
      {people && !note && (people.length === 0
        ? <p className="muted">Nobody by that name.</p>
        : <div className="row">{people.map((p) => <button key={p.accountId} onClick={() => { onPick(p); setPeople(null); setQuery(''); }}>{verb} {p.name}</button>)}</div>)}
    </div>
  );
}
