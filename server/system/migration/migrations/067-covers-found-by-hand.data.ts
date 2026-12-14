/** The covers found on 2026-12-14 for thirteen books that drew the
 *  placeholder, keyed by work as the records hold them: title, authors,
 *  edition language and format. Twelve Serbian books of a photographed shelf,
 *  found in Vulkan's catalogue (knjizare-vulkan.rs) under the same title and
 *  author, possibly a later printing than the reader's; and Dune in French, a
 *  record with no author, given the Pocket 2021 cover the reader chose. Each
 *  was looked at and validated by the user. Public bibliographic facts only —
 *  no reader, no record id. Read by migration 67 alone. */
export const FOUND_COVERS: Record<string, string> = {
  // Vulkan
  'Tajni dnevnik Adrijana Mola (13 3/4 god.) | Su Trezven | sr | book':
    'https://www.knjizare-vulkan.rs/files/images/slike_proizvoda/214667.jpg',
  // Vulkan
  'Bezdusni | Rebeka Ros | sr | book':
    'https://www.knjizare-vulkan.rs/files/images/slike_proizvoda/387712.jpg',
  // Vulkan
  'Срећан је ко уме да воли | Х.Хесе | sr | book':
    'https://www.knjizare-vulkan.rs/files/images/slike_proizvoda/257372.jpg',
  // Vulkan
  'Kćerka boginje Meseča | Su Lin Ten | sr | book':
    'https://www.knjizare-vulkan.rs/files/images/slike_proizvoda/403423.jpg',
  // Vulkan
  'Mlad Mesec | Stepen Majer | sr | book':
    'https://www.knjizare-vulkan.rs/files/images/slike_proizvoda/418397.jpg',
  // Vulkan
  'Pomracenje | Stepen Majer | sr | book':
    'https://www.knjizare-vulkan.rs/files/images/slike_proizvoda/418398.jpg',
  // Vulkan
  'Praskozorje | Stepen Majer | sr | book':
    'https://www.knjizare-vulkan.rs/files/images/slike_proizvoda/418399.jpg',
  // Vulkan
  'Srce sunčeve ratnice | Su Lin Ten | sr | book':
    'https://www.knjizare-vulkan.rs/files/images/slike_proizvoda/408381.jpg',
  // Vulkan
  'Sumrak | Stepen Majer | sr | book':
    'https://www.knjizare-vulkan.rs/files/images/slike_proizvoda/418396.jpg',
  // Vulkan
  'Vodič za devojčice |  | sr | book':
    'https://www.knjizare-vulkan.rs/files/images/slike_proizvoda/325296.jpg',
  // Vulkan
  'Zamisli me | Tahere Mafi | sr | book':
    'https://www.knjizare-vulkan.rs/files/images/slike_proizvoda/373618.jpg',
  // Vulkan
  'Žitija svetaca | Li Bardugo | sr | book':
    'https://www.knjizare-vulkan.rs/files/images/slike_proizvoda/363172.jpg',
  // Pocket 2021, ISBN 9782266320481
  'Dune |  | fr | book': 'https://m.media-amazon.com/images/P/2266320483.01._SCLZZZZZZZ_.jpg',
}
