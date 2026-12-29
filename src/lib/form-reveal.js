// Shared by the standalone landing pages (/skills, /startup-skills, /starter-kit).
// The signup form opens when the visitor clicks the page's button.
// Markup: <button data-signup-offer="skills" data-signup-label="Send me the list" aria-controls="signup" aria-expanded="false">
import {captureAttribution} from './attribution.js';
import {mountSignup} from './signup-form.js';

captureAttribution();

for (const button of document.querySelectorAll('button[data-signup-offer]')) {
  const box = document.getElementById(button.getAttribute('aria-controls'));
  button.addEventListener('click', () => {
    if (!box.firstChild) {
      const form = mountSignup(box, {offer: button.dataset.signupOffer, submitLabel: button.dataset.signupLabel});
      form.querySelector('input[name="first_name"]').focus({preventScroll: true});
    }
    box.classList.add('open');
    button.setAttribute('aria-expanded', 'true');
    box.scrollIntoView({behavior: 'smooth', block: 'center'});
  });
}
