// « C'est quoi ce chiffre ? » : une phrase pour comprendre, une pour savoir comment il est calculé.
export const HELP = {
  ccu: [
    'Joueurs en jeu',
    'Le nombre de joueurs connectés en ce moment.',
    'Le script de ton jeu envoie le compte de chaque serveur toutes les 20 secondes ; l’appli additionne. Sans le script, c’est le compteur public de Roblox.',
  ],
  serveurs: [
    'Serveurs ouverts',
    'Le nombre de parties qui tournent en ce moment.',
    'Un serveur est compté s’il a donné signe de vie dans les 2 dernières minutes.',
  ],
  flux: [
    'Arrivées et départs',
    'Combien de joueurs entrent et sortent, par minute.',
    'Compté par le script, tous serveurs confondus, même quand l’application est fermée. Quand la courbe des arrivées passe au-dessus de celle des départs, le jeu se remplit.',
  ],
  medlive: [
    'Session médiane en direct',
    'La durée du milieu, pas la moyenne : une session sur deux est plus courte, une sur deux est plus longue. En dessous, la plus courte et la plus longue.',
    'Calculée sur les sessions terminées dans les 30 dernières minutes, tous serveurs confondus. Avec moins de 10 sessions, le chiffre saute beaucoup : il est marqué « peu de données ».',
  ],
  medroblox: [
    'Session médiane (Roblox)',
    'La durée du milieu : une session sur deux est plus courte, une sur deux est plus longue.',
    'Le script n’envoie rien : c’est donc la valeur donnée par Roblox, minute par minute, lissée sur les 30 dernières. Peu de joueurs = un chiffre qui saute.',
  ],
  fps: [
    'Images par seconde du serveur',
    '60 est parfait. En dessous de 50, le jeu rame pour tout le monde.',
    'Mesuré par le script sur les 20 dernières secondes, puis valeur du milieu entre les serveurs.',
  ],
  crash: ['Serveurs plantés', 'Le nombre de serveurs tombés en panne dans la dernière heure.', 'Compté par Roblox, minute par minute.'],
  robjour: [
    'Robux du jour',
    'Ce que tes joueurs t’ont rapporté depuis le début de la journée, une fois la part de Roblox enlevée.',
    'Ventes données par Roblox heure par heure, additionnées depuis minuit UTC.',
  ],
  dau: [
    'Joueurs du jour',
    'Le nombre de joueurs différents venus dans la journée. Quelqu’un qui vient trois fois compte une fois.',
    'Le script compte chaque joueur une seule fois par jour, même s’il change de serveur.',
  ],
  nw: ['Nouveaux joueurs', 'Ceux qui viennent dans ton jeu pour la première fois.', 'Le script regarde la première visite de chaque joueur.'],
  ret: ['Joueurs qui reviennent', 'Ceux qui étaient déjà venus avant ce jour-là.', 'Joueurs du jour moins nouveaux joueurs.'],
  ses: [
    'Sessions',
    'Le nombre de parties lancées. Quelqu’un qui revient trois fois compte trois fois.',
    'Nombre d’arrivées dans tous les serveurs pendant la journée.',
  ],
  play: [
    'Temps de jeu moyen',
    'Le temps passé dans ton jeu par joueur, sur toute la journée.',
    'Temps total joué dans la journée ÷ nombre de joueurs du jour. Dans la journée en cours, il monte encore : l’appli estime où il finira d’après les jours d’avant.',
  ],
  len: [
    'Session moyenne',
    'La durée moyenne d’une partie.',
    'Temps total des sessions ÷ nombre de sessions. Quelques très longues parties suffisent à la faire monter.',
  ],
  med: [
    'Session médiane',
    'La durée du milieu : une session sur deux est plus courte, une sur deux est plus longue. Un joueur resté trois heures ne la fausse pas.',
    'Le script range chaque session par durée ; l’appli prend celle du milieu.',
  ],
  d1: [
    'Rétention J1',
    'Sur 100 nouveaux joueurs, combien reviennent le lendemain.',
    'Nouveaux de la veille déjà revenus aujourd’hui ÷ nouveaux de la veille. Le chiffre grimpe toute la journée : « prévu ce soir » estime où il finira, d’après l’heure habituelle des retours et le niveau habituel du jeu. Le lendemain, celui de Roblox prend la place.',
  ],
  d7: [
    'Rétention J7',
    'Sur 100 nouveaux joueurs, combien reviennent une semaine plus tard, le 7e jour.',
    'Nouveaux d’il y a 7 jours déjà revenus aujourd’hui ÷ nouveaux de ce jour-là. Comme la J1, elle grimpe toute la journée, puis Roblox publie la sienne.',
  ],
  d30: [
    'Rétention J30',
    'Sur 100 nouveaux joueurs, combien reviennent un mois plus tard, le 30e jour.',
    'Nouveaux du jour revenus 30 jours après ÷ nouveaux du jour.',
  ],
  coh: [
    'Retour des nouveaux, jour après jour',
    'Chaque ligne suit les nouveaux joueurs d’une journée : combien reviennent 1 jour après, 2 jours après, etc. Touche une case pour la lire en une phrase.',
    'Plus la case est claire, plus il y a de retours. « En calcul » : la journée n’est pas finie, le chiffre monte encore. La moyenne ne compte que les journées finies.',
  ],
  first: [
    'Première partie',
    'Au bout de combien de temps les nouveaux joueurs quittent ton jeu la toute première fois.',
    'Donné par Roblox, toutes les 30 secondes de jeu, sur les 7 derniers jours publiés.',
  ],
  bounce: [
    'Partis en moins d’une minute',
    'Sur 100 nouveaux joueurs, combien quittent avant une minute de jeu.',
    'Compté par le script sur la première session de chaque nouveau joueur.',
  ],
  rev: [
    'Robux des ventes',
    'Ce qui te revient, une fois la part de Roblox enlevée (30 %).',
    'Somme des ventes de la journée. Avant le chiffre officiel, l’appli additionne les ventes données par Roblox heure par heure.',
  ],
  pay: [
    'Acheteurs',
    'Le nombre de joueurs différents qui ont acheté quelque chose dans la journée.',
    'Le script compte chaque acheteur une seule fois par jour.',
  ],
  cvr: ['Taux d’acheteurs', 'Sur 100 joueurs du jour, combien achètent quelque chose.', 'Acheteurs ÷ joueurs du jour.'],
  arppu: ['Robux par acheteur', 'Ce que rapporte un acheteur en moyenne.', 'Robux gagnés ÷ nombre d’acheteurs.'],
  arpu: ['Robux par joueur', 'Ce que rapporte un joueur en moyenne, acheteur ou non.', 'Robux gagnés ÷ nombre de joueurs du jour.'],
  achats: [
    'Derniers achats',
    'Chaque pass ou produit acheté dans ton jeu, dès qu’il est vendu. « + » : ce qui te revient, une fois les 30 % de Roblox enlevés.',
    'Le script note le prix affiché. Dans certains pays, Roblox baisse les prix tout seul : « ≈ » veut dire que le montant est estimé d’après le niveau de prix du joueur. Un achat fait sur la page du jeu, un serveur privé ou un abonnement n’apparaît pas ici ; il est dans les totaux de Roblox.',
  ],
  rew: [
    'Récompenses créateur',
    'Des Robux que Roblox te donne en plus de tes ventes, quand les bons joueurs restent dans ton jeu.',
    '5 Robux par jour pour chaque dépensier actif (au moins 9,99 $ dépensés sur Roblox en 60 jours) qui joue 10 minutes, si ton jeu est dans les trois premiers qu’il lance ce jour-là. Et 35 % des premiers achats des joueurs que tu amènes sur Roblox, si ton compte est vérifié et que ton jeu garde 100 joueurs par jour en moyenne. Compté par Roblox, publié un à deux jours après, bloqué 60 jours.',
  ],
  tot: [
    'Total gagné',
    'Tes ventes et tes récompenses créateur, ensemble.',
    'Les ventes sont comptées une fois la part de Roblox enlevée. Un « ≈ » devant le total veut dire que Roblox n’a pas donné les récompenses et que l’appli les estime.',
  ],
  devex: [
    'Estimation DevEx',
    'Ce que ces Robux vaudraient en argent si tu les convertissais avec DevEx.',
    'Ventes et récompenses créateur, au taux normal de Roblox (0,0038 $ par Robux gagné), et au taux supérieur (0,0054 $) pour les achats de joueurs américains de 18 ans et plus, quand Roblox les signale. Avant impôts et frais.',
  ],
  ptr: [
    'Clics depuis l’accueil',
    'Sur 100 personnes à qui Roblox montre ton jeu dans les recommandations de l’accueil, combien le lancent. C’est ton icône et ton titre qui jouent.',
    'Donné par Roblox. Le script ne peut pas le calculer : il ne voit pas l’accueil.',
  ],
  peak: ['Pic de joueurs', 'Le plus grand nombre de joueurs présents en même temps.', 'Relevé par Roblox.'],
  mau: ['Joueurs du mois', 'Le nombre de joueurs différents venus dans les 30 derniers jours.', 'Donné par Roblox.'],
  stick: [
    'Fidélité',
    'La part des joueurs du mois présents un jour donné. Plus elle est haute, plus ils viennent souvent.',
    'Joueurs du jour ÷ joueurs du mois, donné par Roblox.',
  ],
  src: ['D’où viennent les joueurs', 'Par quel chemin ils sont arrivés dans ton jeu.', 'Donné par Roblox. Le script ne peut pas le savoir.'],
  imp: [
    'Personnes qui ont vu ton jeu',
    'Le nombre de personnes à qui Roblox a montré ton jeu, et la part qui l’a lancé.',
    'Nouveaux joueurs arrivés par ce chemin ÷ personnes qui l’ont vu par ce chemin.',
  ],
  note: [
    'La note de potentiel',
    'Une note sur 100 pour décider après 3 jours de pub : continuer, corriger ou arrêter. 50 est le jeu du milieu de ton genre, 90 le début des 10 % meilleurs.',
    'Temps de jeu 25 points, retours 25, début de partie 20, clics 10, argent 10, amis 10. Chaque sujet reçoit sa place parmi les jeux du même genre, et la note est leur moyenne. Un sujet sans assez de joueurs ne compte pas. L’appli prend les derniers jours jusqu’à réunir 1 000 nouveaux joueurs, 3 jours au plus (7 si le jeu est petit). Roblox ne publie aucun poids : ces points sont un choix, calculé par du code et non par une IA.',
  ],
  minia: [
    'Tes miniatures',
    'Une annonce montre une miniature. Son CTR dit combien de personnes cliquent quand elles la voient.',
    'CTR = clics ÷ impressions. Une même image utilisée dans plusieurs campagnes est réunie. « La meilleure » n’est écrit que si l’écart est trop grand pour être du hasard, et jamais sous 1 000 impressions.',
  ],
  miniahome: [
    'Tes miniatures sur l’accueil',
    'Quand ton jeu a plusieurs miniatures, Roblox les essaie lui-même sur l’accueil. C’est gratuit, et séparé des pubs.',
    'Vraies parties ÷ affichages, donné par Roblox. Une « vraie partie » est assez longue pour compter : c’est plus exigeant qu’un clic.',
  ],
  adUsd: [
    'Dépensé en pub',
    'Ce que toutes tes campagnes ont coûté sur la période.',
    'Donné par Roblox en dollars, y compris pour la journée en cours.',
  ],
  adVue: [
    'Impressions',
    'Combien de fois tes pubs se sont affichées. La même personne peut les voir plusieurs fois.',
    'Donné par Roblox, presque en direct.',
  ],
  adClic: ['Clics', 'Combien de fois quelqu’un a touché ta pub. Tous ne lancent pas le jeu ensuite.', 'Donné par Roblox, presque en direct.'],
  adCtr: ['CTR, le taux de clic', 'Sur 100 affichages de la pub, combien de clics. C’est la miniature qui joue.', 'Clics ÷ impressions.'],
  adNew: [
    'Joueurs venus des pubs',
    'Les nouveaux joueurs arrivés en cliquant sur une pub.',
    'Nouveaux joueurs dont le chemin d’arrivée est « Publicités ». Roblox le publie le lendemain, souvent vers 18 h.',
  ],
  adCpn: [
    'Prix d’un nouveau joueur',
    'Ce que coûte chaque nouveau joueur amené par les pubs.',
    'Dépense ÷ nouveaux joueurs venus des pubs, sur les jours déjà publiés.',
  ],
  pub: [
    'Publicités',
    'Ce que tes pubs ont coûté et ce qu’elles ont ramené.',
    'Coût par nouveau joueur = dépense ÷ nouveaux joueurs arrivés par les pubs.',
  ],
  vote: [
    'Avis',
    'La part de pouces verts parmi tous les votes.',
    'Pouces verts ÷ (pouces verts + pouces rouges). Roblox ne donne que le total du moment : l’appli garde un relevé par jour.',
  ],
  bench: [
    'Les couleurs et le repère des 50 %',
    'Roblox compare ton jeu aux jeux du même genre. 50 % est le milieu : la moitié des jeux fait mieux, l’autre moitié moins bien. Rouge : tu en es loin. Orange : en dessous. Jaune : presque. Vert clair : au-dessus. Vert foncé : dans les 10 % meilleurs.',
    'Les deux repères (50 % et top 10 %) viennent de Roblox, jour par jour. Ta place est calculée entre les deux et marquée « environ », sauf quand Roblox donne la place exacte et qu’elle va avec ses propres repères.',
  ],
  precision: [
    'L’appli apprend de ses écarts',
    'Le script compte presque comme Roblox, mais pas tout à fait. L’appli mesure cet écart chaque jour et s’en sert pour se corriger.',
    'Quand Roblox publie une journée, l’appli la compare à son propre calcul. Un écart qui se répète est corrigé les jours suivants, sur les journées pas encore publiées et sur la prévision de ce soir. « Ce soir » dit de combien cette prévision peut encore se tromper. Une prévision s’appuie aussi sur les heures habituelles du jeu, en semaine et le week-end : plus il y a de journées finies, plus elle est juste.',
  ],
  bilan: [
    'Le bilan de la journée',
    'Chez Roblox, une journée se termine à minuit UTC : 1 h du matin en France l’hiver, 2 h l’été.',
    'Toute la journée, l’appli calcule en direct avec ce que le script compte. À minuit UTC, le chiffre est figé. Le lendemain, Roblox publie ses chiffres : ils remplacent le calcul, et l’écart entre les deux s’affiche. Si l’appli est fermée à 1 h, le calcul se fait à la prochaine ouverture : rien n’est perdu.',
  ],
  path: [
    'Le parcours d’un nouveau joueur',
    'Ce que deviennent ceux qui lancent ton jeu pour la première fois : combien restent, puis combien reviennent.',
    'Tout vient de Roblox : nouveaux joueurs de la période, durée de leur première partie (7 derniers jours publiés), puis rétention J1 et J7. Chaque ligne est une part des nouveaux joueurs.',
  ],
  funnel: [
    'Un funnel',
    'Les étapes que ton jeu envoie à Roblox, dans l’ordre. Entre deux étapes, l’appli montre combien de joueurs s’arrêtent : c’est là qu’il faut travailler.',
    'Donné par Roblox, avec une ou deux heures de retard. Un joueur compte une fois par étape.',
  ],
  event: [
    'Un événement du jeu',
    'Un moment que ton jeu signale lui-même à Roblox, par exemple « partie gagnée ».',
    'Nombre de fois où il s’est produit, donné par Roblox.',
  ],
  algo: [
    'L’accueil de Roblox',
    'Le nombre de personnes à qui Roblox a montré ton jeu dans les recommandations de l’accueil. S’il monte, c’est que l’algorithme pousse ton jeu.',
    'Roblox classe les jeux avec ce que font les joueurs venus de l’accueil : cliquent-ils, restent-ils, reviennent-ils ? Ceux qui arrivent par les pubs, la recherche ou les amis ne comptent pas dans ce classement.',
  ],
  algo2: [
    'Les autres signaux',
    'Roblox les regarde aussi, mais ils pèsent moins : vraies parties, jours joués entre amis, jours d’achat et Robux dépensés.',
    'Moyenne par joueur venu de l’accueil. Une « vraie partie » est une partie assez longue pour compter ; « entre amis » : rejoints, invités ou en serveur privé.',
  ],
  s60: [
    'Partis avant 1 minute',
    'Sur 100 joueurs venus de l’accueil, combien quittent leur première partie avant une minute. Ici, plus c’est bas, mieux c’est.',
    'Donné par Roblox. C’est l’un des quatre signaux qui pèsent le plus.',
  ],
  s180: [
    'Partis entre 1 et 3 minutes',
    'Sur 100 joueurs venus de l’accueil, combien quittent leur première partie entre une et trois minutes.',
    'Donné par Roblox, sans repère pour comparer. Plus c’est bas, mieux c’est.',
  ],
  sPt1: [
    'Temps de jeu, 1er jour',
    'Le temps passé dans ton jeu le premier jour par un joueur venu de l’accueil.',
    'Donné par Roblox, qui compte 60 minutes au plus par jour et par joueur.',
  ],
  sPt7: [
    'Temps de jeu, jours 2 à 7',
    'Le temps passé en tout pendant les 6 jours qui suivent la découverte.',
    'Donné par Roblox. Ceux qui ne reviennent pas comptent zéro.',
  ],
  sPt28: [
    'Temps de jeu, jours 8 à 28',
    'Le temps passé en tout entre le 8e et le 28e jour.',
    'Donné par Roblox, disponible 28 jours après les premières arrivées.',
  ],
  sPd7: [
    'Jours joués, jours 2 à 7',
    'Sur les 6 jours qui suivent la découverte, combien de jours un joueur revient.',
    'Donné par Roblox. 0,2 veut dire qu’un joueur sur cinq revient un jour.',
  ],
  sPd28: [
    'Jours joués, jours 8 à 28',
    'Sur ces 21 jours, combien de jours un joueur revient.',
    'Donné par Roblox, disponible 28 jours après les premières arrivées.',
  ],
};
