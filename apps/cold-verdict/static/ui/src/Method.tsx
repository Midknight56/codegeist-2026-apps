import { utc, RULE_LIST, handlingWords } from '@cg/engine-cold-verdict';
import type { Ctx } from './ctx';

export function MethodScreen({ ctx }: { ctx: Ctx }) {
  const profiles = ctx.state.profiles;
  return (
    <section>
      <div className="panel">
        <h2>What this app is</h2>
        <p>A decision aid. It applies the limits the maker gave and shows the rule that decided. A named person decides every hold. It makes no claim to be a validated quality system.</p>
      </div>
      <div className="panel">
        <h2>Words used</h2>
        <ul>
          <li>A band is a range of temperature, such as above 8 and up to 15 degrees.</li>
          <li>An allowance is the hours the maker's letter lets a lot spend in a band over its whole life.</li>
          <li>A profile is the product's allowances, discard rules and handling rules, accepted by a named person.</li>
          <li>An excursion is a stretch of readings outside the label's range.</li>
        </ul>
      </div>
      <div className="panel">
        <h2>The seven rules, in order</h2>
        <p className="muted">There are seven rules. Rule 6 is one rule with four parts, shown under it as 6a to 6d, so the table has 11 lines. The record always names the part that decided.</p>
        <table className="grid"><thead><tr><th>#</th><th>If</th><th>Verdict</th></tr></thead><tbody>
          {RULE_LIST.flatMap((r) => [
            <tr key={r.no}><td>{r.no}</td><td>{r.if}</td><td><strong>{r.verdict}</strong></td></tr>,
            ...(r.parts ?? []).map((p) => <tr key={p.label} className="part"><td>{p.label}</td><td>{p.if}</td><td className="muted">Hold</td></tr>),
          ])}
        </tbody></table>
        <p className="muted">The first rule that applies decides. With no allowance on file the verdict is Hold. The app never invents a limit.</p>
      </div>
      <div className="panel">
        <h2>Held, not rejected</h2>
        <p>A lot over its hours, or in a band the profile does not allow, is held and never rejected by the app. Passing a limit means the maker's published data no longer covers the lot. The maker or a quality person may still hold data that does. Only a discard reading that the profile itself names rejects without a person.</p>
      </div>
      <div className="panel">
        <h2>What a profile can hold</h2>
        <ul>
          <li>Hours in each band over the life of a lot, and one total over all bands.</li>
          <li>The longest one stretch in a band.</li>
          <li>Bands that are not allowed, readings that mean discard, and the most time with no readings (30 minutes when the profile sets none; the meaning panel on Product says which number is used).</li>
          <li>Rules about handling that drug labels give: one time out only, not back in the fridge once out, and a number of days counted from the first time out. They are carried over every record of the lot.</li>
        </ul>
        <p>It cannot hold a limit over a moving window, such as hours in any 7 days, a count of excursions above one, different limits for different stages of the journey, a limit on the mean kinetic temperature, or an expiry date. If the maker's letter has one of these, do not accept the profile: the verdict then stays Hold for a person.</p>
      </div>
      <div className="panel">
        <h2>Time outside the range</h2>
        <p>The time between two readings counts as outside the range when either reading is outside it. It goes to the stricter band. A band that is not allowed comes before an allowed band. So does a stretch where the profile has no band. Between bands of the same kind, the one further from the range wins. A gap longer than twice the usual step between readings is "no data", counted in full. With more no data than the profile allows (30 minutes unless the profile says otherwise) the verdict cannot be Release. A file that has a row with a time but no readable temperature is not judged. A person may choose to leave out rows whose temperature is empty; the record then says how many. Time is added per lot over every record. A discard reading or time in a band that is not allowed on one record of a lot holds or rejects the later records of the lot too. The same file on two records counts once.</p>
      </div>
      <div className="panel">
        <h2>The mean kinetic temperature</h2>
        <p>{ctx.t.methodHeat}</p>
      </div>
      <div className="panel">
        <h2>Where the words come from</h2>
        <ul>{ctx.t.sources.map((x) => <li key={x}>{x}</li>)}</ul>
      </div>
      {profiles.length > 0 && (
        <div className="panel">
          <h2>{profiles.length > 1 ? 'The allowances in use' : 'The allowance in use'}</h2>
          {profiles.map((p) => <p key={p.product}>{p.product}, version {p.version}. Source: {p.source || 'none'}. {p.acceptedBy ? `Accepted by ${p.acceptedBy}.` : 'Not accepted yet, so it is not used.'}</p>)}
        </div>
      )}
      {(ctx.state.history?.length ?? 0) > 0 && (
        <div className="panel">
          <h2>Accepted versions</h2>
          <table className="grid"><thead><tr><th>Day</th><th>Product</th><th>Version</th><th>Limits</th><th>Source</th><th>Accepted by</th></tr></thead><tbody>
            {[...ctx.state.history!].reverse().map((h, i) => (
              <tr key={i}><td className="num">{h.at ? utc(h.at) : h.on}</td><td>{h.product}</td><td className="num">{h.version}</td>
                <td className="num">{h.labelRange.min} to {h.labelRange.max} degrees{h.totalHours !== undefined ? `; ${h.totalHours} hours in all` : ''}{handlingWords(h.handling)}{h.bands.map((b) => `; ${b.name}: ${b.notAllowed || b.hours === null ? 'not allowed' : `${b.hours} hours${b.maxStretchHours !== undefined ? `, ${b.maxStretchHours} in one stretch` : ''}`}`).join('')}</td>
                <td>{h.source}</td><td>{h.acceptedBy}</td></tr>
            ))}
          </tbody></table>
        </div>
      )}
      <div className="panel">
        <h2>What the app does not claim</h2>
        <ul>
          <li>It does not set limits. Every limit comes from the maker's document named in the profile.</li>
          <li>It does not know the rules for food or lab specimens. Add the limits of your own product and source.</li>
          <li>It is not a replacement for the judgement of the quality person.</li>
        </ul>
      </div>
    </section>
  );
}
