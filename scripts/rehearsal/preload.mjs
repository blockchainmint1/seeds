// Loaded before the app in the rehearsal only. Requests to Amazon SES go to the local sink instead.
// The app's own code is unchanged; every other request is untouched.
const real = globalThis.fetch;
globalThis.fetch = (input, init) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  const m = /^https:\/\/email\.[a-z0-9-]+\.amazonaws\.com(\/.*)$/.exec(url);
  return m ? real("http://127.0.0.1:8025" + m[1], init) : real(input, init);
};
