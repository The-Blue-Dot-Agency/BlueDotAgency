// Vercel BotID for every form relay. initBotId may run only once per page, and a
// page can have both a quiz and the footer signup, so both paths are listed here.
import {initBotId} from 'botid/client/core';

let started = false;
export function startBotId() {
  if (started) return;
  started = true;
  initBotId({
    protect: [
      {path: '/api/signup', method: 'POST'},
      {path: '/api/automationbuddy-lead', method: 'POST'},
    ],
  });
}
