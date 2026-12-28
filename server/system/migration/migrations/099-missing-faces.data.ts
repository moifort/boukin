type FacesByName = readonly (readonly [name: string, portraitUrl: string])[]

/** The authors of the libraries who had no face, each found by hand, matched
 *  by their books and looked at. Those who show a drawing or an emblem of
 *  their own rather than their face keep it. */
export const AUTHOR_PORTRAITS: FacesByName = [
  // their own page on Audible
  [
    'Jennifer Hartmann',
    'https://images-na.ssl-images-amazon.com/images/S/amzn-author-media-prod/9p5i1gatvs9iio5n2hk1bt5e92.jpg',
  ],
  // their own page on Audible
  [
    'Navessa Allen',
    'https://images-na.ssl-images-amazon.com/images/S/amzn-author-media-prod/3hmnkakifn3h5b8rgn6vrtqbii.jpg',
  ],
  // their own page on Audible
  [
    'L.J. Shen',
    'https://images-na.ssl-images-amazon.com/images/S/amzn-author-media-prod/h8mice5in9jjbk4oncqvtbsd40.jpg',
  ],
  // their own page on Audible
  [
    'L. K. Steven',
    'https://images-na.ssl-images-amazon.com/images/S/amzn-author-media-prod/ibb637jk70hp11dvfbk6pbd74m.jpg',
  ],
  // their own page on Audible
  [
    'Literary Queens',
    'https://images-na.ssl-images-amazon.com/images/S/amzn-author-media-prod/jr6o5o10mu11sja5dhg59peioc.jpg',
  ],
  // their own page on Audible
  ['Jean M. Auel', 'https://images-na.ssl-images-amazon.com/images/I/51BwVbufR6L.jpg'],
  // their own page on Audible
  [
    'Haylock Jobson',
    'https://images-na.ssl-images-amazon.com/images/S/amzn-author-media-prod/trtssca2b7bfl51pouofhj7po3.jpg',
  ],
  // their own page on Audible
  [
    'H. M. Wolfe',
    'https://images-na.ssl-images-amazon.com/images/S/amzn-author-media-prod/lrhtb717216noaon5mcm19bqe0.jpg',
  ],
  // their own page on Audible
  [
    'Elizabeth Day',
    'https://images-na.ssl-images-amazon.com/images/S/amzn-author-media-prod/gl3leu8840sqmaq8aqqdnav7ao.jpg',
  ],
  // their own page on Audible
  [
    'Cortney L. Winn',
    'https://images-na.ssl-images-amazon.com/images/S/amzn-author-media-prod/adh26bfvjai34kv0tp65b9vim0.jpg',
  ],
  // their own page on Audible
  [
    'Kristina Moninger',
    'https://images-na.ssl-images-amazon.com/images/S/amzn-author-media-prod/72dba26mguflb4le8tc4auhdje.jpg',
  ],
  // their own page on Audible
  ['Albert Uderzo', 'https://images-na.ssl-images-amazon.com/images/I/81B3HFbAR9L.jpg'],
  // their own page on Audible
  ['Georges Simenon', 'https://images-na.ssl-images-amazon.com/images/I/41C9FxlQSdL.jpg'],
  // their own page on Audible
  [
    'Sarah A. Parker',
    'https://images-na.ssl-images-amazon.com/images/S/amzn-author-media-prod/5tui4o1jvt5t897ueaf2muj55f.jpg',
  ],
  // their own page on Audible
  [
    'Liv Zander',
    'https://images-na.ssl-images-amazon.com/images/S/amzn-author-media-prod/m5ouup7qua83jk959qr3jgtrf2.jpg',
  ],
  // their own page on Audible
  [
    'Beth Lincoln',
    'https://images-na.ssl-images-amazon.com/images/S/amzn-author-media-prod/2uva8qe7eba7odftit94pm10r9.jpg',
  ],
  // their own page on Audible
  [
    'Kate Golden',
    'https://images-na.ssl-images-amazon.com/images/S/amzn-author-media-prod/96rmor1194brr99rps0f78rjq8.jpg',
  ],
  // their own page on Audible
  [
    'Jacqueline White',
    'https://images-na.ssl-images-amazon.com/images/S/amzn-author-media-prod/6kba1s62g4dcqnsdilk8s3c6dl.jpg',
  ],
  // their own page on Audible
  [
    'C.N. Crawford',
    'https://images-na.ssl-images-amazon.com/images/S/amzn-author-media-prod/n0d78f6pccsdmr0ip50hhip6i9.jpg',
  ],
  // their own page on Audible
  [
    'Paisley Hope',
    'https://images-na.ssl-images-amazon.com/images/S/amzn-author-media-prod/o39vj2uj1h6hmvvnl4igcnit1c.jpg',
  ],
  // their own page on Audible
  [
    'Elena Armas',
    'https://images-na.ssl-images-amazon.com/images/S/amzn-author-media-prod/euq4mbo977n7j5g76g73t4250v.jpg',
  ],
  // their own page on Audible
  [
    'Aria Ashbrook',
    'https://images-na.ssl-images-amazon.com/images/S/amzn-author-media-prod/qf3tdi81bkjnipj678fr45jqbc.jpg',
  ],
  // their own page on Audible
  [
    'Lana Ferguson',
    'https://images-na.ssl-images-amazon.com/images/S/amzn-author-media-prod/gtu9v08uvf2s2skdponnnnff7o.jpg',
  ],
  // their own page on Audible
  [
    'Ibon Martín',
    'https://images-na.ssl-images-amazon.com/images/S/amzn-author-media-prod/ijht818labb2oiql64fo0quojr.jpg',
  ],
  // their own page on Audible
  [
    'Kat T. Masen',
    'https://images-na.ssl-images-amazon.com/images/S/amzn-author-media-prod/85hguq7opd8lehkj2tkhbvnuf0.jpg',
  ],
  // their own page on Audible
  [
    'Sable Sorensen',
    'https://images-na.ssl-images-amazon.com/images/S/amzn-author-media-prod/bo1cjflf0hijnid8gmvqpc00ve.jpg',
  ],
  // their own page on Audible
  [
    'Veronica Lancet',
    'https://images-na.ssl-images-amazon.com/images/S/amzn-author-media-prod/554bore1fnp7mu1k2inv111p8d.jpg',
  ],
  // their own page on Audible
  ['Graham McNeill', 'https://images-na.ssl-images-amazon.com/images/I/41NQhqRAisL.jpg'],
  // their own page on Audible
  [
    'Katerina Autet',
    'https://images-na.ssl-images-amazon.com/images/S/amzn-author-media-prod/8l7ooaqu6ne0alhpd2blspoaed.jpg',
  ],
  // their own page on Audible
  [
    'Autumn Woods',
    'https://images-na.ssl-images-amazon.com/images/S/amzn-author-media-prod/878jjkeerbrfg6e9badc9ih018.jpg',
  ],
  // their own page on Audible
  [
    'E. Salvador',
    'https://images-na.ssl-images-amazon.com/images/S/amzn-author-media-prod/kmsblda3rj3ugl4jglq2is5mmo.jpg',
  ],
  // their own page on Audible
  [
    'Leena Kazak',
    'https://images-na.ssl-images-amazon.com/images/S/amzn-author-media-prod/31o05bkn3q9q74qgajd967u4a0.jpg',
  ],
  // their own page on Audible
  [
    'A.T. Emerald',
    'https://images-na.ssl-images-amazon.com/images/S/amzn-author-media-prod/59ni6usq1el0j4ul2qqknb8aa0.jpg',
  ],
  // their own page on Audible
  [
    'Edith Birde',
    'https://images-na.ssl-images-amazon.com/images/S/amzn-author-media-prod/20lposud0scataf8mkg67sc99e.jpg',
  ],
  // their own page on Audible
  [
    'Cara Bastone',
    'https://images-na.ssl-images-amazon.com/images/S/amzn-author-media-prod/bfhfbbe3atqtlg3sli37lldnmt.jpg',
  ],
  // their own page on Audible
  [
    'Jessica Andrews',
    'https://images-na.ssl-images-amazon.com/images/S/amzn-author-media-prod/1coe44se1141eij5rr6g7semcq.jpg',
  ],
  // their own page on Audible
  [
    'Imani Erriu',
    'https://images-na.ssl-images-amazon.com/images/S/amzn-author-media-prod/fbqttpiebeuuqkqvjsgh0hd9bj.jpg',
  ],
  // their own page on Audible
  [
    'Melissa Roehrich',
    'https://images-na.ssl-images-amazon.com/images/S/amzn-author-media-prod/8d9m6pbohk9qi20ett9krb9kt6.jpg',
  ],
  // their own page on Audible
  [
    'Mia Sheridan',
    'https://images-na.ssl-images-amazon.com/images/S/amzn-author-media-prod/7u0gd0319dl5emvv1hh2i0s6sk.jpg',
  ],
  // their own page on Audible
  [
    'Megan Shade',
    'https://images-na.ssl-images-amazon.com/images/S/amzn-author-media-prod/ig51fuq55fcfilbi5dgvbjaeg.jpg',
  ],
  // their own page on Audible
  [
    'Dani Francis',
    'https://images-na.ssl-images-amazon.com/images/S/amzn-author-media-prod/rbiuvhcrar7u0o6fe80s2mmpp6.jpg',
  ],
  // their own page on Audible
  [
    'Jane Washington',
    'https://images-na.ssl-images-amazon.com/images/S/amzn-author-media-prod/b3pl0eqdt5t47ru8u8dc0d9jq7.jpg',
  ],
  // their own page on Audible
  [
    'Kandi Steiner',
    'https://images-na.ssl-images-amazon.com/images/S/amzn-author-media-prod/36dbku6brm9tn54lbt3mclnao7.jpg',
  ],
  // their own page on Audible
  [
    'David Perlmutter',
    'https://images-na.ssl-images-amazon.com/images/S/amzn-author-media-prod/hqmgfi2bm7of8n6mqve9bmmkaj.jpg',
  ],
  // their own page on Audible
  ['Emma Flint', 'https://images-na.ssl-images-amazon.com/images/I/A1f3OJm40QL.jpg'],
  // their own page on Audible
  ['Céline Minard', 'https://images-na.ssl-images-amazon.com/images/I/B1cq8qdCL3S.jpg'],
  // their own page on Audible
  [
    'Mark Lawrence',
    'https://images-na.ssl-images-amazon.com/images/S/amzn-author-media-prod/v26erpuand6mvu4hvc25gq5c7b.jpg',
  ],
  // their own page on Audible
  ['Peter Heller', 'https://images-na.ssl-images-amazon.com/images/I/21pm7Ardd-L.jpg'],
  // Open Library, by their books
  ['Lauren Asher', 'https://covers.openlibrary.org/a/id/15258588-L.jpg'],
  // Open Library, by their books
  ['John Tiffany', 'https://covers.openlibrary.org/a/id/15111964-L.jpg'],
  // Open Library, by their books
  ['Becky Jane Fox', 'https://covers.openlibrary.org/a/id/15251780-L.jpg'],
  // Wikimedia Commons
  [
    'Jodorowsky',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Utopiales_2011_Alejandro_Jodorowsky_16_(cropped).jpg?width=400',
  ],
  // Wikimedia Commons
  [
    'Moebius',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Moebius_Lodz_2008.jpg?width=400',
  ],
  // Wikimedia Commons
  [
    'A. B. Poranek',
    'https://commons.wikimedia.org/wiki/Special:FilePath/A._B._Poranek_at_ComicCon_2026.jpg?width=400',
  ],
  // Wikimedia Commons
  [
    'Didier Conrad',
    "https://commons.wikimedia.org/wiki/Special:FilePath/Didier_Conrad,_sortie_d'Ast%C3%A9rix_chez_les_Pictes.jpg?width=400",
  ],
  // Wikimedia Commons
  [
    'René Goscinny',
    'https://commons.wikimedia.org/wiki/Special:FilePath/ReneGoscinny-StudioHarcourt-1966.png?width=400',
  ],
  // Wikimedia Commons
  [
    'Maxime Donzel',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Portrait_photographique_de_Maxime_Donzel_r%C3%A9alis%C3%A9_en_mai_2025_%C3%A0_Montpellier.jpg?width=400',
  ],
  // Wikimedia Commons
  [
    'Christin',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Pierre_Christin_photo_par_Rita_Scaglia.jpg?width=400',
  ],
  // Wikimedia Commons
  [
    'Pierre Christin',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Pierre_Christin_photo_par_Rita_Scaglia.jpg?width=400',
  ],
  // Wikimedia Commons
  [
    'Bilal',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Enki_Bilal_20100328_Salon_du_livre_de_Paris_5.jpg?width=400',
  ],
  // Wikimedia Commons
  [
    'Enki Bilal',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Enki_Bilal_20100328_Salon_du_livre_de_Paris_5.jpg?width=400',
  ],
  // Wikimedia Commons
  [
    'Luc Chomarat',
    "https://commons.wikimedia.org/wiki/Special:FilePath/Luc_Chomarat_(born_1959)_in_the_video_'Luc_Chomarat_-_Le_film_publicitaire,_chef-d'oeuvre'.png?width=400",
  ],
  // Wikimedia Commons
  [
    'Jean-Yves Ferri',
    'https://commons.wikimedia.org/wiki/Special:FilePath/FIBD_2015_Jean-Yves_Ferri.jpg?width=400',
  ],
  // Wikimedia Commons
  [
    'Paul Murray Kendall',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Paul_Murray_Kendall.jpg?width=400',
  ],
  // Wikimedia Commons
  [
    'Walter Isaacson - introduction',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Walter_Isaacson_VF_2012_Shankbone_2.JPG?width=400',
  ],
  // Wikimedia Commons
  [
    'José Marzán, Jr.',
    'https://commons.wikimedia.org/wiki/Special:FilePath/10.10.10JoseMarzanJrByLuigiNovi.jpg?width=400',
  ],
  // Wikimedia Commons
  [
    'Philippe Druillet',
    'https://commons.wikimedia.org/wiki/Special:FilePath/PhilippeDruillet-StudioHarcourt-1980.png?width=400',
  ],
  // Wikimedia Commons, C. J. Daugherty transliterated
  [
    'K. Dž. Doerti',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Paris_-_Salon_du_livre_2013_-_C._J._Daugherty_001.jpg?width=400',
  ],
  // bedetheque.com
  ['Paul Cauuet', 'https://www.bedetheque.com/media/Photos/cauuetpaul.jpg'],
  // bedetheque.com
  ['J.P. Gourmelen', 'https://www.bedetheque.com/media/Photos/Photo_1172.jpg'],
  // bedetheque.com
  ['Maurin Defrance', 'https://www.bedetheque.com/media/Photos/defrance-maurin.jpg'],
  // bedetheque.com
  ['Andrew Robinson', 'https://www.bedetheque.com/media/Photos/Photo_18505.jpg'],
  // bedetheque.com
  ['Paul Salomone', 'https://www.bedetheque.com/media/Photos/Photo_24194.jpg'],
  // IMDb
  [
    'Hanako Footman',
    'https://m.media-amazon.com/images/M/MV5BMzkzMDA3ZWUtMGQ1Yy00YjkxLWFlZTQtOGE4MTUzM2Q3MDRjXkEyXkFqcGc@._V1_UX400_.jpg',
  ],
  // IMDb
  [
    'James Waugh',
    'https://m.media-amazon.com/images/M/MV5BNjFiYWY0MjktNzg4NS00MWJiLThkNTgtMzkxM2VjN2JjNTliXkEyXkFqcGc@._V1_UX400_.jpg',
  ],
  // Penguin Random House
  ['Tom Sweterlitsch', 'https://images1.penguinrandomhouse.com/author/2150721'],
  // Pan Macmillan
  [
    'Julia May Jonas',
    'https://ik.imagekit.io/panmac/tr:f-auto,di-placeholder_portrait_aMjPtD9YZ.jpg,ar-350-531,fo-auto,w-750/contributor/43185.jpg',
  ],
  // Grove Atlantic
  [
    'Chris Offutt',
    'https://groveatlantic.com/core/wp-content/uploads/2017/09/OFFUTT-Chris-photo-by-Sandra-Dyas.jpg',
  ],
  // Wikimedia Commons, at the Manchester Museum
  [
    'Campbell Price',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Looking_at_more_cool_stuff_with_Curator_Campbell_Price_in_the_Egyptology_metal_store_%40mcrmuseum_this_morning._(29186765150).jpg?width=400',
  ],
  // the comedian's own YouTube channel
  [
    'Paul Taylor',
    'https://yt3.googleusercontent.com/wKnNPA-TIAOcsmq3fp3_g67mRjnIFwwjiHep4gDAFSKRkhSVQyC_3Mn6nncgaEzQGzrXFLpHJg=s900-c-k-c0x00ffffff-no-rj',
  ],
]

/** The narrators who had no face, told apart from their namesakes by what they
 *  play and read. */
export const NARRATOR_PORTRAITS: FacesByName = [
  // IMDb
  [
    'Tiphaine Daviot',
    'https://m.media-amazon.com/images/M/MV5BMDU4MTlkY2QtYzEzOC00YmU5LTg5ZDItNTkyNWUwNTA5ZmFjXkEyXkFqcGc@._V1_UX400_.jpg',
  ],
  // IMDb
  [
    'Peter Altschuler',
    'https://m.media-amazon.com/images/M/MV5BNDBmMGNhMTMtZjVhYi00ZDNmLThmNDQtNTI1N2Y5ZDQ2MGU0XkEyXkFqcGc@._V1_UX400_.jpg',
  ],
  // IMDb
  [
    'Saffron Coomber',
    'https://m.media-amazon.com/images/M/MV5BYzRhMzhiZGItZTA0MS00MDM3LWEwZWYtYzU1NTM1MGFmMzZhXkEyXkFqcGc@._V1_UX400_.jpg',
  ],
  // IMDb
  [
    'Matthew Forsythe',
    'https://m.media-amazon.com/images/M/MV5BNWQxM2U1NjAtMjg0ZC00ZGRlLWEyYTctNjZhNjhkMTg5ODFiXkEyXkFqcGc@._V1_UX400_.jpg',
  ],
  // IMDb
  [
    'Max Roll',
    'https://m.media-amazon.com/images/M/MV5BY2FmZTQ5M2EtNWU2OC00YTQ4LWJjYjAtM2YyYWYwNDExZGI2XkEyXkFqcGc@._V1_UX400_.jpg',
  ],
  // IMDb
  [
    'Dan John Miller',
    'https://m.media-amazon.com/images/M/MV5BNDc4MTM2NjUxOF5BMl5BanBnXkFtZTYwNDc2MTE1._V1_UX400_.jpg',
  ],
  // IMDb
  [
    'Alexandre Donders',
    'https://m.media-amazon.com/images/M/MV5BMTQ1NTI4NTU0Ml5BMl5BanBnXkFtZTgwMTkwODEwNTE@._V1_UX400_.jpg',
  ],
  // IMDb
  [
    'André Dussolier',
    'https://m.media-amazon.com/images/M/MV5BMjA2NjE4OTMyNV5BMl5BanBnXkFtZTcwNzc4NTUzOA@@._V1_UX400_.jpg',
  ],
  // IMDb
  [
    'Aedin Moloney',
    'https://m.media-amazon.com/images/M/MV5BMTA4MDFlZGMtMWNiOC00NzY3LWI4MTYtMzMxOGYwYjBjMzUxXkEyXkFqcGc@._V1_UX400_.jpg',
  ],
  // IMDb
  [
    'Cyril Guei',
    'https://m.media-amazon.com/images/M/MV5BYmE5YjBmMDYtZGNhOC00YzEwLWJjMDYtYjM3OTUwNDczMjQ2XkEyXkFqcGc@._V1_UX400_.jpg',
  ],
  // IMDb
  [
    'Hollie Taylor',
    'https://m.media-amazon.com/images/M/MV5BYjUxMTNmMDktMzY5Mi00Y2JlLWI2MTQtODA5NWI2ODFiMTkxXkEyXkFqcGc@._V1_UX400_.jpg',
  ],
  // IMDb
  [
    'Fred Sanders',
    'https://m.media-amazon.com/images/M/MV5BY2NlZDRlMDItNDI4OC00ZmQ5LTgwNWMtNjc4OTE2NDdkYzU0XkEyXkFqcGc@._V1_UX400_.jpg',
  ],
  // IMDb
  [
    'Hannah Van Der Westhuysen',
    'https://m.media-amazon.com/images/M/MV5BMjgyNDRhZjQtMzRkNS00OGE5LTkwNDEtYzRlM2UyZjQyMzg5XkEyXkFqcGc@._V1_UX400_.jpg',
  ],
  // IMDb
  [
    'Zouheïr Zerhouni',
    'https://m.media-amazon.com/images/M/MV5BNGQwM2IyNmUtMWFmNC00YmYwLWI2ZDQtM2ZjZTI5OGRhYjdmXkEyXkFqcGc@._V1_UX400_.jpg',
  ],
  // Wikimedia Commons
  [
    'Audrey Pirault',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Audrey_Pirault.jpg?width=400',
  ],
  // Wikimedia Commons
  [
    'Ṣọpẹ́ Dìrísù',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Sope_dirisu_2021_1.jpg?width=400',
  ],
  // their own site
  [
    'Shane East',
    'https://static.wixstatic.com/media/402c01_cd65afbe91f94dab84aec2133f7c8fae~mv2.png/v1/fill/w_400,h_400,al_t,q_85/a.jpg',
  ],
  // their own site
  [
    'E.M. Wylde',
    'https://static.wixstatic.com/media/8921d3_8a12b01d49584b50832ade6e9a87d62e~mv2.jpg/v1/fill/w_400,h_400,al_t,q_85/a.jpg',
  ],
  // their own site
  [
    'Zura Johnson',
    'https://static.wixstatic.com/media/9faf24_6682ff9448b04a0a96bd8f3c9a3221df~mv2.png/v1/fill/w_600,h_600,al_c,q_85/a.jpg',
  ],
  // their own site
  [
    'Samantha Brentmoor',
    'https://static.wixstatic.com/media/d7beeb_b4f9881fef794ec196b8d985c26d52a7~mv2.jpg/v1/fill/w_600,h_600,al_c,q_85/a.jpg',
  ],
  // their own site
  [
    'Alex Finke',
    'https://static.wixstatic.com/media/edf64b_a4557715ac35405a9d9c4f329b323335~mv2.jpg/v1/fill/w_600,h_600,al_t,q_85/a.jpg',
  ],
  // Wikimedia Commons, at the Manchester Museum
  [
    'Campbell Price',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Looking_at_more_cool_stuff_with_Curator_Campbell_Price_in_the_Egyptology_metal_store_%40mcrmuseum_this_morning._(29186765150).jpg?width=400',
  ],
  // the comedian's own YouTube channel
  [
    'Paul Taylor',
    'https://yt3.googleusercontent.com/wKnNPA-TIAOcsmq3fp3_g67mRjnIFwwjiHep4gDAFSKRkhSVQyC_3Mn6nncgaEzQGzrXFLpHJg=s900-c-k-c0x00ffffff-no-rj',
  ],
]
