// Ponte verso il catalogo delle biblioteche italiane (OPAC SBN), che un sito non può chiamare da solo.
// Non usa chiavi, non tocca il database e non salva niente. Accetta solo un ISBN, poche parole o il codice di una scheda,
// e chiama solo opac.sbn.it: non si può usare per raggiungere altri siti.
const SBN = 'https://opac.sbn.it/opacmobilegw/search.json'
const FULL = 'https://opac.sbn.it/opacmobilegw/full.json'
const ALLOWED = ['https://itscecio.github.io']

type Rec = { isbn?: string; autorePrincipale?: string; titolo?: string; pubblicazione?: string; livello?: string; tipo?: string; codiceIdentificativo?: string }

Deno.serve(async (req: Request) => {
  const origin = req.headers.get('origin')
  const headers: Record<string, string> = { 'content-type': 'application/json; charset=utf-8', vary: 'Origin' }
  const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers })
  if (origin && !ALLOWED.includes(origin)) return reply(403, { error: 'origine non ammessa' })
  if (origin) headers['access-control-allow-origin'] = origin
  if (req.method !== 'GET') return reply(405, { error: 'solo GET' })

  const p = new URL(req.url).searchParams
  const isbn = p.get('isbn') ?? ''
  const q = (p.get('q') ?? '').trim()
  const id = p.get('id') ?? ''
  if (id) {
    // Scheda completa di un libro: servono solo argomento, collana e pagine.
    if (!/^[A-Z0-9_]{8,24}$/.test(id)) return reply(400, { error: 'codice scheda non valido' })
    try {
      const res = await fetch(`${FULL}?bid=${id}`, { signal: AbortSignal.timeout(8000) })
      if (!res.ok) {
        await res.body?.cancel()
        return reply(502, { error: `catalogo non disponibile (${res.status})` })
      }
      const r = (await res.json()) as Record<string, unknown>
      headers['cache-control'] = 'public, max-age=86400'
      return reply(200, { dewey: r.classificazioneDewey ?? r.dewey, series: r.collezione, size: r.descrizioneFisica, subjects: r.soggetti })
    } catch {
      return reply(502, { error: 'catalogo non raggiungibile' })
    }
  }
  const url = new URL(SBN)
  if (/^\d{9}[\dX]$|^\d{13}$/.test(isbn)) url.searchParams.set('isbn', isbn)
  else if (!isbn && q.length >= 3 && q.length <= 120 && /^[\p{L}\p{N} '’-]+$/u.test(q)) {
    url.searchParams.set('any', q)
    url.searchParams.set('type', '0')
  } else return reply(400, { error: 'serve un ISBN o qualche parola' })
  url.searchParams.set('start', '0')
  url.searchParams.set('rows', '10')

  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) })
    if (!res.ok) {
      await res.body?.cancel()
      return reply(502, { error: `catalogo non disponibile (${res.status})` })
    }
    const json = (await res.json()) as { briefRecords?: Rec[] }
    const books = (json.briefRecords ?? []).map((r) => ({
      id: r.codiceIdentificativo, isbn: r.isbn, author: r.autorePrincipale, title: r.titolo, published: r.pubblicazione, level: r.livello, type: r.tipo,
    }))
    headers['cache-control'] = 'public, max-age=86400'
    return reply(200, { books })
  } catch {
    return reply(502, { error: 'catalogo non raggiungibile' })
  }
})
