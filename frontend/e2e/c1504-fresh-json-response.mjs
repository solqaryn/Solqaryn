// Correlate real completed browser requests with the action that starts them.
// A matching request from the preceding route is not evidence of the new action.
import assert from 'node:assert/strict';

export function waitForJsonResponse(page, predicate, documentPath) {
  const started = new WeakSet();
  const record = request => {
    if (documentPath !== undefined) {
      // A previous document can finish loading while page.goto is in flight.
      // Capture the frame URL at request start, not at completion.
      let frame;
      try { frame = request.frame(); } catch { return; }
      if (frame !== page.mainFrame() || new URL(frame.url()).pathname !== documentPath) return;
    }
    started.add(request);
  };
  page.on('request', record);
  return page.waitForEvent('requestfinished', {
    predicate: async request => {
      if (!started.has(request)) return false;
      const response = await request.response();
      return response !== null && predicate(response);
    }
  }).then(async request => {
    const response = await request.response();
    assert.ok(response, 'Completed matching request must have a response');
    return {response, body:await response.json()};
  }).finally(() => page.off('request', record));
}
