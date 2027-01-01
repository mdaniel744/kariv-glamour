import { guideTopic } from './topics.js';
import { getResearchArticle } from './articles.js';

// French and Spanish editorial copy keyed to the same research and model
// families as the original guides. Never derive a model's specs from its name.
const history = {
  rolex: ['La Datejust apparaît en 1945, la Submariner en 1953 et la GMT-Master en 1955. Ces trois lignées répondent à des besoins différents, du calendrier à la plongée et à la lecture d’un second fuseau.', 'El Datejust apareció en 1945, el Submariner en 1953 y el GMT-Master en 1955. Cada familia responde a una necesidad distinta, desde consultar la fecha hasta bucear o leer un segundo huso horario.'],
  patekPhilippe: ['La Nautilus entre au catalogue en 1976 et l’Aquanaut en 1997. Leur place parmi les montres de sport se comprend mieux en les comparant aux lignes habillées et aux calendriers de la manufacture.', 'El Nautilus llegó al catálogo en 1976 y el Aquanaut en 1997. Estas líneas deportivas conviven con relojes de vestir y complicaciones de calendario.'],
  omega: ['Chez Omega, l’échappement Co-Axial décrit un mécanisme. La certification Master Chronometer, lancée en 2015, concerne des contrôles de performance. Les deux mentions ne sont pas interchangeables.', 'En Omega, el escape Co-Axial describe un mecanismo. La certificación Master Chronometer, introducida en 2015, se refiere a pruebas de rendimiento. Son conceptos distintos.'],
  cartier: ['La Santos remonte à 1904 et la Tank à 1917. Pour comparer leurs boîtiers carrés ou rectangulaires, la longueur et la largeur prises ensemble sont plus utiles qu’un diamètre isolé.', 'El Santos se remonta a 1904 y el Tank a 1917. Para comparar sus cajas cuadradas o rectangulares conviene conocer tanto la longitud como la anchura.'],
  hublot: ['En 1980, Hublot commence à marier des matériaux contrastés. La Big Bang de 2005 reprend ce parti pris. La matière de la lunette et celle du boîtier peuvent varier selon la référence.', 'La combinación de materiales marcó los inicios de Hublot en 1980 y el lanzamiento del Big Bang en 2005. Comprueba por separado el material del bisel y de la caja.'],
  breitling: ['En 1952, Breitling développe la Navitimer à la demande de l’association de pilotes AOPA. Sa règle à calcul circulaire explique les nombreuses échelles du cadran.', 'Breitling desarrolló el Navitimer en 1952 a petición de la asociación de pilotos AOPA. La regla de cálculo circular explica las múltiples escalas de su esfera.'],
  audemarsPiguet: ['La Royal Oak de Gérald Genta date de 1972. En 1993, Emmanuel Gueit en propose une interprétation plus imposante avec la Royal Oak Offshore.', 'El Royal Oak de Gérald Genta data de 1972. En 1993 Emmanuel Gueit presentó una interpretación más robusta, el Royal Oak Offshore.'],
  grandSeiko: ['En 2004, Grand Seiko introduit le calibre 9R Spring Drive. Un ressort moteur fournit l’énergie et une régulation électronique contrôle la marche.', 'En 2004 Grand Seiko presentó el calibre 9R Spring Drive. Un muelle real aporta la energía y la regulación electrónica controla la marcha.'],
  iwc: ['Florentine Ariosto Jones fonde IWC à Schaffhouse en 1868. Les lignes Pilot’s Watches, Portugieser et Ingenieur ont ensuite développé des proportions et des cadrans bien distincts.', 'Florentine Ariosto Jones fundó IWC en Schaffhausen en 1868. Las familias Pilot’s Watches, Portugieser e Ingenieur desarrollaron diseños y proporciones muy distintos.'],
  jaegerLeCoultre: ['La Reverso date de 1931. En 1994, la Duoface met à profit les deux faces du boîtier pour afficher deux heures. Toutes les Reverso ne possèdent donc pas deux cadrans.', 'El Reverso nació en 1931. En 1994 el Duoface aprovechó las dos caras de la caja para mostrar dos horas. No todos los Reverso tienen dos esferas.'],
  tagHeuer: ['La Carrera apparaît en 1963 et la Formula 1 en 1986. Chacune a connu plusieurs générations de mouvements. Les Connected ont en plus des exigences de compatibilité logicielle.', 'El Carrera apareció en 1963 y el Formula 1 en 1986. Cada colección abarca varias generaciones de movimientos. La familia Connected también depende de la compatibilidad del software.'],
  tudor: ['La marque Tudor est enregistrée en 1926 pour Hans Wilsdorf. La société Montres Tudor S.A. est fondée en 1946. Ces deux dates décrivent deux étapes différentes de son histoire.', 'La marca Tudor se registró para Hans Wilsdorf en 1926. La sociedad Montres Tudor S.A. se fundó en 1946. Las fechas corresponden a dos hitos distintos.'],
  panerai: ['Les lignes Radiomir et Luminor évoquent les instruments de marine de Panerai. Le pont protège-couronne a été breveté en 1956. Les collections civiles sont apparues en 1993.', 'Radiomir y Luminor recuerdan los instrumentos navales de Panerai. El puente protector de la corona se patentó en 1956 y las colecciones civiles llegaron en 1993.'],
  bvlgari: ['Les créations Tubogas de la lignée Serpenti remontent à 1948. Le bracelet souple fait partie du dessin de la montre, alors que la famille Octo privilégie la géométrie du boîtier.', 'Las creaciones Tubogas de la línea Serpenti se remontan a 1948. El brazalete flexible forma parte del diseño del reloj, mientras que la familia Octo destaca por la geometría de la caja.'],
  girardPerregaux: ['Girard-Perregaux fait remonter son histoire à 1791. Les Trois Ponts témoignent de son travail au XIXᵉ siècle. La Laureato arrive en 1975 avec un bracelet intégré.', 'Girard-Perregaux sitúa sus orígenes en 1791. Los Tres Puentes reflejan su trabajo del siglo XIX. El Laureato apareció en 1975 con un brazalete integrado.'],
};

const topics = {
  choice: ['Quelle montre % choisir ?', '¿Qué reloj % elegir?', 'Comparez la longueur entre les cornes à celle d’une montre que vous portez déjà. Demandez le tour de poignet couvert par le bracelet et la présence de maillons supplémentaires.', 'Compara la longitud de asa a asa con la de un reloj que ya utilices. Pregunta qué contorno de muñeca admite el brazalete y si incluye eslabones adicionales.'],
  newPreowned: ['% neuve ou d’occasion ?', '¿% nuevo o de segunda mano?', 'Pour comparer les prix, vérifiez la date de départ de la garantie, les traces d’usage et le coût d’une éventuelle révision. Une montre jamais portée peut avoir une garantie déjà entamée.', 'Compara la fecha de inicio de la garantía, las marcas de uso y el coste de una posible revisión. Un reloj sin estrenar puede tener la garantía ya iniciada.'],
  papers: ['Rolex avec boîte et papiers', 'Rolex con caja y documentación', 'Comparez la référence de la carte avec la montre. Une boîte de la bonne époque ne prouve pas que la montre et les accessoires ont été vendus ensemble.', 'Comprueba que la referencia de la tarjeta coincide con el reloj. Una caja de la época no demuestra que se vendiera junto con la pieza.'],
  story: ['Histoire de % et modèles emblématiques', 'Historia y modelos emblemáticos de %', 'La date de lancement d’une collection ne suffit pas à dater un exemplaire. Demandez au vendeur sur quels documents repose l’année annoncée.', 'La fecha de lanzamiento de una colección no permite datar un ejemplar. Pregunta al vendedor en qué documentación se basa el año indicado.'],
  rolexMechanics: ['Comprendre les calibres Rolex', 'Cómo identificar los calibres Rolex', 'Identifiez la génération du calibre avant de comparer réserve de marche et réglage de la date. Un même nom de modèle peut recouvrir plusieurs constructions.', 'Identifica la generación del calibre antes de comparar la reserva de marcha y el ajuste de fecha. Un mismo modelo puede llevar varios mecanismos.'],
  maintenance: ['Entretenir une montre %', 'Mantenimiento de un reloj %', 'Distinguez le simple contrôle de marche de la révision complète. Cherchez sur la facture les pièces remplacées et la date du dernier contrôle d’étanchéité.', 'Distingue una prueba de marcha de una revisión completa. Busca en la factura los componentes sustituidos y la fecha de la última prueba de hermeticidad.'],
  archives: ['Extrait des archives Patek Philippe', 'Extracto de los archivos de Patek Philippe', 'Un extrait renseigne sur les archives de fabrication. Il ne remplace ni le certificat d’origine ni l’examen des composants présents aujourd’hui.', 'El extracto recoge datos de fabricación. No sustituye al certificado de origen ni a la inspección de los componentes actuales.'],
  patekMechanics: ['Calibres et complications Patek Philippe', 'Calibres y complicaciones Patek Philippe', 'Identifiez le type de calendrier et la procédure de réglage du calibre. Vérifiez la présence des correcteurs et du mode d’emploi propres à la référence.', 'Identifica el tipo de calendario y el procedimiento de ajuste del calibre. Comprueba si se incluyen los correctores y el manual de la referencia.'],
  speedSeamaster: ['Omega Speedmaster ou Seamaster ?', '¿Omega Speedmaster o Seamaster?', 'Pour chronométrer, comparez poussoirs et lisibilité des compteurs. Pour un usage aquatique, vérifiez la référence de la Seamaster et son dernier test de pression.', 'Para cronometrar, compara los pulsadores y la legibilidad de los contadores. Para usar el reloj en el agua, verifica la referencia del Seamaster y su última prueba de presión.'],
  metas: ['La certification Master Chronometer', 'La certificación Master Chronometer', 'Demandez les résultats liés à la montre précise. La simple présence d’un calibre Co-Axial ne suffit pas à établir la certification.', 'Pide los resultados del ejemplar concreto. Un calibre Co-Axial por sí solo no acredita la certificación.'],
  coaxial: ['L’échappement Co-Axial d’Omega', 'El escape Co-Axial de Omega', 'L’échappement règle la transmission des impulsions au balancier. Pour une pièce d’occasion, recherchez le numéro de calibre et les interventions documentées.', 'El escape controla la transmisión de impulsos al volante. En una pieza usada, comprueba el número de calibre y las intervenciones documentadas.'],
  price: ['Comment évaluer le prix d’une % ?', '¿Cómo valorar un reloj %?', 'Comparez des références identiques dans le même métal et avec le même bracelet. Séparez les prix demandés des prix de vente conclus et ajoutez les frais de remise en état.', 'Compara referencias idénticas del mismo metal y con el mismo brazalete. Distingue el precio anunciado del precio de venta y añade los costes de puesta a punto.'],
  exceptional: ['Pourquoi certaines Audemars Piguet atteignent-elles des prix élevés ?', '¿Por qué algunas piezas de Audemars Piguet alcanzan precios tan altos?', 'Une complication rare, une provenance établie et un état exceptionnel peuvent intervenir ensemble. Le résultat d’une adjudication ne fixe pas la valeur d’une référence courante.', 'Una complicación poco común, la procedencia acreditada y un estado excepcional pueden influir a la vez. Un récord de subasta no determina el valor de una referencia corriente.'],
  snowflakeShunbun: ['Grand Seiko Snowflake ou Shunbun ?', '¿Grand Seiko Snowflake o Shunbun?', 'La texture blanche de la Snowflake et les reflets rosés de la Shunbun changent avec l’éclairage. Comparez des vues obliques en lumière naturelle et la forme des cornes.', 'La textura blanca del Snowflake y los reflejos rosados del Shunbun cambian con la luz. Compara fotos oblicuas con luz natural y la forma de las asas.'],
  springDrive: ['Fonctionnement du Spring Drive', 'Cómo funciona Spring Drive', 'Le glissement continu de la trotteuse illustre la régulation du mouvement. Le numéro de calibre précise le remontage et la réserve de marche à attendre.', 'El movimiento continuo del segundero refleja el sistema de regulación. El número de calibre permite confirmar el tipo de carga y la reserva de marcha.'],
  iwcAutomatic: ['Montres automatiques IWC', 'Relojes automáticos IWC', 'Le mouvement du poignet arme le ressort par l’intermédiaire du rotor. Demandez le calibre exact et vérifiez la réserve de marche annoncée pour cette version.', 'El movimiento de la muñeca carga el muelle a través del rotor. Pide el calibre exacto y verifica la reserva de marcha de esa versión.'],
  pilot: ['Choisir une montre d’aviateur IWC', 'Elegir un reloj de aviador IWC', 'Comparez la lisibilité de nuit, la longueur des cornes et la place de la couronne sur le poignet. Une version chronographe peut être nettement plus épaisse.', 'Compara la legibilidad nocturna, la longitud de las asas y la posición de la corona sobre la muñeca. Un cronógrafo puede ser bastante más grueso.'],
  ingenieur: ['Les générations de l’IWC Ingenieur', 'Generaciones del IWC Ingenieur', 'Sur les versions à bracelet intégré, le premier maillon détermine en partie la largeur au poignet. Demandez une vue de profil et le nombre de maillons disponibles.', 'En las versiones con brazalete integrado, el primer eslabón influye en el ancho sobre la muñeca. Pide una foto de perfil y el número de eslabones disponibles.'],
  vintage: ['Reconnaître les anciens modèles %', 'Cómo identificar modelos antiguos de %', 'Comparez les inscriptions du cadran, les aiguilles et la couronne à la documentation d’époque. Distinguez les pièces de service des éléments montés en usine.', 'Compara las inscripciones de la esfera, las agujas y la corona con documentación de época. Distingue los recambios de servicio de las piezas de fábrica.'],
  duoface: ['Jaeger-LeCoultre Reverso Duoface', 'Jaeger-LeCoultre Reverso Duoface', 'Demandez une photographie de chaque cadran et du berceau. Contrôlez le passage de la première heure à la seconde et la manipulation du boîtier réversible.', 'Pide fotografías de ambas esferas y del soporte. Comprueba el ajuste del segundo huso y el funcionamiento de la caja reversible.'],
  masterChronograph: ['Le chronographe Master de Jaeger-LeCoultre', 'El cronógrafo Master de Jaeger-LeCoultre', 'Demandez une vidéo du démarrage, de l’arrêt et de la remise à zéro. Les aiguilles du chronographe doivent revenir précisément aux repères.', 'Pide un vídeo del arranque, la parada y la puesta a cero. Las agujas del cronógrafo deben regresar con precisión a sus marcas.'],
  carreraFormula: ['TAG Heuer Carrera ou Formula 1 ?', '¿TAG Heuer Carrera o Formula 1?', 'Comparez la disposition des compteurs, le type de mouvement et le diamètre exact. Les noms Carrera et Formula 1 ne suffisent pas à distinguer quartz et mécanique.', 'Compara la disposición de los contadores, el movimiento y el diámetro exacto. El nombre Carrera o Formula 1 no basta para distinguir cuarzo y mecánica.'],
  connected: ['TAG Heuer Connected Calibre E5', 'TAG Heuer Connected Calibre E5', 'Vérifiez la compatibilité avec votre téléphone, l’autonomie observée et la présence du chargeur. L’ancien propriétaire doit avoir dissocié son compte.', 'Comprueba la compatibilidad con tu móvil, la autonomía real y si se incluye el cargador. El propietario anterior debe haber desvinculado su cuenta.'],
  blackBay: ['Identifier une Tudor Black Bay', 'Cómo identificar un Tudor Black Bay', 'Relevez la référence complète, puis comparez les dimensions du boîtier, le type de lunette et la présence d’une date ou d’une aiguille GMT.', 'Anota la referencia completa y compara las dimensiones, el bisel y la presencia de fecha o aguja GMT.'],
  blackBayPelagos: ['Tudor Black Bay ou Pelagos ?', '¿Tudor Black Bay o Pelagos?', 'Comparez le poids, la matière du boîtier et la plage de réglage du fermoir. Avant une immersion, demandez un contrôle récent de l’étanchéité.', 'Compara el peso, el material de la caja y el margen de ajuste del cierre. Antes de sumergirlo, pide una prueba de hermeticidad reciente.'],
  luminorRadiomir: ['Panerai Luminor ou Radiomir ?', '¿Panerai Luminor o Radiomir?', 'Le pont de couronne de la Luminor et les attaches de la Radiomir influencent le confort. Comparez leur profil au poignet, au-delà du diamètre.', 'El puente de la corona del Luminor y las asas del Radiomir influyen en la comodidad. Compara su perfil en la muñeca además del diámetro.'],
  luminorSubmersible: ['Panerai Luminor ou Submersible ?', '¿Panerai Luminor o Submersible?', 'La lunette de plongée de la Submersible modifie la prise en main et l’épaisseur. Contrôlez son fonctionnement et les essais de pression de l’exemplaire.', 'El bisel de buceo del Submersible cambia el manejo y el grosor. Comprueba su funcionamiento y las pruebas de presión del ejemplar.'],
  serpenti: ['Choisir une Bvlgari Serpenti', 'Elegir un Bvlgari Serpenti', 'Demandez la longueur du bracelet et le nombre de tours. Examinez la souplesse et la régularité des spires ainsi que l’état des sertissages.', 'Pide la longitud del brazalete y el número de vueltas. Observa la flexibilidad y uniformidad de las espiras y el estado de los engastes.'],
  octo: ['Bvlgari Octo Finissimo', 'Bvlgari Octo Finissimo', 'Une vue rasante aide à repérer les marques sur les arêtes et les surfaces satinées. Vérifiez la référence avant de comparer les épaisseurs.', 'La luz rasante ayuda a detectar marcas en las aristas y superficies satinadas. Verifica la referencia antes de comparar grosores.'],
  jackpot: ['Girard-Perregaux Jackpot', 'Girard-Perregaux Jackpot', 'Pour ce mécanisme inhabituel, demandez une démonstration complète et les justificatifs des interventions. Vérifiez la disponibilité du service spécialisé.', 'Para este mecanismo poco común, pide una demostración completa y las facturas de mantenimiento. Confirma la disponibilidad de servicio especializado.'],
  laureato: ['Les versions de la Girard-Perregaux Laureato', 'Versiones del Girard-Perregaux Laureato', 'Examinez les transitions entre surfaces polies et satinées de la lunette octogonale. Des photographies du bracelet à plat montrent la tension des maillons.', 'Examina las transiciones entre superficies pulidas y satinadas del bisel octogonal. Las fotografías del brazalete extendido ayudan a apreciar la holgura de los eslabones.'],
};

// Additional buying advice drawn from the corresponding TOPICS entries.
// Reference-specific figures apply only to the named watch.
const advice = {
  choice: [
    'Retenez trois références % et notez à quel moment vous porterez chacune. Si vous consultez souvent un second fuseau horaire, vérifiez que vous pouvez lire les deux heures d’un coup d’œil, puis essayez la montre sous une manche.',
    'Elige tres referencias de % y anota en qué ocasiones llevarías cada una. Si consultas a menudo un segundo huso horario, comprueba que puedes leer ambas horas de un vistazo y prueba cómo queda el reloj bajo el puño de la camisa.',
  ],
  story: [
    'Cherchez la référence exacte dans un catalogue % de l’époque et comparez la forme du boîtier et la disposition des indications. Si les aiguilles ou le cadran diffèrent, une facture de révision peut expliquer à quelle date ces pièces ont été changées.',
    'Busca la referencia en un catálogo de % de la época y compara la forma de la caja y la distribución de las indicaciones. Si las agujas o la esfera son distintas, una factura de revisión puede aclarar cuándo se cambiaron.',
  ],
  newPreowned: [
    'Pour chaque %, faites préciser par écrit qui assure la garantie et quelles interventions elle couvre. Si le bracelet a été raccourci, demandez le prix des maillons manquants avant de choisir entre les deux offres.',
    'Para cada % pide por escrito quién responde de la garantía y qué intervenciones cubre. Si se ha acortado el brazalete, averigua cuánto cuesta reponer los eslabones que faltan antes de elegir entre las dos ofertas.',
  ],
  papers: [
    'La carte de garantie remise à la vente et la carte délivrée après un entretien documentent deux moments différents. Demandez au vendeur de préciser sur la facture quels éléments accompagnaient la Rolex à l’origine et lesquels ont été ajoutés depuis.',
    'La tarjeta de garantía entregada al comprar el reloj y la tarjeta de servicio documentan momentos distintos. Pide al vendedor que indique en la factura qué accesorios acompañaban al Rolex en origen y cuáles se añadieron después.',
  ],
  archives: [
    'Lisez la description du cadran et du métal dans l’extrait, puis confrontez-la aux photographies récentes. Si un écart subsiste, faites examiner la montre par un spécialiste et cherchez une trace du changement dans les factures d’entretien.',
    'Compara la descripción de la esfera y del metal que figura en el extracto con fotografías recientes. Si hay diferencias, encarga una inspección a un especialista y busca constancia del cambio en las facturas de mantenimiento.',
  ],
  price: [
    'Pour une %, relevez la date de chaque offre et la composition du lot. Si un exemplaire est vendu sans bracelet d’origine et qu’un autre sort de révision, chiffrez séparément ces différences avant de négocier.',
    'Anota la fecha de cada oferta de % y los accesorios incluidos. Si una unidad se vende sin el brazalete original y otra acaba de pasar una revisión, calcula por separado el coste de esas diferencias antes de negociar.',
  ],
  exceptional: [
    'Recherchez dans le catalogue de vente si la pièce a été créée sur commande ou proposée lors d’une vente caritative. Pour juger un exemplaire de série, privilégiez des ventes documentées de la même version et faites établir un rapport d’état indépendant.',
    'Consulta el catálogo de la subasta para saber si la pieza se hizo por encargo o se vendió con fines benéficos. Para valorar un ejemplar de serie, busca ventas documentadas de la misma versión y solicita un informe independiente de conservación.',
  ],
  vintage: [
    'Sur une % ancienne, demandez des vues rapprochées des arêtes du boîtier et des marquages du mouvement. Avant toute restauration, vérifiez quelles pièces restent disponibles et convenez avec l’horloger des éléments à conserver.',
    'En un % antiguo pide fotografías de detalle de las aristas de la caja y las inscripciones del movimiento. Antes de restaurarlo, averigua qué repuestos siguen disponibles y acuerda con el relojero qué elementos conservar.',
  ],
  maintenance: [
    'Demandez un devis qui sépare le travail sur le mouvement, le remplacement des joints et la remise en état esthétique. Si vous tenez à la finition actuelle de votre %, précisez par écrit que tout polissage nécessite votre accord.',
    'Solicita un presupuesto que desglose la intervención en el movimiento, la sustitución de juntas y los retoques estéticos. Si quieres mantener el acabado actual de tu %, deja por escrito que cualquier pulido requiere tu autorización.',
  ],
  rolexMechanics: [
    'Pour les références modernes concernées, Rolex annonce une précision de −2 à +2 secondes par jour après emboîtage. Pour une Rolex ancienne, demandez plutôt un relevé de marche récent et les conditions de mesure afin de juger le mouvement dans son état actuel.',
    'Para las referencias modernas cubiertas por su certificación, Rolex indica una precisión de −2 a +2 segundos diarios tras el encajado. Para un Rolex antiguo, pide una medición reciente de la marcha y las condiciones de la prueba para valorar su estado actual.',
  ],
  patekMechanics: [
    'Faites démontrer le passage de la date et le réglage de chaque indication par une personne qui connaît le calibre. Si la montre s’arrête entre deux utilisations, cette démonstration vous permettra d’évaluer le temps nécessaire pour remettre le calendrier à jour.',
    'Pide a alguien que conozca el calibre que te muestre el cambio de fecha y el ajuste de cada indicación. Si el reloj se detiene entre usos, esta demostración te ayudará a valorar cuánto tiempo necesitas para volver a poner el calendario al día.',
  ],
  metas: [
    'Les essais supervisés par le METAS portent sur la montre assemblée et comprennent une exposition à un champ magnétique de 15 000 gauss. Sur une pièce d’occasion, complétez les résultats d’origine par un relevé de marche et un contrôle d’étanchéité récents.',
    'Las pruebas supervisadas por METAS se realizan con el reloj montado e incluyen la exposición a un campo magnético de 15 000 gauss. En un ejemplar usado, complementa los resultados de fábrica con mediciones recientes de marcha y hermeticidad.',
  ],
  coaxial: [
    'Deux Omega portant la mention Co-Axial peuvent avoir des réserves de marche et des procédures de réglage différentes. Consultez le mode d’emploi de chaque calibre et demandez quelle intervention l’horloger a effectuée sur l’échappement lors de la dernière révision.',
    'Dos Omega con la inscripción Co-Axial pueden tener reservas de marcha y procedimientos de ajuste distintos. Consulta el manual de cada calibre y pregunta qué intervención realizó el relojero en el escape durante la última revisión.',
  ],
  speedSeamaster: [
    'Essayez de lire une durée de quelques minutes sur les compteurs de la Speedmaster. Si la Seamaster retenue comporte une lunette graduée, demandez à voir son alignement et son maniement, puis comparez les deux montres de profil sur le même poignet.',
    'Prueba a leer un intervalo de varios minutos en los contadores del Speedmaster. Si el Seamaster elegido lleva un bisel graduado, pide que te enseñen su alineación y manejo, y compara el perfil de ambos relojes en la misma muñeca.',
  ],
  springDrive: [
    'Le ressort moteur fournit l’énergie et un oscillateur à quartz sert de référence à la régulation électronique. Sur une Grand Seiko d’occasion, demandez combien de temps la montre fonctionne après remontage complet et quel atelier a entretenu ce calibre.',
    'El muelle real proporciona la energía y un oscilador de cuarzo sirve de referencia a la regulación electrónica. En un Grand Seiko usado, pregunta cuánto funciona el reloj tras una carga completa y qué taller ha mantenido ese calibre.',
  ],
  snowflakeShunbun: [
    'La Snowflake SBGA211 de 41 mm et la Shunbun SBGA413 de 40 mm partagent le calibre Spring Drive 9R65. Pour départager ces deux références, essayez-les avec le bracelet ajusté et observez le contraste des aiguilles à l’ombre.',
    'El Snowflake SBGA211 de 41 mm y el Shunbun SBGA413 de 40 mm comparten el calibre Spring Drive 9R65. Para elegir entre estas dos referencias, pruébalas con el brazalete ajustado y observa el contraste de las agujas a la sombra.',
  ],
  iwcAutomatic: [
    'Le remontage Pellaton équipe certains calibres IWC. Vérifiez sa présence dans la documentation de la référence et, si le vendeur signale un bruit inhabituel du rotor, faites examiner le mécanisme avant l’achat.',
    'Algunos calibres de IWC utilizan el sistema de carga Pellaton. Compruébalo en la documentación de la referencia y, si el vendedor menciona un ruido inusual del rotor, solicita una inspección del mecanismo antes de comprar.',
  ],
  pilot: [
    'Essayez de lire l’heure rapidement parmi les compteurs du chronographe. Si vous voyagez souvent, demandez une démonstration du changement d’heure locale sur la version à plusieurs fuseaux et vérifiez quelle heure reste affichée.',
    'Comprueba si puedes leer la hora de inmediato entre los contadores del cronógrafo. Si viajas con frecuencia, pide que te muestren el ajuste de la hora local en la versión con varios husos y observa qué hora permanece visible.',
  ],
  ingenieur: [
    'La collection Ingenieur apparaît en 1955. L’Ingenieur SL référence 1832, dessinée par Gérald Genta, date de 1976. Sur un exemplaire de cette génération, examinez les jonctions entre les surfaces du boîtier et du bracelet pour repérer les effets d’un polissage.',
    'La colección Ingenieur nació en 1955. El Ingenieur SL de referencia 1832, diseñado por Gérald Genta, llegó en 1976. En un ejemplar de esa generación, examina las uniones de las superficies de la caja y el brazalete para detectar los efectos del pulido.',
  ],
  duoface: [
    'Depuis son lancement en 1994, le principe Duoface repose sur un seul mouvement qui anime les deux cadrans. Demandez à voir la montre se verrouiller dans chaque position et vérifiez si le boîtier a du jeu dans son berceau.',
    'El concepto Duoface, presentado en 1994, emplea un solo movimiento para accionar las dos esferas. Pide que te muestren cómo se fija el reloj en ambas posiciones y comprueba si la caja tiene holgura en el soporte.',
  ],
  masterChronograph: [
    'Identifiez la référence exacte dans la gamme Master et notez les indications de calendrier présentes. Demandez à voir leur réglage et vérifiez sur le devis d’entretien si les travaux couvrent aussi le mécanisme du chronographe.',
    'Identifica la referencia exacta dentro de la gama Master y anota las indicaciones de calendario que incorpora. Pide una demostración del ajuste y comprueba si el presupuesto de revisión cubre también el mecanismo del cronógrafo.',
  ],
  carreraFormula: [
    'La Carrera remonte à 1963 et la Formula 1 à 1986. Pour comparer deux exemplaires, demandez selon le calibre la date du dernier changement de pile ou la facture de révision mécanique, puis essayez les poussoirs si la montre en possède.',
    'El Carrera se presentó en 1963 y el Formula 1 en 1986. Para comparar dos ejemplares, pide según el calibre la fecha del último cambio de pila o la factura de revisión mecánica y prueba los pulsadores si los lleva.',
  ],
  connected: [
    'Le Calibre E5 a été lancé en 2025 en versions de 40 et 45 mm. Pour interpréter l’autonomie indiquée par le vendeur, demandez combien de temps il a utilisé le GPS et quelles fonctions restaient actives pendant son essai.',
    'El Calibre E5 se lanzó en 2025 en versiones de 40 y 45 mm. Para interpretar la autonomía indicada por el vendedor, pregunta cuánto tiempo utilizó el GPS y qué funciones permanecieron activas durante la prueba.',
  ],
  blackBay: [
    'Demandez une photographie du fermoir ouvert et de tous les maillons fournis. Vérifiez le réglage disponible pour votre tour de poignet et recherchez sur la dernière facture d’entretien la mention d’un éventuel polissage.',
    'Pide una foto del cierre abierto y de todos los eslabones incluidos. Comprueba el ajuste disponible para tu muñeca y busca en la última factura de mantenimiento si se realizó algún pulido.',
  ],
  blackBayPelagos: [
    'Comparez la lisibilité des aiguilles et des repères de lunette sous le même éclairage. Pour un usage avec une combinaison, faites mesurer la longueur du bracelet en extension et vérifiez la facilité de réglage du fermoir.',
    'Compara la legibilidad de las agujas y las marcas del bisel con la misma iluminación. Si vas a llevar el reloj sobre un traje de buceo, pide que midan el brazalete extendido y comprueba cómo se ajusta el cierre.',
  ],
  luminorRadiomir: [
    'Demandez une photo de la montre portée, le poignet légèrement fléchi, pour apprécier l’espace entre la couronne et la main. Examinez ensuite les attaches du bracelet et vérifiez si les accessoires de changement sont fournis.',
    'Pide una foto del reloj con la muñeca ligeramente flexionada para apreciar la separación entre la corona y la mano. Examina las sujeciones de la correa y comprueba si se incluyen los accesorios para cambiarla.',
  ],
  luminorSubmersible: [
    'Sur la Submersible, observez le repère de départ de la lunette face à l’index de midi. Si vous portez souvent des chemises, mesurez sur les deux références la hauteur du fond au sommet du verre pour évaluer le passage sous la manche.',
    'En el Submersible, observa la alineación de la marca inicial del bisel con el índice de las doce. Si sueles llevar camisa, compara la altura desde el fondo hasta el cristal para comprobar cómo pasa cada reloj bajo el puño.',
  ],
  serpenti: [
    'Sur une Serpenti Tubogas, observez en gros plan la face intérieure des spires qui repose contre la peau. Communiquez votre tour de poignet au vendeur et faites confirmer par un spécialiste les possibilités d’ajustement de cette version.',
    'En un Serpenti Tubogas observa de cerca la cara interior de las espiras que toca la piel. Comunica al vendedor el contorno de tu muñeca y pide a un especialista que confirme qué ajustes admite esa versión.',
  ],
  octo: [
    'La référence 102912 en or rose, équipée du calibre automatique BVL 138, mesure 5,15 mm d’épaisseur. La référence 103431 en acier atteint 6,4 mm. Essayez les deux au poignet et vérifiez comment les premiers maillons épousent sa courbe.',
    'La referencia 102912 en oro rosa, con calibre automático BVL 138, tiene un grosor de 5,15 mm. La referencia 103431 en acero mide 6,4 mm. Prueba ambas y observa cómo se adaptan los primeros eslabones a la curva de la muñeca.',
  ],
  laureato: [
    'La collection Laureato apparaît en 1975. Pour distinguer une version ancienne d’une réédition, comparez la référence du boîtier et le dessin du fermoir aux documents d’époque, puis vérifiez la disponibilité de maillons compatibles.',
    'La colección Laureato nació en 1975. Para distinguir un modelo antiguo de una reedición, contrasta la referencia de la caja y el diseño del cierre con documentos de época y comprueba la disponibilidad de eslabones compatibles.',
  ],
  jackpot: [
    'La mention « Vintage 1945 » désigne la famille de boîtiers. Le Jackpot Tourbillon a été présenté en 2007. Pour la référence 99720, faites préciser séparément l’état du tourbillon, des rouleaux miniatures et de la sonnerie.',
    'La denominación «Vintage 1945» identifica la familia de cajas. El Jackpot Tourbillon se presentó en 2007. En la referencia 99720, solicita una evaluación separada del tourbillon, los rodillos en miniatura y la sonería.',
  ],
};

export function brandHistory(pageKey, locale) {
  return history[pageKey]?.[locale === 'fr' ? 0 : 1] || '';
}

export function researchEdition(route, locale) {
  if (locale !== 'fr' && locale !== 'es') return getResearchArticle(route, locale);
  const original = getResearchArticle(route, 'en');
  const i = locale === 'fr' ? 0 : 1;
  if (route.pageData.isGuide) {
    const key = guideTopic(route.slug);
    const topic = topics[key];
    return {
      ...original,
      title: topic[i].replace('%', route.brandName),
      excerpt: topic[i + 2],
      advice: advice[key][i].replace('%', route.brandName),
    };
  }
  const base = route.pageData.h1_en || original.title;
  const model = base.replace(/^Buy (?:Pre-Owned )?|^Pre-Owned /i, '').replace(/ at Kariv Glamour| (?:Men's|Women's)(?: Watches?)?$| (?:Watches )?for (?:Men|Women)$| Watch$/gi, '');
  const qualifier = /pre-owned/i.test(base) ? [' d’occasion', ' de segunda mano'] :
    /\bwomen/i.test(base) ? [' pour femme', ' de mujer'] : /\bmen/i.test(base) ? [' pour homme', ' de hombre'] : ['', ''];
  const title = ['Montres ', 'Relojes '][i] + model + qualifier[i];
  return { ...original, title, excerpt: (i === 0
    ? 'Comparez les offres de % sur Kariv Glamour. Examinez les photos, l’état, le prix et les accessoires fournis par chaque vendeur.'
    : 'Compara ofertas de % en Kariv Glamour. Consulta las fotos, el estado, el precio y los accesorios que incluye cada vendedor.').replace('%', model + qualifier[i]) };
}
