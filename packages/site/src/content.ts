import type { L } from "./i18n.ts";

export const DRIVE = "https://drive.google.com/drive/folders/16cyZA8Ht_9IkizfXWfMNBwpovqtQAzsJ";
export const REPO = "https://github.com/mrkev/trenes-mexico";
const file = (id: string) => `https://drive.google.com/file/d/${id}/view`;

export const HIGHLIGHTS: { pk: number; zoom: number; fig: L; title: L; text: L }[] = [
  {
    pk: 266500, zoom: 12.6,
    fig: { es: "24.2 km", en: "24.2 km" },
    title: { es: "Un viaducto que cruza toda la ciudad", en: "One viaduct across the whole city" },
    text: {
      es: "Entre Tonalá y Zapopan la vía va elevada sin interrupción, del km 251.4 al 275.6. Es más del 40% de todo el viaducto de la línea.",
      en: "Between Tonalá and Zapopan the track stays elevated without a break, from km 251.4 to 275.6. That is over 40% of all the viaduct on the line.",
    },
  },
  {
    pk: 242900, zoom: 15,
    fig: { es: "≈ 78 m", en: "≈ 78 m" },
    title: { es: "El salto sobre el río Santiago", en: "The leap over the Santiago river" },
    text: {
      es: "Un viaducto de apenas 310 metros cruza la barranca del río Grande de Santiago. Es el punto donde la vía queda más alta sobre el suelo.",
      en: "A viaduct only 310 metres long crosses the canyon of the Río Grande de Santiago. Nowhere else does the track sit so far above the ground.",
    },
  },
  {
    pk: 99200, zoom: 13.5,
    fig: { es: "≈ 60 m", en: "≈ 60 m" },
    title: { es: "Aquí la vía va bajo el cerro", en: "Here the track goes under the hill" },
    text: {
      es: "Del km 98.8 al 101, los niveles publicados dejan la vía hasta 60 metros por debajo del terreno. Los documentos de la licitación hablan de un “túnel” sin decir dónde; este es un buen candidato.",
      en: "From km 98.8 to 101, the published levels put the track up to 60 metres below the surface. The tender documents mention a “tunnel” without saying where; this is a good candidate.",
    },
  },
  {
    pk: 139200, zoom: 13,
    fig: { es: "2,073 m", en: "2,073 m" },
    title: { es: "El techo de la línea", en: "The roof of the line" },
    text: {
      es: "En Arandas, en Los Altos de Jalisco, el tren llega a su punto más alto, unos 350 metros por encima de Irapuato.",
      en: "In Arandas, in the Jalisco highlands, the train reaches its highest point, about 350 metres above Irapuato.",
    },
  },
  {
    pk: 133000, zoom: 11.6,
    fig: { es: "16 km", en: "16 km" },
    title: { es: "La recta más larga", en: "The longest straight" },
    text: {
      es: "Del km 125 al 141 no hay una sola curva. En total, el 73% del trazo es recto.",
      en: "From km 125 to 141 there is not a single curve. Overall, 73% of the alignment is straight.",
    },
  },
  {
    pk: 700, zoom: 14.6,
    fig: { es: "40 km/h", en: "40 km/h" },
    title: { es: "La salida lenta de Irapuato", en: "The slow way out of Irapuato" },
    text: {
      es: "Las curvas más cerradas, de 300 metros de radio, están en el primer kilómetro y medio. Ahí la tabla de velocidades no permite más de 40 km/h.",
      en: "The tightest curves, 300 metres in radius, are in the first kilometre and a half. The speed table allows no more than 40 km/h there.",
    },
  },
];

export const TIMELINE: { date: L; title: L; text: L; src: string; future?: boolean }[] = [
  {
    date: { es: "20 nov 2023", en: "20 Nov 2023" },
    title: { es: "Los trenes de pasajeros se vuelven prioridad", en: "Passenger trains become a priority" },
    text: { es: "Un decreto declara área prioritaria el servicio ferroviario de pasajeros.", en: "A decree declares passenger rail a priority area for national development." },
    src: "https://dof.gob.mx/nota_detalle.php?codigo=5708967&fecha=20/11/2023",
  },
  {
    date: { es: "20 feb 2026", en: "20 Feb 2026" },
    title: { es: "Una línea de 310 km", en: "A 310 km line" },
    text: { es: "Es la longitud que se maneja entonces, con una demanda preliminar de 32 mil pasajeros al día.", en: "That is the length quoted at this point, with a preliminary demand of 32,000 passengers a day." },
    src: "https://www.informador.mx/jalisco/tren-guadalajara-irapuato-por-donde-pasarian-las-vias-ferreas-del-proyecto-de-la-presidenta-sheinbaum-20260220-0101.html",
  },
  {
    date: { es: "19 ago 2026", en: "19 Aug 2026" },
    title: { es: "Trazo V6", en: "Alignment V6" },
    text: { es: "La versión del trazo que ves en este mapa.", en: "The version of the route drawn on this map." },
    src: DRIVE,
  },
  {
    date: { es: "18 sep 2026", en: "18 Sep 2026" },
    title: { es: "127,486 millones de pesos", en: "127,486 million pesos" },
    text: { es: "La presidenta Sheinbaum anuncia la inversión para el tramo.", en: "President Sheinbaum announces the investment for this section." },
    src: "https://lasillarota.com/guanajuato/estado/2026/9/18/tren-irapuato-guadalajara-costara-127-mil-486-millones-de-pesos-529086.html",
  },
  {
    date: { es: "21 sep 2026", en: "21 Sep 2026" },
    title: { es: "Primera junta de aclaraciones", en: "First clarification meeting" },
    text: { es: "ATTRAPI comparte con las empresas la carpeta de documentos en la que se basa este sitio.", en: "The rail agency, ATTRAPI, shares with bidders the folder of documents this site is built on." },
    src: DRIVE,
  },
  {
    date: { es: "11 nov 2026", en: "11 Nov 2026" },
    title: { es: "Convenio con diez municipios de Jalisco", en: "Agreement with ten Jalisco municipalities" },
    text: { es: "Busca agilizar permisos y la liberación del derecho de vía.", en: "It aims to speed up permits and the release of land for the right of way." },
    src: "https://www.razon.com.mx/estados/2026/11/11/firman-convenio-para-construir-tren-de-pasajeros-de-irapuato-a-guadalajara/",
  },
  {
    date: { es: "12 nov 2026", en: "12 Nov 2026" },
    title: { es: "Seis ofertas para los sistemas ferroviarios", en: "Six bids for the rail systems" },
    text: { es: "Se abren las propuestas para señalización, telecomunicaciones y control.", en: "Bids are opened for signalling, telecoms and control." },
    src: "https://periodicocorreo.com.mx/vida-publica/2026/nov/24/presentan-6-ofertas-para-la-licitacion-del-tren-de-pasajeros-irapuato-guadalajara-cuanto-podria-costar-172267.html",
  },
  {
    date: { es: "18 nov – 15 dic 2026", en: "18 Nov – 15 Dec 2026" },
    title: { es: "Consulta pública ambiental", en: "Public environmental consultation" },
    text: { es: "SEMARNAT abre a comentarios el impacto ambiental de la sección 1, del km 0 al 245.5.", en: "The environment ministry takes comments on the impact statement for section 1, km 0 to 245.5." },
    src: "https://sinat.semarnat.gob.mx:8443/Gacetas/archivos2026/gaceta_0056-26.pdf",
  },
  {
    date: { es: "3 dic 2026", en: "3 Dec 2026" },
    title: { es: "CAF gana los sistemas", en: "CAF wins the systems contract" },
    text: { es: "Se da a conocer la adjudicación a la empresa española, por más de 180 millones de euros.", en: "News breaks that the Spanish company has won, for more than 180 million euros." },
    src: "https://www.infobae.com/america/agencias/2026/12/03/caf-se-adjudica-en-mexico-el-proyecto-de-senalizacion-de-la-linea-irapuato-guadalajara-por-180-millones/",
  },
  {
    date: { es: "17 dic 2026", en: "17 Dec 2026" },
    title: { es: "El arranque de obra pasa a 2027", en: "Construction start slips to 2027" },
    text: { es: "Faltan estudios, derecho de vía y la autorización presidencial. La obra civil queda a cargo de ingenieros militares.", en: "Studies, land and presidential sign-off are still pending. Army engineers will do the civil works." },
    src: "https://www.informador.mx/jalisco/de-guadalajara-a-cdmx-en-tren-en-esta-fecha-se-habilitaria-el-nuevo-tramo-ferroviario-20261218-0106.html",
  },
  {
    date: { es: "2029 o 2030", en: "2029 or 2030" },
    title: { es: "Primeros pasajeros", en: "First passengers" },
    text: { es: "Las notas de prensa no coinciden en el año. Ninguna fecha es firme.", en: "Press reports disagree on the year. No date is firm." },
    src: "https://quierotv.mx/2026/11/12/tren-irapuato-guadalajara-alista-el-arranque-de-obras-tras-firma-de-convenio",
    future: true,
  },
];

export const BIDS: { name: L | string; amount: number; won?: boolean }[] = [
  { name: "Siemens Mobility + Sonda", amount: 3284.3 },
  { name: "CAF + CAF Signalling", amount: 3785.4, won: true },
  { name: "Alstom + China Infotech + China Huaxin", amount: 4527.8 },
  { name: "Hitachi Rail + Construcciones Urales", amount: 4653.6 },
  { name: "CRSC + Casco Signal + One Mali", amount: 4799.487 },
  { name: { es: "Una persona física", en: "An individual bidder" }, amount: 10804.9 },
];

export const OPEN_QUESTIONS: { q: L; a: L }[] = [
  {
    q: { es: "¿Cuánto mide la línea?", en: "How long is the line?" },
    a: {
      es: "El KMZ mide 284.7 km y los términos de referencia dicen “285 km aprox.”. En público se han mencionado 272, 303, 310 y 323 km. Los “580 km” que aparecen en la prensa son kilómetros de vía, porque la línea es doble.",
      en: "The KMZ measures 284.7 km and the terms of reference say “approx. 285 km”. Public statements have used 272, 303, 310 and 323 km. The “580 km” seen in the press is track length, because the line is double-track.",
    },
  },
  {
    q: { es: "¿A qué velocidad irá?", en: "How fast will it go?" },
    a: {
      es: "La geometría está pensada para hasta 200 km/h, pero la velocidad máxima de operación es de 160 km/h.",
      en: "The geometry is laid out for up to 200 km/h, but the maximum operating speed is 160 km/h.",
    },
  },
  {
    q: { es: "¿Dónde estarán los talleres?", en: "Where will the depot be?" },
    a: {
      es: "El KMZ de agosto los dibuja en el km 25, antes de Silao. El esquema de vía del 22 de septiembre los mueve al km 76, después de León.",
      en: "August's KMZ draws it at km 25, before Silao. The track schematic of 22 September moves it to km 76, beyond León.",
    },
  },
  {
    q: { es: "¿Habrá túnel?", en: "Will there be a tunnel?" },
    a: {
      es: "Los términos de referencia mencionan “túnel y viaducto” y la matriz de responsabilidades tiene una hoja para el túnel, pero ni el KMZ ni el esquema dibujan uno.",
      en: "The terms of reference mention “tunnel and viaduct” and the responsibility matrix has a tunnel sheet, but neither the KMZ nor the schematic draws one.",
    },
  },
  {
    q: { es: "¿Y el impacto ambiental en la ciudad?", en: "What about the environmental impact in the city?" },
    a: {
      es: "La consulta pública de noviembre cubrió del km 0 al 245.5. Los últimos 39 km, con el gran viaducto y las estaciones de Tlaquepaque, Guadalajara y Zapopan, quedan fuera de esa sección. No encontramos un trámite publicado para ellos.",
      en: "November's public consultation covered km 0 to 245.5. The last 39 km, with the long viaduct and the Tlaquepaque, Guadalajara and Zapopan stations, fall outside that section. We found no published filing for them.",
    },
  },
  {
    q: { es: "¿Es definitivo el trazo?", en: "Is the route final?" },
    a: {
      es: "No. Los términos de referencia dicen que el trazo sigue “en proceso de desarrollo, validación y consolidación” y que las estaciones pueden cambiar de lugar según los terrenos disponibles.",
      en: "No. The terms of reference say the route is still being developed and validated, and that stations may move depending on what land is available.",
    },
  },
];

export const DOCS: { name: string; url: string; size: L; text: L }[] = [
  { name: "KMZ y DWG del trazo", url: "https://drive.google.com/drive/folders/1tm2yDwBnQHm6HpYdi9PoyOry68awe1GW", size: { es: "3 archivos", en: "3 files" }, text: { es: "El trazo V6 para Google Earth y AutoCAD, y el esquema de vía S03 con cada cambio, viaducto y cruce.", en: "Alignment V6 for Google Earth and AutoCAD, plus track schematic S03 with every switch, viaduct and crossing." } },
  { name: "Términos de referencia", url: file("1kcuDhBMftxmCzxP3xiaO6_Q9KK1YeLmR"), size: { es: "53 págs.", en: "53 pp." }, text: { es: "Qué se contrata, con qué reglas y en qué fases. El mejor punto de partida.", en: "What is being bought, under which rules and in which phases. The best place to start." } },
  { name: "Anexo esquemático", url: file("1Cenlaq2fk36ox1G0CAx0Nr1NpLSb5zqD"), size: { es: "7 págs.", en: "7 pp." }, text: { es: "La línea en diagramas: sistemas, centros de control y tipo de cada estación.", en: "The line in diagrams: systems, control centres and the type of each station." } },
  { name: "Tabla de velocidades", url: file("1a-qakKfUUkGiVp5mKOfpAPLOOBZzwPfK"), size: { es: "Excel", en: "Excel" }, text: { es: "Cada recta, curva y pendiente, con su velocidad. De aquí salen el perfil y el viaje simulado.", en: "Every straight, curve and gradient, with its speed. The profile and the simulated ride come from here." } },
  { name: "Anexo 1 · Comunicación fija", url: file("1ClVNfeUlqRP_MglBa9TE3GCQjSBt78pZ"), size: { es: "76 págs.", en: "76 pp." }, text: { es: "Fibra óptica, videovigilancia, telefonía, wifi e información a pasajeros.", en: "Fibre optics, CCTV, telephony, wifi and passenger information." } },
  { name: "Anexo 2 · Señalización", url: file("1oJtC2PvF0TJP7KhNgyPHL-uh7rZtue6K"), size: { es: "58 págs.", en: "58 pp." }, text: { es: "Cómo se evita que dos trenes choquen: enclavamientos, señales, ETCS y detectores.", en: "How two trains are kept from colliding: interlockings, signals, ETCS and detectors." } },
  { name: "Anexo 4 · Casetas técnicas", url: file("1BCWMGLzTa1w_-Bbz8VYtIjQjomwVX8hw"), size: { es: "36 págs.", en: "36 pp." }, text: { es: "Las pequeñas construcciones junto a la vía que guardan los equipos.", en: "The small trackside buildings that house the equipment." } },
  { name: "Anexo 5 · SCADA", url: file("1kn1xqpCNO1EwM_9vP3JP8IlxhwWORg2G"), size: { es: "27 págs.", en: "27 pp." }, text: { es: "Supervisión a distancia de energía, clima, incendios y ventilación de túnel.", en: "Remote supervision of power, cooling, fire systems and tunnel ventilation." } },
  { name: "Anexo 7 · Seguridad y ambiente", url: file("1hRunADIQ9XvqYxVPvbOXgmqK3wYgWAPz"), size: { es: "28 págs.", en: "28 pp." }, text: { es: "Obligaciones de seguridad laboral y ambientales durante la obra.", en: "Workplace safety and environmental duties during construction." } },
  { name: "Matriz de responsabilidades", url: file("11T_-IR-QWGY3p31bI3lNSk4weWHn2hzg"), size: { es: "Excel", en: "Excel" }, text: { es: "Quién diseña, compra, instala y prueba cada cosa.", en: "Who designs, buys, installs and tests each thing." } },
  { name: "Modelo de contrato", url: file("1l3B5Qs4BFjKVFaNCiD9jVybPA9GT8Y1a"), size: { es: "Word", en: "Word" }, text: { es: "Contrato a precio alzado con pagos de 2026 a 2030, anticipo del 20% y penas de hasta 10%.", en: "Fixed-price contract with payments from 2026 to 2030, a 20% advance and penalties of up to 10%." } },
  { name: "Forma 01 · Puntos", url: file("1x4yvBpfMhSkPyKUbuu69BnHpPdWPjipo"), size: { es: "Excel", en: "Excel" }, text: { es: "Cómo se califican las ofertas: 50 puntos técnicos y 50 económicos.", en: "How bids are scored: 50 technical points and 50 for price." } },
];

export const SOURCES: { group: L; items: { name: string; url: string; text: L }[] }[] = [
  {
    group: { es: "Fuentes oficiales", en: "Official sources" },
    items: [
      { name: "Carpeta de la licitación (Google Drive)", url: DRIVE, text: { es: "Los documentos originales. Licitación LO-09-JZO-009JZO001-I-65-2026.", en: "The original documents. Tender LO-09-JZO-009JZO001-I-65-2026." } },
      { name: "SETRAN Jalisco · Rutas de transporte público", url: "https://mobilitydatabase.org/feeds/mdb-3632", text: { es: "Datos oficiales de tren ligero, Mi Macro y camiones, en formato GTFS. Versión del 28 de diciembre de 2026.", en: "Official light rail, Mi Macro and bus data, in GTFS format. Version of 28 December 2026." } },
      { name: "Proyectos México", url: "https://www.proyectosmexico.gob.mx/proyecto_inversion/servicio-publico-ferroviario-de-pasajeros/", text: { es: "Ficha oficial de los trenes de pasajeros, la página donde probablemente se enlaza la carpeta. No pudimos confirmarlo porque no abría cuando la revisamos.", en: "Official page for the passenger rail programme, and probably where the folder is linked from. We could not confirm it because the page would not load when we checked." } },
      { name: "ATTRAPI · Licitaciones", url: "https://www.gob.mx/attrapi/articulos/licitaciones-attrapi?state=published", text: { es: "Convocatorias de la agencia de trenes, incluida la compra de 52 trenes.", en: "The rail agency’s tenders, including the purchase of 52 trains." } },
      { name: "ATTRAPI · Nuevas vías", url: "https://www.gob.mx/attrapi/articulos/construccion-de-nuevas-vias-ferroviarias-nacionales?state=published", text: { es: "Página de la agencia sobre la construcción de nuevas vías.", en: "The agency’s page on new railway construction." } },
      { name: "SEMARNAT · Gaceta 0056/26", url: "https://sinat.semarnat.gob.mx:8443/Gacetas/archivos2026/gaceta_0056-26.pdf", text: { es: "Aviso de la consulta pública ambiental de la sección 1.", en: "Notice of the public environmental consultation for section 1." } },
      { name: "SEMARNAT · Consulta de trámites", url: "https://app.semarnat.gob.mx/consulta-tramite/#/portal-consulta", text: { es: "Busca la clave 14JA2026V0190 para leer la manifestación de impacto ambiental.", en: "Search for project key 14JA2026V0190 to read the environmental impact statement." } },
      { name: "Compras MX · Estudios Irapuato-Guadalajara", url: "https://comprasmx.buengobierno.gob.mx/sitiopublico/#/sitiopublico/detalle/b0ba060b3f8c4de0b68650ecb1026b0c/procedimiento", text: { es: "La licitación de 2025 para los estudios del tramo.", en: "The 2025 tender for the studies behind this section." } },
      { name: "Diario Oficial · Decreto de 2023", url: "https://dof.gob.mx/nota_detalle.php?codigo=5708967&fecha=20/11/2023", text: { es: "Declara área prioritaria el tren de pasajeros.", en: "Declares passenger rail a priority area." } },
    ],
  },
  {
    group: { es: "Prensa", en: "Press" },
    items: [
      { name: "Correo", url: "https://periodicocorreo.com.mx/vida-publica/2026/nov/24/presentan-6-ofertas-para-la-licitacion-del-tren-de-pasajeros-irapuato-guadalajara-cuanto-podria-costar-172267.html", text: { es: "Las seis ofertas, con montos.", en: "The six bids, with amounts." } },
      { name: "T21", url: "https://t21.com.mx/caf-gana-proyecto-de-senalizacion-y-telecomunicaciones-del-tren-irapuato-guadalajara/", text: { es: "CAF gana la señalización.", en: "CAF wins the signalling contract." } },
      { name: "Meganoticias", url: "https://www.meganoticias.mx/guadalajara/noticia/firman-convenio-para-facilitar-construcci%C3%B3n-del-tren-irapuato-guadalajara/787851", text: { es: "Derecho de vía y el caso de Pueblo Quieto, en Guadalajara.", en: "Land for the line, and the Pueblo Quieto neighbourhood in Guadalajara." } },
      { name: "El Informador", url: "https://www.informador.mx/jalisco/de-guadalajara-a-cdmx-en-tren-en-esta-fecha-se-habilitaria-el-nuevo-tramo-ferroviario-20261218-0106.html", text: { es: "El arranque de obra se mueve a 2027.", en: "The construction start moves to 2027." } },
      { name: "Luces del Siglo", url: "https://lucesdelsiglo.com/2026/12/17/incumplen-meta-de-licitaciones-ferroviarias-de-2026-nacional/", text: { es: "Críticas a la transparencia de las licitaciones ferroviarias.", en: "Criticism of how transparent the rail tenders have been." } },
      { name: "Normateca Ambiental", url: "https://normatecambiental.org/2026/11/17/consulta-publica-del-proyecto-tren-de-pasajeros-irapuato-guadalajara-seccion-1/", text: { es: "Resumen de la consulta ambiental (El Colegio de México).", en: "Summary of the environmental consultation (El Colegio de México)." } },
    ],
  },
];

export const PARTS: { id: string; name: L; text: L; ref: string }[] = [
  { id: "signal", name: { es: "Señal lateral", en: "Lineside signal" }, text: { es: "El semáforo del tren. Si algo falla, se pone en rojo, porque el sistema siempre debe caer del lado seguro.", en: "The train’s traffic light. If anything fails it turns red, because the system must always fail to the safe side." }, ref: "Anexo 2, 1.1.2" },
  { id: "counter", name: { es: "Contador de ejes", en: "Axle counter" }, text: { es: "Cuenta las ruedas que entran y salen de cada tramo. Si no salieron todas, el tramo sigue ocupado.", en: "Counts the wheels entering and leaving each block. If they have not all left, the block is still occupied." }, ref: "Anexo 2, parte 2" },
  { id: "balise", name: { es: "Baliza ETCS", en: "ETCS balise" }, text: { es: "Una placa entre los rieles le dice al tren hasta dónde puede avanzar y a qué velocidad. La línea arranca con ETCS nivel 1, listo para crecer a nivel 2.", en: "A plate between the rails tells the train how far it may go and how fast. The line starts with ETCS level 1, ready to grow to level 2." }, ref: "Anexo 2, 3.1" },
  { id: "interlocking", name: { es: "Enclavamiento", en: "Interlocking" }, text: { es: "La computadora que impide rutas en conflicto. Cada una cuida cerca de una quinta parte de la línea y debe cumplir SIL 4, el nivel más alto de seguridad.", en: "The computer that blocks conflicting routes. Each one looks after about a fifth of the line and must meet SIL 4, the highest safety level." }, ref: "Anexo 2, 2.1" },
  { id: "hotbox", name: { es: "Detector de cajas calientes", en: "Hot axle-box detector" }, text: { es: "Mide con infrarrojo la temperatura de las ruedas al pasar. Habrá uno al menos cada 75 km.", en: "Reads wheel temperatures by infrared as the train passes. There will be one at least every 75 km." }, ref: "Anexo 2, DCC-002" },
  { id: "falling", name: { es: "Detector de caída de objetos", en: "Fallen-object detector" }, text: { es: "Avisa si algo cae a la vía. Va a ambos lados de cada puente vehicular y a la salida de los túneles.", en: "Raises the alarm if something drops onto the track. Fitted on both sides of every road bridge and at tunnel exits." }, ref: "Anexo 2, DCO-001" },
  { id: "control", name: { es: "Centro de control", en: "Control centre" }, text: { es: "Desde aquí se dirige toda la línea. Hay un segundo centro, cerca de Zapopan, listo para tomar el mando.", en: "The whole line is run from here. A second centre, near Zapopan, stands ready to take over." }, ref: "TdR, 4.1" },
];
