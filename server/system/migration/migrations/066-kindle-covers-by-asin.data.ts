/** The covers Amazon shows for thirty Kindle titles imported before the Kindle
 *  sync stored covers, keyed by ASIN: Overwatch 1–16, Tracer — London Calling
 *  1–5, Overwatch: New Blood 1–5 and four Throne of Glass volumes in French.
 *  Each was fetched from Amazon's ASIN address on 2026-12-14, checked to be a
 *  JPEG (not the 43-byte blank), and looked at against the record's title and
 *  volume. Public bibliographic facts only — no reader, no record id. Read by
 *  migration 66 alone. */
export const KINDLE_COVERS: Record<string, string> = {
  // La lame de l'Assassineuse — Sarah J. Maas (fr)
  B0CJTXBHKB: 'https://m.media-amazon.com/images/P/B0CJTXBHKB.01._SCLZZZZZZZ_.jpg',
  // La Reine des Ombres, deuxième partie 4 — Sarah J. Maas (fr)
  B08VWMVXPN: 'https://m.media-amazon.com/images/P/B08VWMVXPN.01._SCLZZZZZZZ_.jpg',
  // La Reine des Ombres, première partie 4 — Sarah J. Maas (fr)
  B08DV7DJM3: 'https://m.media-amazon.com/images/P/B08DV7DJM3.01._SCLZZZZZZZ_.jpg',
  // Le royaume de cendres 7 — Sarah J. Maas (fr)
  B0DHGQDWXN: 'https://m.media-amazon.com/images/P/B0DHGQDWXN.01._SCLZZZZZZZ_.jpg',
  // New Blood 1 — Ray Fawkes (fr)
  B09CLL5M91: 'https://m.media-amazon.com/images/P/B09CLL5M91.01._SCLZZZZZZZ_.jpg',
  // New Blood 2 — Ray Fawkes (fr)
  B09KTH6TY7: 'https://m.media-amazon.com/images/P/B09KTH6TY7.01._SCLZZZZZZZ_.jpg',
  // New Blood 3 — Ray Fawkes (fr)
  B09MXHQXNX: 'https://m.media-amazon.com/images/P/B09MXHQXNX.01._SCLZZZZZZZ_.jpg',
  // New Blood 4 — Ray Fawkes (fr)
  B09Q4ZY7FR: 'https://m.media-amazon.com/images/P/B09Q4ZY7FR.01._SCLZZZZZZZ_.jpg',
  // New Blood 5 — Ray Fawkes (fr)
  B09RSMMCSV: 'https://m.media-amazon.com/images/P/B09RSMMCSV.01._SCLZZZZZZZ_.jpg',
  // Overwatch 1 — Robert Brooks (fr)
  B01EXUFALG: 'https://m.media-amazon.com/images/P/B01EXUFALG.01._SCLZZZZZZZ_.jpg',
  // Overwatch 2 — Robert Brooks (fr)
  B01EZ2SA1Y: 'https://m.media-amazon.com/images/P/B01EZ2SA1Y.01._SCLZZZZZZZ_.jpg',
  // Overwatch 3 — Robert Brooks (fr)
  B01GGOEM7K: 'https://m.media-amazon.com/images/P/B01GGOEM7K.01._SCLZZZZZZZ_.jpg',
  // Overwatch 4 — Andrew Robinson (fr)
  B01GGOEMPC: 'https://m.media-amazon.com/images/P/B01GGOEMPC.01._SCLZZZZZZZ_.jpg',
  // Overwatch 5 — Andrew Robinson (fr)
  B01GGOEN6A: 'https://m.media-amazon.com/images/P/B01GGOEN6A.01._SCLZZZZZZZ_.jpg',
  // Overwatch 6 — Micky Neilson (fr)
  B01GGOENUQ: 'https://m.media-amazon.com/images/P/B01GGOENUQ.01._SCLZZZZZZZ_.jpg',
  // Overwatch 7 — Andrew Robinson (fr)
  B01IUBQLIK: 'https://m.media-amazon.com/images/P/B01IUBQLIK.01._SCLZZZZZZZ_.jpg',
  // Overwatch 8 — Michael Chu (fr)
  B01IUBQM4I: 'https://m.media-amazon.com/images/P/B01IUBQM4I.01._SCLZZZZZZZ_.jpg',
  // Overwatch 9 — Michael Chu, Matt Burns (fr)
  B01M3NY0EG: 'https://m.media-amazon.com/images/P/B01M3NY0EG.01._SCLZZZZZZZ_.jpg',
  // Overwatch 10 — Michael Chu (fr)
  B01N1385S4: 'https://m.media-amazon.com/images/P/B01N1385S4.01._SCLZZZZZZZ_.jpg',
  // Overwatch 11 — Matt Burns, James Waugh (fr)
  B076JQBSXZ: 'https://m.media-amazon.com/images/P/B076JQBSXZ.01._SCLZZZZZZZ_.jpg',
  // Overwatch 12 — Michael Chu (fr)
  B076JKDDHS: 'https://m.media-amazon.com/images/P/B076JKDDHS.01._SCLZZZZZZZ_.jpg',
  // Overwatch 13 — Michael Chu (fr)
  B076JJV64K: 'https://m.media-amazon.com/images/P/B076JJV64K.01._SCLZZZZZZZ_.jpg',
  // Overwatch 14 — Robert Brooks (fr)
  B076JK6DSD: 'https://m.media-amazon.com/images/P/B076JK6DSD.01._SCLZZZZZZZ_.jpg',
  // Overwatch 15 — Andrew C. Robinson, Joelle Sellner (fr)
  B076JJ4NQZ: 'https://m.media-amazon.com/images/P/B076JJ4NQZ.01._SCLZZZZZZZ_.jpg',
  // Overwatch 16 — Matt Burns (fr)
  B07C3XC1M9: 'https://m.media-amazon.com/images/P/B07C3XC1M9.01._SCLZZZZZZZ_.jpg',
  // Tracer--London Calling 1 — Mariko Tamaki (fr)
  B08F9MWRDN: 'https://m.media-amazon.com/images/P/B08F9MWRDN.01._SCLZZZZZZZ_.jpg',
  // Tracer--London Calling 2 — Mariko Tamaki (fr)
  B08JPDX27L: 'https://m.media-amazon.com/images/P/B08JPDX27L.01._SCLZZZZZZZ_.jpg',
  // Tracer--London Calling 3 — Mariko Tamaki (fr)
  B08L8BTLL8: 'https://m.media-amazon.com/images/P/B08L8BTLL8.01._SCLZZZZZZZ_.jpg',
  // Tracer--London Calling 4 — Mariko Tamaki (fr)
  B08QLH1J61: 'https://m.media-amazon.com/images/P/B08QLH1J61.01._SCLZZZZZZZ_.jpg',
  // Tracer--London Calling 5 — Mariko Tamaki (en)
  B08SJJNBG3: 'https://m.media-amazon.com/images/P/B08SJJNBG3.01._SCLZZZZZZZ_.jpg',
}
