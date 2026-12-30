import {useEffect, useRef, useState} from 'react';
import {bookingUrl} from '../content/site.js';
import {startBotId} from '../lib/botid.js';
import {
  CONSENT_LABEL,
  EMAIL_STEP,
  MAP_STEP,
  QUESTIONS,
  STEPS,
  fixesFor,
  isEmail,
  newMapId,
  resolve,
  sendMap,
  trackBookCall,
} from '../lib/automationbuddy.js';

export default function App() {
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState({});
  const [email, setEmail] = useState('');
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState('');
  const [emailError, setEmailError] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(null);
  const [mapId] = useState(newMapId);
  const headingRef = useRef(null);
  const firstRenderRef = useRef(true);

  // BotID must load before the quiz posts its results; the quiz takes a minute.
  useEffect(startBotId, []);

  useEffect(() => {
    if (firstRenderRef.current) {
      firstRenderRef.current = false;
      return;
    }
    headingRef.current?.focus();
  }, [step]);

  const question = QUESTIONS[step];
  const canContinue = question ? Boolean(answers[question.key]) : true;

  function choose(key, value) {
    // A new business type means a different follow-up list, so drop the old pick.
    setAnswers((prev) => (key === 'niche' && prev.niche !== value ? {niche: value} : {...prev, [key]: value}));
  }

  async function next() {
    if (sending || !canContinue) return;
    if (step === EMAIL_STEP) {
      if (!isEmail(email)) {
        setEmailError('Enter an email address like you@business.com.');
        return;
      }
      setEmailError('');
      setSending(true);
      setSent(await sendMap({email, consent, website, mapId, answers}));
      setSending(false);
      setStep(MAP_STEP);
      return;
    }
    setStep((s) => s + 1);
  }

  return (
    <div className="ab">
      <header className="ab-head">
        <a href="/" className="ab-brand">
          <img src="/assets/blue-dot/blue-dot-mark.svg" width="34" height="34" alt="Blue Dot home" />
          <span>Automation Buddy</span>
        </a>
        <div className="ab-progress" aria-hidden="true">
          <div style={{width: `${((step + 1) / (MAP_STEP + 1)) * 100}%`}} />
        </div>
      </header>

      <div className="ab-body">
        <ol className="ab-rail" aria-label="Progress">
          {STEPS.map(({label, from, to}) => (
            <li
              key={label}
              className={step > to ? 'done' : step >= from ? 'now' : ''}
              aria-current={step >= from && step <= to ? 'step' : undefined}
            >
              {label}
            </li>
          ))}
        </ol>

        <main className="ab-main">
          {question && (
            <Question
              headingRef={headingRef}
              question={resolve(question.question, answers)}
              options={resolve(question.options, answers)}
              value={answers[question.key]}
              onChange={(value) => choose(question.key, value)}
            />
          )}

          {step === EMAIL_STEP && (
            <>
              <h1 ref={headingRef} tabIndex={-1}>
                We found 3 fixes. Where should we send them?
              </h1>
              <form
                id="ab-email-form"
                className="ab-email"
                noValidate
                onSubmit={(e) => {
                  e.preventDefault();
                  next();
                }}
              >
                <input
                  type="email"
                  aria-label="Email"
                  autoComplete="email"
                  placeholder="you@business.com"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setEmailError('');
                  }}
                  aria-invalid={emailError ? 'true' : undefined}
                  aria-describedby={emailError ? 'ab-email-error' : undefined}
                />
                {emailError && (
                  <p id="ab-email-error" className="ab-error" role="alert">
                    {emailError}
                  </p>
                )}
                <label className="ab-consent">
                  <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
                  {CONSENT_LABEL}
                </label>
                <input
                  className="ab-trap"
                  type="text"
                  name="website"
                  tabIndex={-1}
                  autoComplete="off"
                  aria-hidden="true"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                />
                <p className="ab-fine">
                  See our <a href="/privacy-policy">privacy policy</a>.
                </p>
              </form>
            </>
          )}

          {step === MAP_STEP && (
            <section className="ab-map" aria-labelledby="ab-map-title">
              <h1 id="ab-map-title" ref={headingRef} tabIndex={-1}>
                Your top 3 fixes
              </h1>
              <ol>
                {fixesFor(answers).map((fix) => (
                  <li key={fix.id}>{fix.title}</li>
                ))}
              </ol>
              {sent === false && (
                <p className="ab-note">We couldn't email your map. Book a call and we'll walk you through it.</p>
              )}
              <a
                className="ab-call"
                href={bookingUrl}
                target="_blank"
                rel="noopener"
                onClick={() => trackBookCall({email, mapId})}
              >
                Book a free call <span aria-hidden="true">&#8594;</span>
              </a>
            </section>
          )}

          <div className="ab-nav">
            {step > 0 && step < MAP_STEP && (
              <button type="button" className="ab-back" onClick={() => setStep((s) => s - 1)} disabled={sending}>
                Back
              </button>
            )}
            {step < MAP_STEP && (
              <button
                type={step === EMAIL_STEP ? 'submit' : 'button'}
                form={step === EMAIL_STEP ? 'ab-email-form' : undefined}
                className="ab-next"
                onClick={step === EMAIL_STEP ? undefined : next}
                disabled={!canContinue || sending}
              >
                {step === EMAIL_STEP ? (sending ? 'Sending' : 'Send my map') : 'Continue'}{' '}
                <span aria-hidden="true">&#8594;</span>
              </button>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}

function Question({headingRef, question, options, value, onChange}) {
  return (
    <>
      <h1 ref={headingRef} tabIndex={-1} id="ab-question">
        {question}
      </h1>
      <div className="ab-choices" role="group" aria-labelledby="ab-question">
        {options.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={value === option}
            className="ab-choice"
            onClick={() => onChange(option)}
          >
            {option}
          </button>
        ))}
      </div>
    </>
  );
}
