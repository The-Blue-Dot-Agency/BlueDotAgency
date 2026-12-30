import {checkBotId} from 'botid/server';

// Vercel BotID verdict. Plain Node handlers, so BotID needs the request headers
// passed in. Off Vercel (local dev, tests) BotID always reports a human.
export async function isBot(req) {
  const verdict = await checkBotId({advancedOptions: {headers: req.headers}});
  return verdict.isBot && !verdict.isVerifiedBot;
}
