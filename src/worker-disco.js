// Lê e grava os trechos do modo econômico fora da tela principal, para a navegação não parar
self.onmessage = async ({ data: { k, url, parts, size } }) => {
  try {
    if (parts) {
      const all = new Uint8Array(size); for (const [at, b] of parts) all.set(b, at); const r = await fetch(url, { method: 'POST', body: all }); if (!r.ok) throw new Error('gravação ' + r.status); self.postMessage({ k }); return;
    }
    const r = await fetch(url); if (!r.ok) throw new Error('leitura ' + r.status); const b = await r.arrayBuffer(); self.postMessage({ k, b }, [b]);
  } catch (e) { self.postMessage({ k, error: String((e && e.message) || e) }); }
};
