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
    'Compté par le script sur la dernière minute, tous serveurs confondus. Arrivées moins départs : au-dessus de zéro, le jeu se remplit.',
  ],
  medlive: [
    'Session médiane en direct',
    'La durée du milieu : une session sur deux est plus courte, une sur deux est plus longue.',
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
    'Temps total joué dans la journée ÷ nombre de joueurs du jour.',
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
    'Nouveaux du jour revenus le lendemain ÷ nouveaux du jour. Il faut donc attendre la fin du lendemain pour l’avoir.',
  ],
  d7: [
    'Rétention J7',
    'Sur 100 nouveaux joueurs, combien reviennent une semaine plus tard, le 7e jour.',
    'Nouveaux du jour revenus 7 jours après ÷ nouveaux du jour.',
  ],
  d30: [
    'Rétention J30',
    'Sur 100 nouveaux joueurs, combien reviennent un mois plus tard, le 30e jour.',
    'Nouveaux du jour revenus 30 jours après ÷ nouveaux du jour.',
  ],
  coh: [
    'Retour des nouveaux, jour après jour',
    'Chaque ligne suit les nouveaux joueurs d’une journée : combien reviennent 1 jour après, 2 jours après, etc.',
    'Plus la case est claire, plus il y a de retours.',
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
    'Robux gagnés',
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
  devex: [
    'Estimation DevEx',
    'Ce que ces Robux vaudraient en argent si tu les convertissais avec DevEx.',
    'Au taux normal de Roblox (0,0038 $ par Robux gagné), et au taux supérieur (0,0054 $) pour les achats de joueurs américains de 18 ans et plus, quand Roblox les signale. Avant impôts et frais.',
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
    'Le repère des 50 %',
    'Roblox compare ton jeu aux jeux du même genre. 50 % est le milieu : la moitié des jeux fait mieux, l’autre moitié fait moins bien. Vert : tu es au-dessus. Rouge : tu es en dessous.',
    'La place exacte vient de Roblox. Quand le chiffre est calculé par l’appli, la place est estimée avec les deux repères connus (50 % et top 10 %), et marquée « environ ».',
  ],
  bilan: [
    'Le bilan de la journée',
    'Chez Roblox, une journée se termine à minuit UTC : 1 h du matin en France l’hiver, 2 h l’été.',
    'À ce moment-là, l’appli calcule tout avec ce que le script a compté. Le lendemain, Roblox publie ses chiffres : ils remplacent le calcul, et l’écart entre les deux s’affiche. Si l’appli est fermée à 1 h, le calcul se fait à la prochaine ouverture : rien n’est perdu.',
  ],
};
