import React, { useEffect, useState } from '@/im/runtime'
import { api } from './client'
import { errorLabel, supportLabels } from './language'
import { labels, centerLabels, widgetLabels } from './copy'

type SolvedAnswer = 'yes' | 'no'

export function Survey({
  locale,
  scope,
  sessionId,
  version
}: {
  locale: string
  scope: 'guest' | 'user'
  sessionId: string
  version: number
}) {
  const t = labels(locale),
    w = widgetLabels(locale)
  const [score, rate] = useState(0)
  const [solved, solve] = useState<SolvedAnswer>('yes')
  const [comment, edit] = useState('')
  const [state, update] = useState<'loading' | 'ready' | 'saving' | 'done' | 'error'>('loading')
  const [error, fail] = useState('')
  const path = 'sessions/' + sessionId + '/rating'
  useEffect(() => {
    if (state !== 'loading') return
    let live = true
    api<{ score: number }>(scope, path)
      .then((data) => {
        if (!live) return
        if (Number(data.score) > 0) {
          update('done')
          rate(Number(data.score))
        } else update('ready')
      })
      .catch((e) => {
        if (live) {
          fail(e.message)
          update('error')
        }
      })
    return () => {
      live = false
    }
  }, [scope, path, state])
  if (state === 'loading') return <div className="im-loading">…</div>
  if (state === 'error')
    return (
      <div role="alert" className="im-error">
        {errorLabel(error, locale)}
        <button
          type="button"
          onClick={() => {
            update('loading')
            fail('')
          }}
        >
          {t.retry}
        </button>
      </div>
    )
  if (state === 'done') return <h3 className="im-thanks">{supportLabels(locale).ratingThanks.replace('{score}', String(score))}</h3>
  async function submit() {
    if (!score || !solved || state !== 'ready') return
    update('saving')
    try {
      await api(scope, path, 'POST', { score, solved, comment: comment.trim(), version })
      update('done')
    } catch (e) {
      fail((e as Error).message)
      update('ready')
    }
  }
  return (
    <div className="im-panel-solved">
      <h3 className="im-rate-prompt">{w.ratePrompt}</h3>
      <div className="im-rate-faces" role="radiogroup" aria-label={w.ratePrompt}>
        {([1, 2, 3, 4, 5] as const).map((level) => (
          <button
            key={level}
            className={'im-face-btn' + (score >= level ? ' active' : '')}
            type="button"
            role="radio"
            aria-checked={level === score}
            aria-label={level + '/5'}
            onClick={() => rate(level)}
          >
            <svg
              width="29"
              height="29"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth="1.7"
              fill={score >= level ? 'currentColor' : 'none'}
              strokeLinejoin="round"
            >
              <path d="m12 2 3 6.5 7 1-5 5 1.2 7-6.2-3.3-6.2 3.3 1.2-7-5-5 7-1z" />
            </svg>
          </button>
        ))}
      </div>
      {score > 0 && (
        <>
          <div className="im-solutions" role="radiogroup" aria-label={w.solvedPrompt}>
            {(
              [
                ['yes', w.solvedYes],
                ['no', w.solvedNo]
              ] as const
            ).map(([value, text]) => (
              <button key={value} type="button" role="radio" aria-checked={value === solved} onClick={() => solve(value)}>
                {text}
              </button>
            ))}
          </div>
          <textarea
            rows={1}
            placeholder={centerLabels(locale).comment}
            aria-label={centerLabels(locale).comment}
            maxLength={1000}
            value={comment}
            onChange={(e) => edit(e.target.value)}
          />
          {error && (
            <div role="alert" className="im-error">
              {errorLabel(error, locale)}
            </div>
          )}
          <button
            type="button"
            className="im-btn-primary im-rating-submit"
            disabled={!score || !solved || state !== 'ready'}
            onClick={submit}
          >
            {w.submit}
          </button>
        </>
      )}
    </div>
  )
}
