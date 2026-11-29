import { addFaqHash, pageHash } from '../shell/routes';
import type { Counted, Insights } from './aggregate';

/** The words a topic is shown with. */
const TOPIC_LABELS: Record<string, string> = {
  hours: 'Hours',
  shipping: 'Shipping',
  returns: 'Returns',
  product: 'Products',
  pricing: 'Pricing',
  policy: 'Policies',
  contact: 'Contact',
  other: 'Other',
};

/** What an empty log says: how questions get here. */
export function InsightsEmpty() {
  return (
    <div className="insights-empty" data-testid="insights-empty">
      <h2 className="group-title">No questions yet</h2>
      <p className="muted">
        Questions your visitors ask the helper show here. Put the snippet from the <a href={pageHash('embed')}>Embed page</a> on
        your website, or try the helper on the <a href="/demo/">demo shop</a>, and ask it something.
      </p>
    </div>
  );
}

function NumberCard({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <div className="stat-card" role="group" aria-label={label}>
      <span className="stat-label">{label}</span>
      <span className="stat-value">{value}</span>
      {detail && <span className="stat-detail muted">{detail}</span>}
    </div>
  );
}

/** A list of counts, each with a simple horizontal bar against the largest. */
function BarList({ title, items, labelOf = (label) => label }: { title: string; items: Counted[]; labelOf?: (label: string) => string }) {
  const largest = Math.max(1, ...items.map((item) => item.count));
  return (
    <section className="insights-list" aria-label={title}>
      <h2 className="group-title">{title}</h2>
      {items.length === 0 ? (
        <p className="muted">Nothing yet.</p>
      ) : (
        <ol className="bar-list">
          {items.map((item) => (
            <li key={item.label} className="bar-row">
              <span className="bar-label">{labelOf(item.label)}</span>
              <span className="bar-track" aria-hidden="true">
                <span className="bar-fill" style={{ width: `${(item.count / largest) * 100}%` }} />
              </span>
              <span className="bar-count">{item.count}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function Unanswered({ insights }: { insights: Insights }) {
  return (
    <section className="insights-list" aria-label="Couldn't answer">
      <h2 className="group-title">Couldn't answer</h2>
      {insights.unanswered.length === 0 ? (
        <p className="muted">Your store info covered every question.</p>
      ) : (
        <ul className="unanswered-list">
          {insights.unanswered.map((entry) => (
            <li key={entry.question}>
              {/* The whole row is the link, so a click on the question itself can never land on a neighbour's action. */}
              <a className="unanswered-row" href={addFaqHash(entry.question)} aria-label={`Add as FAQ: ${entry.question}`}>
                <span className="unanswered-text">{entry.question}</span>
                <span className="unanswered-count" aria-label={`Asked ${entry.count} ${entry.count === 1 ? 'time' : 'times'}`}>
                  ×{entry.count}
                </span>
                <span className="button button-secondary">Add as FAQ</span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** The numbers and lists of a log with questions in it. */
export function InsightsView({ insights }: { insights: Insights }) {
  const { total, byEngine } = insights;
  return (
    <>
      <div className="stat-cards">
        <NumberCard label="Questions" value={String(total)} detail="Last 90 days" />
        <NumberCard
          label="Free on visitors' devices"
          value={`${insights.freePercent}%`}
          detail={`${byEngine.device} on this device`}
        />
        <NumberCard label="Cloud" value={String(byEngine.cloud)} />
        <NumberCard label="Basic" value={String(byEngine.basic)} />
      </div>
      <BarList title="Consider stocking" items={insights.considerStocking} />
      <BarList title="Top questions" items={insights.topQuestions} />
      <BarList title="Questions per topic" items={insights.topics} labelOf={(topic) => TOPIC_LABELS[topic] ?? topic} />
      <Unanswered insights={insights} />
    </>
  );
}
