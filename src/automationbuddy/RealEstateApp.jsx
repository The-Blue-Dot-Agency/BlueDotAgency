import {useEffect, useRef, useState} from 'react';
import {bookingUrl} from '../content/site.js';
import {startBotId} from '../lib/botid.js';
import LeakAnimation from './LeakAnimation.jsx';
import {trackBookCall} from '../lib/automationbuddy.js';
import {
  CONSENT_LABEL,
  diagnosisFor,
  questionsFor,
  stepsFor,
  answered,
  isEmail,
  leakFor,
  newMapId,
  numberError,
  offersFor,
  packageFor,
  sendPlan,
  OTHER_MAX,
  NOT_READY,
  picked,
  whyFirst,
  withRole,
} from '../lib/automationbuddy-realestate.js';

export default function RealEstateApp() {
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState({});
  const [email, setEmail] = useState('');
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState('');
  const [emailError, setEmailError] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(null);
  const [mapId, setMapId] = useState(newMapId);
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

  const questions = questionsFor(answers);
  const steps = stepsFor(questions);
  const EMAIL_STEP = questions.length;
  const MAP_STEP = questions.length + 1;
  const question = questions[step];
  const canContinue = question ? answered(question, answers) : true;
  const numberProblem = question?.type === 'number' ? numberError(question, answers) : '';

  function choose(key, value) {
    setAnswers((prev) => (key === 'role' ? withRole(prev, value) : {...prev, [key]: value}));
  }

  function toggle(key, value) {
    setAnswers((prev) => {
      const list = prev[key] || [];
      return {...prev, [key]: list.includes(value) ? list.filter((v) => v !== value) : [...list, value]};
    });
  }

  function setOther(key, value) {
    setAnswers((prev) => ({...prev, other: {...prev.other, [key]: value}}));
  }

  function setNumber(key, value) {
    setAnswers((prev) => ({...prev, numbers: {...prev.numbers, [key]: value}}));
  }

  async function next() {
    if (sending || !canContinue) return;
    if (step === EMAIL_STEP) {
      if (!isEmail(email)) {
        setEmailError('Enter an email address like you@yourteam.com.');
        return;
      }
      setEmailError('');
      setSending(true);
      setSent(await sendPlan({email, consent, website, mapId, answers}));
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
          <span>Automation Buddy for Real Estate</span>
        </a>
        <div className="ab-progress" aria-hidden="true">
          <div style={{width: `${((step + 1) / (MAP_STEP + 1)) * 100}%`}} />
        </div>
      </header>

      <div className="ab-body">
        <ol className="ab-rail" aria-label="Progress">
          {steps.map(({label, from, to}) => (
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
          {question?.type === 'one' && (
            <Choices
              headingRef={headingRef}
              question={question}
              isOn={(option) => answers[question.key] === option}
              onPick={(option) => choose(question.key, option)}
            />
          )}

          {question?.type === 'many' && (
            <Choices
              headingRef={headingRef}
              question={question}
              multi
              isOn={(option) => (answers[question.key] || []).includes(option)}
              onPick={(option) => toggle(question.key, option)}
            />
          )}

          {question && question.type !== 'number' && picked(question, answers) && (
            <label className="ab-field ab-other">
              <span>What do you mean by Other? (optional)</span>
              <input
                key={question.key}
                type="text"
                maxLength={OTHER_MAX}
                placeholder="Tell us in a few words"
                value={answers.other?.[question.key] ?? ''}
                onChange={(e) => setOther(question.key, e.target.value)}
              />
            </label>
          )}

          {question?.type === 'number' && (
            <>
              <h1 ref={headingRef} tabIndex={-1} id="ab-question">
                {question.question}
              </h1>
              <label className="ab-field">
                <span className="ab-sr">Your answer</span>
                <span className="ab-num">
                  {question.prefix && <span aria-hidden="true">{question.prefix}</span>}
                  <input
                    key={question.key}
                    type="text"
                    inputMode="numeric"
                    aria-labelledby="ab-question"
                    aria-invalid={numberProblem ? 'true' : undefined}
                    aria-describedby={numberProblem ? 'ab-number-error' : undefined}
                    placeholder={`e.g. ${question.placeholder}`}
                    value={answers.numbers?.[question.key] ?? ''}
                    onChange={(e) => setNumber(question.key, e.target.value.replace(/[^\d.,]/g, ''))}
                    onKeyDown={(e) => e.key === 'Enter' && next()}
                  />
                </span>
              </label>
              {numberProblem && (
                <p id="ab-number-error" className="ab-error" role="alert">
                  {numberProblem}
                </p>
              )}
            </>
          )}

          {step === EMAIL_STEP && (
            <>
              <h1 ref={headingRef} tabIndex={-1}>
                Your plan is ready. Where should we send it?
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
                  placeholder="you@yourteam.com"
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
            <Plan
              headingRef={headingRef}
              answers={answers}
              sent={sent}
              onBook={() => trackBookCall({email, mapId})}
              onRetake={() => {
                setAnswers({});
                setSent(null);
                // A new plan is a new lead event; reusing the id could make GHL drop it as a duplicate.
                setMapId(newMapId());
                setStep(0);
                window.scrollTo(0, 0);
              }}
            />
          )}

          {step === 0 && (
            <p className="ab-fine ab-legal">
              <a href="/privacy-policy">Privacy Policy</a>
              {' · '}
              <a href="/terms-and-conditions">Terms</a>
            </p>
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
                {step === EMAIL_STEP ? (sending ? 'Sending' : 'Send my plan') : 'Continue'}{' '}
                <span aria-hidden="true">&#8594;</span>
              </button>
            )}
          </div>
        </main>
      </div>

      <footer className="ab-foot">
        <a href="/">Home</a>
        <a href="/3d">Listing Sales Machine</a>
      </footer>
    </div>
  );
}

function Choices({headingRef, question, multi = false, isOn, onPick}) {
  return (
    <>
      <h1 ref={headingRef} tabIndex={-1} id="ab-question">
        {question.question}
      </h1>
      <div className="ab-choices" role="group" aria-labelledby="ab-question">
        {question.options.map((option) => (
          <button
            key={option}
            type="button"
            role={multi ? 'checkbox' : undefined}
            aria-checked={multi ? isOn(option) : undefined}
            aria-pressed={multi ? undefined : isOn(option)}
            className="ab-choice"
            onClick={() => onPick(option)}
          >
            {option}
          </button>
        ))}
      </div>
    </>
  );
}

function Plan({headingRef, answers, sent, onBook, onRetake}) {
  const [calendar, setCalendar] = useState(false);
  const bookRef = useRef(null);
  // Both Pick a time buttons open the one calendar in the booking section and scroll to it.
  function openCalendar() {
    if (!calendar) onBook();
    setCalendar(true);
    bookRef.current?.scrollIntoView({behavior: 'smooth', block: 'start'});
  }
  const why = whyFirst(answers);
  const offers = offersFor(answers);
  const leak = leakFor(answers);
  const pkg = packageFor(answers);
  const familiar = diagnosisFor(answers);
  return (
    <section className="ab-map" aria-labelledby="ab-map-title">
      <h1 id="ab-map-title" ref={headingRef} tabIndex={-1} className="ab-sr">
        Your plan
      </h1>
      {leak ? (
        <LeakAnimation leak={leak} />
      ) : (
        <p className="ab-note">Add your numbers on the call and we will work out your money leak together.</p>
      )}

      {familiar.length > 0 && (
        <div className="ab-part">
          <h2>Does This Sound Familiar?</h2>
          <ol className="ab-numlist">
            {familiar.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ol>
        </div>
      )}

      <div className="ab-part">
        <h2>What to Fix First</h2>
        <ol className="ab-fixes">
          {offers.map((offer, i) => (
            <li key={offer.key}>
              <div>
                <strong>{offer.title}</strong>
                {i === 0 && why && <p className="ab-why">{why}</p>}
                <p>{offer.right_now}</p>
                {offer.team && <p>{offer.team}</p>}
              </div>
            </li>
          ))}
        </ol>
        <p className="ab-fit">
          <strong>Best fit: {pkg.name}.</strong> {pkg.line}
        </p>
      </div>

      <div className="ab-part" ref={bookRef}>
        <h2>Book Your Free Call</h2>
        <p>We'll walk through your numbers and give you a delivery date we stand behind.</p>
        {sent === false && (
          <p className="ab-note">We couldn't email your plan. Book a call and we'll walk you through it.</p>
        )}
        {calendar ? (
          <>
            <iframe className="ab-cal" src={bookingUrl} title="Book a free call" loading="lazy" />
            <a className="ab-cal-alt" href={bookingUrl} target="_blank" rel="noopener">
              Calendar not loading? Open it in a new tab.
            </a>
          </>
        ) : (
          <button type="button" className="ab-call" onClick={openCalendar}>
            Pick a time <span aria-hidden="true">&#8594;</span>
          </button>
        )}
      </div>

      <div className="ab-part">
        <h2>{NOT_READY.title}</h2>
        <p>{NOT_READY.line}</p>
        <a className="ab-call ab-call-quiet" href={NOT_READY.href} target="_blank" rel="noopener">
          {NOT_READY.label} <span aria-hidden="true">&#8594;</span>
        </a>
      </div>

      <div className="ab-part">
        <h2>Work We've Built</h2>
        <a className="ab-proof" href="/#work">
          <img src="/assets/blue-dot/fold-site.jpg" alt="The Fold product website" loading="lazy" />
          <span>
            <strong>The Fold, Canary MedTech</strong>
            Eric brought us in after 4 years of product work. We launched The Fold on Shopify with Klaviyo email and
            CRM, and filmed his video sales letters.
          </span>
        </a>
        <a className="ab-proof" href="/#work">
          <img src="/assets/blue-dot/eric-site.jpg" alt="Eric L. Harris's founder website" loading="lazy" />
          <span>
            <strong>Eric L. Harris, founder site</strong>
            Built to support his conversations about raising capital.
          </span>
        </a>
      </div>

      <div className="ab-part">
        <h2>How We Install It</h2>
        <ol className="ab-numlist">
          <li>Free call. We go over your numbers and pick what to fix first.</li>
          <li>You give us access to the accounts in your plan, and we start texting approval.</li>
          <li>We build it inside your own accounts.</li>
          <li>It goes live on a delivery date we stand behind.</li>
        </ol>
      </div>

      <div className="ab-part">
        <h2>Questions</h2>
        <details className="ab-faq">
          <summary>What do you need from us?</summary>
          <p>
            Access to the accounts in your plan, like your CRM and lead sources, and one person who can answer
            questions.
          </p>
        </details>
        <details className="ab-faq">
          <summary>How does texting approval work?</summary>
          <p>
            Business texting in the US needs carrier approval (called A2P 10DLC). We set it up with you. It can take a
            few weeks, and our delivery dates start once it's approved.
          </p>
        </details>
        <details className="ab-faq">
          <summary>Who owns the data?</summary>
          <p>Your contacts stay in your own accounts.</p>
        </details>
      </div>

      <div className="ab-part ab-last">
        <h2>Ready When You Are</h2>
        <button type="button" className="ab-call" onClick={openCalendar}>
          Pick a time <span aria-hidden="true">&#8594;</span>
        </button>
      </div>

      <div className="ab-part">
        <h2>Listing a home?</h2>
        <p>Plug your next listing into a sales machine. More showings, faster follow-up.</p>
        <a className="ab-call ab-call-quiet" href="/3d">
          See the Listing Sales Machine <span aria-hidden="true">&#8594;</span>
        </a>
      </div>

      <button type="button" className="ab-retake" onClick={onRetake}>
        Picked the wrong answer? Start over
      </button>
    </section>
  );
}
