// The one signup form for the newsletter and the free guides. Plain DOM, so the
// static landing pages and the React pages render the same form:
//   mountSignup(container, {offer: 'startup-skills', submitLabel: 'Send me the list'})
// It posts to /api/signup. The offer id decides the GHL tags on the server.
import {initBotId} from 'botid/client/core';
import {readAttribution} from './attribution.js';
import {SIGNUP_OFFERS, consentText} from './signup.js';
import './signup-form.css';

let botIdStarted = false;
function startBotId() {
  if (botIdStarted) return;
  botIdStarted = true;
  initBotId({protect: [{path: '/api/signup', method: 'POST'}]});
}

export function mountSignup(container, {offer, submitLabel = 'Sign up', variant = 'card'} = {}) {
  if (!Object.hasOwn(SIGNUP_OFFERS, offer)) throw new Error(`Unknown signup offer: ${offer}`);
  const required = SIGNUP_OFFERS[offer].consentRequired;
  const openedAt = Date.now();

  const form = document.createElement('form');
  form.className = `signup-form signup-form--${variant}`;
  form.noValidate = true;
  form.innerHTML = `
    <div class="signup-form-fields">
      <label class="signup-form-field">
        <span>First name</span>
        <input name="first_name" type="text" autocomplete="given-name" maxlength="40" required>
      </label>
      <label class="signup-form-field">
        <span>Email</span>
        <input name="email" type="email" autocomplete="email" inputmode="email" maxlength="254" required>
      </label>
    </div>
    <label class="signup-form-consent">
      <input name="consent" type="checkbox"${required ? ' required' : ''}>
      <span></span>
    </label>
    <div class="signup-form-trap" aria-hidden="true">
      <label>Website <input name="website" type="text" tabindex="-1" autocomplete="off"></label>
    </div>
    <button class="signup-form-submit" type="submit"></button>
    <p class="signup-form-status" role="status" aria-live="polite"></p>`;
  form.querySelector('.signup-form-consent span').textContent = consentText(offer);
  form.querySelector('.signup-form-submit').textContent = submitLabel;

  // BotID starts when the visitor first uses the form, not on page view.
  form.addEventListener('focusin', startBotId, {once: true});

  const status = form.querySelector('.signup-form-status');
  const button = form.querySelector('.signup-form-submit');
  const say = (message, kind) => {
    status.textContent = message;
    status.dataset.kind = kind;
  };

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const data = new FormData(form);
    const email = String(data.get('email') || '').trim();
    const firstName = String(data.get('first_name') || '').trim();
    if (!firstName) return say('Please add your first name.', 'error');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return say('Please check your email address.', 'error');
    if (required && !data.get('consent')) return say('Please tick the box to join the newsletter.', 'error');

    button.disabled = true;
    say('Sending…', 'busy');
    try {
      const response = await fetch('/api/signup', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          offer,
          first_name: firstName,
          email,
          consent: Boolean(data.get('consent')),
          website: String(data.get('website') || ''),
          elapsed_ms: Date.now() - openedAt,
          attribution: readAttribution(),
        }),
      });
      if (response.ok) {
        form.reset();
        say(SIGNUP_OFFERS[offer].thanks, 'ok');
        return undefined;
      }
      say(
        response.status === 429
          ? 'Too many tries. Please wait a few minutes.'
          : 'That didn’t go through. Please try again, or email team@thebluedotagency.com.',
        'error',
      );
    } catch {
      say('That didn’t go through. Please check your connection and try again.', 'error');
    } finally {
      button.disabled = false;
    }
    return undefined;
  });

  container.replaceChildren(form);
  return form;
}
