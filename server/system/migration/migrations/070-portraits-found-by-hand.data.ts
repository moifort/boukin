/** The faces found by hand for narrators and authors of a library, each
 *  checked to be the person who reads or wrote its books (same name, a voice,
 *  stage or writing career that matches) and validated by the user. Keyed by
 *  the name the books give; the source of each is noted above it. */
export const NARRATOR_PORTRAITS: readonly (readonly [name: string, portraitUrl: string])[] = [
  // Podium, narrator page
  ['Adam Verner', 'https://assets.podiumentertainment.com/medium/narrator_headshots/165.jpg'],
  // Wikipedia, Quebec actor
  [
    'Albert Millaire',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Albert_Millaire_dehors_la_th%C3%A9%C3%A2tre_Outremont_%28cropped%29.jpg?width=400',
  ],
  // Soundbooth Theater, team page
  [
    'Annie Ellicott',
    'https://soundbooththeater.com/wp-content/uploads/2019/06/annie-ellicott-1.jpg',
  ],
  // rsdoublage.com, dubbing directory
  ['Arnauld Le Ridant', 'https://www.rsdoublage.com/comediens/le_ridant_arnauld.jpg'],
  // rsdoublage.com, dubbing directory
  ['Audrey Sourdive', 'https://www.rsdoublage.com/comediens/sourdive_audrey.jpg'],
  // Nawak, casting directory
  ['Barthélemy Heran', 'https://api.nawak.me/render/555988/w800'],
  // audiolib.fr, the publisher's reader page
  [
    'Benjamin Jungers',
    'https://media.hachette.fr/fit-in/360x360/imgAuteur/478/000000147902_L_Benjamin_Jungers_pour_cyclade.jpg?source=web',
  ],
  // Wikipedia, the author reads his own book
  [
    'Bernard Werber',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Bernard_WERBER_par_Michel_Restany.jpg?width=400',
  ],
  // Wikidata, the historian reads his own book
  [
    'Bruno Dumézil',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Bruno_Dum%C3%A9zil.jpg?width=400',
  ],
  // Agence Gaillard, Quebec agency
  [
    'Bruno Marcil',
    'https://www.agencegaillard.com/uploads/1/2/0/5/120511207/principale-2-1_orig.jpg',
  ],
  // Nawak, casting directory
  ['Cédric Dumond', 'https://api.nawak.me/render/86445/w800'],
  // own website
  [
    'Charlotte Gagnor',
    'https://charlottegagnor.wordpress.com/wp-content/uploads/2023/01/img_0412-r.jpg?w=600',
  ],
  // Wikipedia, Comédie-Française actor
  ['Christian Gonon', 'https://commons.wikimedia.org/wiki/Special:FilePath/Gonon2.jpg?width=400'],
  // audiolib.fr, the publisher's reader page
  [
    'Christophe Montenez',
    'https://media.hachette.fr/fit-in/360x360/imgAuteur/478/000000337455_L_istopheMontenez_jpg-f79fd32b2b6aeaa0caf44763c9d471cb-2022-02-09-17-38-21-500.jpg?source=web',
  ],
  // audiolib.fr, the publisher's reader page
  [
    'Cyril Romoli',
    'https://media.hachette.fr/fit-in/360x360/imgAuteur/478/000000307569_L_Cyril_Romoli_jpg-4e8bcd68b56c6ebc68a59c5866f96e72-2020-06-29-16-38-24-021.jpg?source=web',
  ],
  // audiolib.fr, the publisher's reader page
  [
    'Damien Witecka',
    'https://media.hachette.fr/fit-in/360x360/imgAuteur/478/000000293096_L_Witecka.JPG?source=web',
  ],
  // Wikipedia, actor and narrator
  [
    'Dennis Boutsikaris',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Dennis_Boutsikaris_(24626828952)_(cropped).jpg?width=400',
  ],
  // Wikipedia, Quebec actress
  [
    'Dorothée Berryman',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Doroth%C3%A9e_Berryman%2C%28cropped%29.jpg?width=400',
  ],
  // rsdoublage.com, dubbing directory
  ['Emmanuel Lemire', 'https://www.rsdoublage.com/comediens/lemire_emmanuel.jpg'],
  // rsdoublage.com, dubbing directory
  ['Féodor Atkine', 'https://www.rsdoublage.com/comediens/atkine_feodor.jpg'],
  // audiolib.fr, the publisher's reader page
  [
    'Florian Wormser',
    'https://media.hachette.fr/fit-in/360x360/imgAuteur/478/000000350833_L_F__Wormser_2_jpg-12b62982b4468633ea150a93d26b3bcf-2022-10-10-16-00-37-755.jpg?source=web',
  ],
  // audiolib.fr, the publisher's reader page
  [
    'François Montagut',
    'https://media.hachette.fr/fit-in/360x360/imgAuteur/478/000000088738_L_francois.jpg?source=web',
  ],
  // VOolume, the publisher
  ['Frédéric Kneip', 'https://voolume.fr/wp-content/uploads/2026/07/Frederic-Kneip-V2-468x468.jpg'],
  // rsdoublage.com, as Gary Renna (Nawak lists both names)
  ['Gary Fossier-Renna', 'https://www.rsdoublage.com/comediens/renna_gary.jpg'],
  // rsdoublage.com, dubbing directory
  ['Gary Renna', 'https://www.rsdoublage.com/comediens/renna_gary.jpg'],
  // audiolib.fr, the publisher's reader page
  [
    'Grégory Gadebois',
    'https://media.hachette.fr/fit-in/360x360/imgAuteur/478/000000162888_L_Gadebois+pour+cyclade.jpg?source=web',
  ],
  // own website
  [
    'Heath Miller',
    'https://images.squarespace-cdn.com/content/v1/5765cf56f7e0ab30ce6f66a1/ab55ca61-7c5d-47a9-b3dd-f586fac56fe4/heef.jpg?format=750w',
  ],
  // audiolib.fr, the publisher's reader page
  [
    'Jean-Christophe Lebert',
    'https://media.hachette.fr/fit-in/360x360/imgAuteur/478/000000089677_L__lebert_2016_ng_jpg-d2a927b9e64a692961e4f0529c7cb4b6-2022-11-22-18-36-05-176.jpg?source=web',
  ],
  // Wikipedia, French actor
  [
    'Jean-Yves Berteloot',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Jean-Yves_Berteloot.jpg?width=400',
  ],
  // Soundbooth Theater, founder
  ['Jeff Hays', 'https://soundbooththeater.com/wp-content/uploads/2019/06/Jeff-Hays-Headshot.jpeg'],
  // Agence Anne-Claire Chaffard
  ['Jérome Fonlupt', 'https://diffusionph.cccommunication.biz//jpgok/RepBR/569/5692_31.jpg'],
  // Wikidata, dubbing actor
  [
    'Jérôme Pauwels',
    'https://commons.wikimedia.org/wiki/Special:FilePath/J%C3%A9r%C3%B4me_Pauwels.jpg?width=400',
  ],
  // rsdoublage.com, dubbing directory
  ['Julien Chatelet', 'https://www.rsdoublage.com/comediens/chatelet_julien.jpg'],
  // rsdoublage.com, dubbing directory
  ['Kelly Marot', 'https://www.rsdoublage.com/comediens/marot_kelly.jpg'],
  // audiolib.fr, the publisher's reader page
  [
    'Laurent Natrella',
    'https://media.hachette.fr/fit-in/360x360/imgAuteur/478/000000301987_L_LAURENT_0836_HD_jpg-074ade092eff2ee9b9db0b1bfee86f16-2023-11-10-12-04-25-463.jpg?source=web',
  ],
  // rsdoublage.com, dubbing directory
  ['Laurent Pasquier', 'https://www.rsdoublage.com/comediens/pasquier_laurent.jpg'],
  // audiolib.fr, the publisher's reader page
  [
    'Lemmy Constantine',
    'https://media.hachette.fr/fit-in/360x360/imgAuteur/478/LemmyConstantine.jpg?source=web',
  ],
  // rsdoublage.com, dubbing directory
  ['Léovanie Raud', 'https://www.rsdoublage.com/comediens/raud_leovanie.jpg'],
  // CastingCall, French voice actor
  ['Luc de Villars', 'https://images.castingcall.club/user_images/68243-luc-de-villars.jpg'],
  // rsdoublage.com, dubbing directory
  ['Marie Bouvier', 'https://www.rsdoublage.com/comediens/bouvier_marie.jpg'],
  // rsdoublage.com, dubbing directory
  ['Marie-Eve Dufresne', 'https://www.rsdoublage.com/comediens/dufresne_marie_eve.jpg'],
  // Voxingpro, voice-over directory
  [
    'Matthieu Dahan',
    'https://app.voxingpro.com/cdn/storage/medias/MAxWW2Dy5ZXKi637f/imgix/avatar.jpeg?fit=crop&crop=faces&w=600&h=600',
  ],
  // Podium, narrator page
  ['Michael Gallagher', 'https://assets.podiumentertainment.com/medium/narrator_headshots/580.jpg'],
  // Nawak, casting directory (Lyon)
  ['Michaël Maïno', 'https://api.nawak.me/render/183201/w800'],
  // TMDB, actress and French voice of Sharon Stone
  ['Micky Sebastian', 'https://image.tmdb.org/t/p/w500/8cJlKdQHg12sZupNhOPm9W6PBGm.jpg'],
  // rsdoublage.com, dubbing directory
  ['Nicolas Djermag', 'https://www.rsdoublage.com/comediens/djermag_nicolas.jpg'],
  // rsdoublage.com, dubbing directory
  ['Nicolas Justamon', 'https://www.rsdoublage.com/comediens/justamon_nicolas.jpg'],
  // Unifrance directory
  [
    'Nicolas Planchais',
    'https://medias.unifrance.org/medias/123/87/153467/format_page/nicolas-planchais.jpg',
  ],
  // rsdoublage.com, dubbing directory
  ['Ninon Moreau', 'https://www.rsdoublage.com/comediens/moreau_ninon.jpg'],
  // Agence Bagoe
  ['Pascal Gimenez', 'https://diffusionph.cccommunication.biz/jpgok/RepGR/543/543100_16.jpg'],
  // Wikipedia, American actor
  [
    'Patrick Warburton',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Patrick_Warburton_%2853630834707%29.jpg?width=400',
  ],
  // rsdoublage.com, dubbing directory
  ['Paul Bertin-Hugault', 'https://www.rsdoublage.com/comediens/bertin_hugault_paul.jpg'],
  // audiolib.fr, the publisher's reader page
  [
    'Philippe Sollier',
    'https://media.hachette.fr/fit-in/360x360/imgAuteur/478/000000091344_L_sollier+pour+cyclade.jpg?source=web',
  ],
  // audiolib.fr, the publisher's reader page
  [
    'Philippe Spiteri',
    'https://media.hachette.fr/fit-in/360x360/imgAuteur/478/000000290506_L_Philippe_Spiteri.JPG?source=web',
  ],
  // rsdoublage.com, dubbing directory
  ['Pierre Forest', 'https://www.rsdoublage.com/comediens/forest_pierre.jpg'],
  // rsdoublage.com, dubbing directory
  ['Pierre-Henri Prunel', 'https://www.rsdoublage.com/comediens/prunel_pierre_henri.jpg'],
  // TMDB, actor and narrator of the Bobiverse
  ['Ray Porter', 'https://image.tmdb.org/t/p/w500/AsTrRNAZzYYF0nYkZzGiO0kAGbr.jpg'],
  // Agence Anne-Claire Chaffard
  ['Renaud Dehesdin', 'https://diffusionph.cccommunication.biz//jpgok/RepBR/730/730605_21.jpg'],
  // Macmillan, narrator page
  [
    'Richard Ferrone',
    'https://mpd-biblio-authors.imgix.net/3884295.jpg?fit=crop&crop=faces&w=580&h=580',
  ],
  // Nawak, casting directory (Lyon)
  ['Sébastien Mortamet', 'https://api.nawak.me/render/485534/w800'],
  // Nawak, casting directory (Beersel)
  ['Stefan Sattler', 'https://api.nawak.me/render/538458/w800'],
  // rsdoublage.com, dubbing directory
  ['Stéphane Ronchewski', 'https://www.rsdoublage.com/comediens/ronchewski_stephane.jpg'],
  // audiolib.fr, the publisher's reader page
  [
    'Steve Driesen',
    'https://media.hachette.fr/fit-in/360x360/imgAuteur/478/000000301658_L_DSC0157_jpg-23d3a14e82f0055f8350c716aa1a1e95-2020-03-17-13-08-48-630.jpg?source=web',
  ],
  // rsdoublage.com, dubbing directory
  ['Sylvain Agaësse', 'https://www.rsdoublage.com/comediens/agaesse_sylvain.jpg'],
  // audiolib.fr, the publisher's reader page
  [
    'Thibault de Montalembert',
    'https://media.hachette.fr/fit-in/360x360/imgAuteur/478/000000078724_L_montalemebertpourcyclade.jpg?source=web',
  ],
  // audiolib.fr, the publisher's reader page
  [
    'Thibaut Delmotte',
    'https://media.hachette.fr/fit-in/360x360/imgAuteur/478/000000366579_L_hibaut_Delmotte_jpg-5465bcbc658389e899968accfabbaa33-2023-02-16-10-54-50-526.jpg?source=web',
  ],
  // audiolib.fr, the publisher's reader page
  [
    'Thierry Blanc',
    'https://media.hachette.fr/fit-in/360x360/imgAuteur/478/000000257992_L_Thierry+Blanc.jpeg?source=web',
  ],
  // rsdoublage.com, dubbing directory
  ['Thomas Dormoy', 'https://www.rsdoublage.com/comediens/dormoy_thomas.jpg'],
  // Macmillan, author page
  [
    'Travis Baldree',
    'https://mpd-biblio-authors.imgix.net/200102128.jpg?fit=crop&crop=faces&w=580&h=580',
  ],
  // rsdoublage.com, dubbing directory
  ['Vincent de Boüard', 'https://www.rsdoublage.com/comediens/de_bouard_vincent.jpg'],
  // audiolib.fr, the publisher's reader page
  [
    'Vincent Schmitt',
    'https://media.hachette.fr/fit-in/360x360/imgAuteur/478/000000121656_L_vincent_schmitt.jpg?source=web',
  ],
  // Nawak, casting directory (Lyon)
  ['Yannick Rosset', 'https://api.nawak.me/render/1205418/w800'],
]

export const AUTHOR_PORTRAITS: readonly (readonly [name: string, portraitUrl: string])[] = [
  // Wikipedia
  [
    'Aldous Huxley',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Aldous_Huxley_-_photo_Henri_Manuel.jpg?width=400',
  ],
  // Goodreads, author page
  ['Amy Wallace', 'https://images.gr-assets.com/authors/1721065344p8/17707619.jpg'],
  // Wikipedia
  [
    'Ashlee Vance',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Ashlee_Vance.gk.jpg?width=400',
  ],
  // Wikipedia
  [
    'Brandon Sanderson',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Brandon_Sanderson_-_Lucca_Comics_%26_Games_2016.jpg?width=400',
  ],
  // Wikipedia
  [
    'Brent Weeks',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Brent_Weeks_%286737456579%29.jpg?width=400',
  ],
  // Goodreads, author page
  ["Bryce O'Connor", 'https://images.gr-assets.com/authors/1641247663p8/14685175.jpg'],
  // Wikipedia
  [
    'Christopher Robert Cargill',
    'https://commons.wikimedia.org/wiki/Special:FilePath/C._Robert_Cargill_%26_Ryan_Harrison_-_Fantastic_Fest_2009_%28cropped%29.jpg?width=400',
  ],
  // Goodreads, author page
  ['Dem Mikhailov', 'https://images.gr-assets.com/authors/1577024718p8/19809822.jpg'],
  // Wikipedia
  [
    'Douglas Adams',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Douglas_adams_portrait_cropped.jpg?width=400',
  ],
  // Goodreads, author page
  ['Élie Barbati', 'https://images.gr-assets.com/authors/1757499396p8/22578373.jpg'],
  // Goodreads, author page
  ['Evan Winter', 'https://images.gr-assets.com/authors/1506183476p8/17087338.jpg'],
  // Goodreads, author page
  ['Guy-Roger Duvert', 'https://images.gr-assets.com/authors/1728376968p8/18816843.jpg'],
  // Wikipedia
  [
    'H. P. Lovecraft',
    'https://commons.wikimedia.org/wiki/Special:FilePath/H._P._Lovecraft%2C_June_1934.jpg?width=400',
  ],
  // Wikipedia
  [
    'Isabelle Filliozat',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Isabelle_Filliozat_1.jpg?width=400',
  ],
  // Goodreads, author page
  ['Kenny Gould', 'https://images.gr-assets.com/authors/1756834579p8/20159343.jpg'],
  // Wikipedia
  [
    'Kevin J. Anderson',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Kevin_J._Anderson_2023.jpg?width=400',
  ],
  // Wikipedia
  [
    'Kim Stanley Robinson',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Kim_Stanley_Robinson_by_Gage_Skidmore_2.jpg?width=400',
  ],
  // Goodreads, author page
  ['Michael Atamanov', 'https://images.gr-assets.com/authors/1443021961p8/14386306.jpg'],
  // Goodreads, author page
  ['Michel Robert', 'https://images.gr-assets.com/authors/1631353495p8/220984.jpg'],
  // Wikipedia
  [
    'Peter F. Hamilton',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Peter_F._Hamilton_at_MCM_Comic_Con_London%2C_May_2025_02.jpg?width=400',
  ],
  // Wikipedia
  [
    'Peter V. Brett',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Peter_V._Brett_by_Gage_Skidmore.jpg?width=400',
  ],
  // Wikipedia
  [
    'Pierre Bordage',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Bordage4002_web.jpg?width=400',
  ],
  // Goodreads, author page
  ['Pierre Raufast', 'https://images.gr-assets.com/authors/1552851950p8/11752169.jpg'],
  // Goodreads, author page
  ['Raymond E. Feist', 'https://images.gr-assets.com/authors/1637464743p8/8588.jpg'],
  // Goodreads, author page
  ['RR Haywood', 'https://images.gr-assets.com/authors/1722855019p8/6447537.jpg'],
  // Wikipedia
  [
    'Stéphane Beauverger',
    'https://commons.wikimedia.org/wiki/Special:FilePath/St%C3%A9phane_Beauverger-Imaginales_2010.jpg?width=400',
  ],
  // Goodreads, author page
  ['Vasily Mahanenko', 'https://images.gr-assets.com/authors/1542350324p8/13817015.jpg'],
  // Wikipedia
  [
    'Walter Isaacson',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Walter_Isaacson_VF_2012_Shankbone_2.JPG?width=400',
  ],
  // Wikipedia
  [
    'Yuval Noah Harari',
    'https://commons.wikimedia.org/wiki/Special:FilePath/MKr364751_Yuval_Noah_Harari_%28Frankfurter_Buchmesse_2024%29.jpg?width=400',
  ],
]
