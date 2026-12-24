globalThis.fetch = async (url) => ({ status: 200, ok: true, json: async () => [{ date: '2015-01-30T00:00:00Z', adjClose: 10 }, { date: '2015-02-27T00:00:00Z', adjClose: 11 }] });
