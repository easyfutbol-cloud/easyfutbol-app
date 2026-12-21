jest.mock('../src/api/client', () => ({ api: { defaults: { baseURL: 'https://api.easyfutbol.es/api' }, post: jest.fn(() => Promise.resolve({})) } }));

const { buildInviteMessage, matchLinkUrl, spotsText, trackMatchLink } = require('../src/utils/matchInvite');
const { api } = require('../src/api/client');

describe('match invite link', () => {
  test('link points to the public match page, not the API', () => {
    expect(matchLinkUrl(123)).toBe('https://api.easyfutbol.es/partido/123');
  });

  test('message ends with the link on its own line so WhatsApp makes it tappable', () => {
    const message = buildInviteMessage({ matchId: 9, title: 'Pachanga Canterac', startsAt: '2026-12-22T19:00:00Z', place: 'Canterac, Valladolid', spotsLeft: 2 });
    const lines = message.split('\n');
    expect(lines[0]).toBe('⚽ ¿Te vienes? Pachanga Canterac');
    expect(lines[1]).toContain('Canterac, Valladolid');
    expect(lines[2]).toBe('Quedan 2 plazas');
    expect(lines[lines.length - 1]).toBe('https://api.easyfutbol.es/partido/9');
  });

  test('no spots line when the match is full', () => {
    const message = buildInviteMessage({ matchId: 9, title: 'X', spotsLeft: 0 });
    expect(message).not.toMatch(/plaza/);
    expect(message.split('\n')).toEqual(['⚽ ¿Te vienes? X', 'https://api.easyfutbol.es/partido/9']);
  });

  test('singular spot', () => {
    expect(spotsText(1)).toBe('Queda 1 plaza');
  });

  test('tracking never throws and sends the event', async () => {
    api.post.mockImplementationOnce(() => Promise.reject(new Error('offline')));
    expect(() => trackMatchLink(5, 'share')).not.toThrow();
    expect(api.post).toHaveBeenCalledWith('/matches/5/link-events', { event: 'share' });
  });
});
