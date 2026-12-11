# Writes landing/es/index.html from landing/index.html: the English page is the source, this table is the Spanish.
# Run it after editing the English page:  python tools/landing_es.py
# It stops at the first English string it can't find, so a changed sentence can't slip through untranslated.
# New sentences have to be added to PAIRS by hand; read the text it prints to check none was left in English.
import io, os, sys, re, json

root = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'landing')
s = io.open(os.path.join(root, 'index.html'), encoding='utf-8').read()

PAIRS = [
    # head
    ('<html lang="en">', '<html lang="es">'),
    ('Kobo: a 3D room planner to try furniture before it’s made', 'Kobo: planificador 3D para probar muebles en tu casa'),
    ('Draw your home in 3D, to the centimetre. Import a carpenter’s nightstand, a shop’s paint or a new floor and see it in your own room before you buy or build.',
     'Dibuja tu casa en 3D, al centímetro. Importa la mesita de un carpintero, una pintura o un suelo y míralo en tu habitación antes de comprar o construir.'),
    ('<link rel="canonical" href="https://kobo.design/">', '<link rel="canonical" href="https://kobo.design/es/">'),
    ('<meta property="og:url" content="https://kobo.design/">', '<meta property="og:url" content="https://kobo.design/es/">'),
    ('<meta property="og:locale" content="en_GB">\n<meta property="og:locale:alternate" content="es_ES">', '<meta property="og:locale" content="es_ES">\n<meta property="og:locale:alternate" content="en_GB">'),
    ('content="A bedroom drawn in 3D in Kobo, with a bed, two wooden bedside tables, sage panelling and an oak floor."',
     'content="Un dormitorio dibujado en 3D en Kobo, con una cama, dos mesitas de madera, un friso verde salvia y un suelo de roble."'),
    ('<link rel="icon" href="favicon.svg"', '<link rel="icon" href="../favicon.svg"'),
    # header
    ('>Skip to the page<', '>Saltar a la página<'),
    ('aria-label="Kobo, home"', 'aria-label="Kobo, inicio"'),
    ('<nav class="top-nav" aria-label="Page">', '<nav class="top-nav" aria-label="Página">'),
    ('>For you</a>', '>Para ti</a>'),
    ('>For makers</a>', '>Para artesanos</a>'),
    ('>For shops</a>', '>Para tiendas</a>'),
    ('<a class="lang" href="es/" hreflang="es" lang="es">Español</a>', '<a class="lang" href="../" hreflang="en" lang="en">English</a>'),
    ('>Open Kobo</a>', '>Abrir Kobo</a>'),
    # hero
    ('Try it in your own home before it’s made.', 'Pruébalo en tu casa antes de que esté hecho.'),
    ('Kobo keeps your home in 3D, measured to the centimetre. Import a carpenter’s nightstand, a shop’s paint or a new floor, and see it between your own walls.',
     'Kobo guarda tu casa en 3D, medida al centímetro. Importa la mesita de un carpintero, la pintura de una tienda o un suelo nuevo, y míralo entre tus propias paredes.'),
    ('How it works<svg', 'Cómo funciona<svg'),
    ('alt="A bedroom in 3D, 360 by 420 cm: a double bed, a wardrobe and a rug on a pale oak floor, with white panelling behind the bed."',
     'alt="Un dormitorio en 3D de 360 por 420 cm: una cama doble, un armario y una alfombra sobre un suelo de roble claro, con un friso blanco detrás de la cama."'),
    ('<b>Your bedroom</b><small class="num"><span data-u="floor 3.6 4.2">360 × 420 cm</span> · kept in your account</small>', '<b>Tu dormitorio</b><small class="num"><span data-u="floor 3.6 4.2">360 × 420 cm</span> · guardado en tu cuenta</small>'),
    ('>Import into this room</h2>', '>Importar a esta habitación</h2>'),
    ('<b>Bedside tables</b><small>From a carpenter · ', '<b>Mesitas de noche</b><small>De un carpintero · '),
    ('<b>Sage on the panelling</b><small>From a paint chart · <span class="num" data-u="area 4.3">4.3 m²</span>', '<b>Salvia en el friso</b><small>De una carta de colores · <span class="num" data-u="area 4.3">4,3 m²</span>'),
    ('<b>Honey oak floor</b><small>From a wood shop · <span class="num" data-u="area 15.1">15.1 m²</span>', '<b>Suelo de roble miel</b><small>De una tienda de maderas · <span class="num" data-u="area 15.1">15,1 m²</span>'),
    ('These are Kobo’s own renders of one room, not drawings of it.', 'Son imágenes que genera el propio Kobo de una habitación, no dibujos.'),
    # doors
    ('One home, three ways in.', 'Una casa, tres maneras de entrar.'),
    ('The person who wants a piece, the person who makes it and the shop that sells the wood all work on the same measured room.',
     'Quien quiere un mueble, quien lo hace y la tienda que vende la madera trabajan sobre la misma habitación medida.'),
    ('aria-label="Who are you?"', 'aria-label="¿Quién eres?"'),
    ('data-door="client">I want a piece</button>', 'data-door="client">Quiero un mueble</button>'),
    ('data-door="maker">I make furniture</button>', 'data-door="maker">Hago muebles</button>'),
    ('data-door="shop">I sell materials</button>', 'data-door="shop">Vendo materiales</button>'),
    # client
    ('“I want a nightstand for my bedroom.”', '«Quiero una mesita de noche para mi dormitorio.»'),
    ('<b>Measure once.</b> Draw your room from a tape measure: its walls, its window, its door. It stays in your account, so it’s there the next time you want something.',
     '<b>Mide una vez.</b> Dibuja tu habitación con una cinta métrica: sus paredes, su ventana, su puerta. Se queda en tu cuenta, así que estará ahí la próxima vez que quieras algo.'),
    ('<b>Import the piece.</b> Open a carpenter’s nightstand and place it in your room. It arrives at its real size and you move it by the centimetre.',
     '<b>Importa el mueble.</b> Abre la mesita de un carpintero y colócala en tu habitación. Llega a su tamaño real y la mueves centímetro a centímetro.'),
    ('<b>Buy it or build it.</b> Buy it made, buy the kit, or follow the cut list yourself. You pay the maker in their own shop, not in Kobo.',
     '<b>Cómprala o hazla.</b> Cómprala hecha, compra el kit o sigue tú el despiece. Pagas a quien la hace en su propia tienda, no en Kobo.'),
    ('>Draw your room</a>', '>Dibuja tu habitación</a>'),
    ('The bedroom’s plan: 360 cm wide and 420 cm long, with a bedside table 48 cm from the side wall.',
     'El plano del dormitorio: 360 cm de ancho y 420 cm de largo, con una mesita a 48 cm de la pared lateral.'),
    ('The plan Kobo draws from your measurements. The two green pieces are the nightstands you imported.',
     'El plano que Kobo dibuja con tus medidas. Las dos piezas verdes son las mesitas que has importado.'),
    ('<b>Bedside table</b>', '<b>Mesita de noche</b>'),
    ('<span data-u="dims .45 .4 .5">45 × 40 × 50 cm</span> · pine, 18 mm', '<span data-u="dims .45 .4 .5">45 × 40 × 50 cm</span> · pino, 18 mm'),
    ('<span class="pill">Made · ', '<span class="pill">Hecha · '),
    ('Example prices: each maker sets their own.', 'Precios de ejemplo: cada artesano pone los suyos.'),
    # maker
    ('“I’m a carpenter. I make furniture.”', '«Soy carpintero. Hago muebles.»'),
    ('<b>Show how it’s made.</b> Kobo takes a piece apart into its parts, a cut plan, the fixings and what it costs to make, like the booklet in a flat-pack box.',
     '<b>Enseña cómo se hace.</b> Kobo desmonta un mueble en sus piezas, un plano de corte, los herrajes y lo que cuesta hacerlo, como el folleto de un mueble en kit.'),
    ('<b>Publish it as a project.</b> It goes in Explore. Anyone can place it in their own room and see that it fits before they ask you for it.',
     '<b>Publícalo como proyecto.</b> Aparece en la galería de Kobo. Cualquiera puede colocarlo en su habitación y ver que cabe antes de encargártelo.'),
    ('<b>Sell it your way.</b> Made, as a kit, or both: each with your price and a link to your own shop. Kobo takes no part in the sale.',
     '<b>Véndelo a tu manera.</b> Hecho, en kit o las dos cosas: cada una con tu precio y un enlace a tu propia tienda. Kobo no interviene en la venta.'),
    ('<span class="tag">Today</span> You publish the pieces Kobo can take apart (a bedside table, a chest of drawers, a bookcase) with your boards and runners. Selling needs a seller account.',
     '<span class="tag">Hoy</span> Publicas los muebles que Kobo sabe desmontar (una mesita de noche, una cómoda, una estantería) con tus tableros y tus guías. Para vender hace falta una cuenta de vendedor.'),
    ('<span class="tag soon">Coming</span> Your own designs, drawn from scratch.', '<span class="tag soon">Pronto</span> Tus propios diseños, dibujados desde cero.'),
    ('>See a piece taken apart</a>', '>Ver un mueble desmontado</a>'),
    ('alt="A bedside table with two drawers, drawn in ink outlines."', 'alt="Una mesita de noche de dos cajones, dibujada con contornos a tinta."'),
    ('<span>Together</span>', '<span>Montada</span>'),
    ('aria-label="Take the bedside table apart"', 'aria-label="Desmontar la mesita"'),
    ('<span>Apart</span>', '<span>Desmontada</span>'),
    ('Drag it. This is Kobo’s How it’s made view of the same bedside table.', 'Arrástralo. Es la vista «Cómo se hace» de Kobo, con la misma mesita.'),
    ('<h4 class="sec-h">Parts</h4>', '<h4 class="sec-h">Piezas</h4>'),
    ('<span>Sides</span><span class="num" data-u="cut .407 .397">40.7 × 39.7 cm</span>', '<span>Laterales</span><span class="num" data-u="cut .407 .397">40,7 × 39,7 cm</span>'),
    ('<span>Top</span><span class="num" data-u="cut .45 .4">45.0 × 40.0 cm</span>', '<span>Tapa</span><span class="num" data-u="cut .45 .4">45,0 × 40,0 cm</span>'),
    ('<span>Bottom</span><span class="num" data-u="cut .414 .397">41.4 × 39.7 cm</span>', '<span>Base</span><span class="num" data-u="cut .414 .397">41,4 × 39,7 cm</span>'),
    ('<span>Drawer fronts</span><span class="num" data-u="cut .41 .191">41.0 × 19.1 cm</span>', '<span>Frentes de cajón</span><span class="num" data-u="cut .41 .191">41,0 × 19,1 cm</span>'),
    ('<span>Runners, soft-close</span>', '<span>Guías de cierre suave</span>'),
    ('11 kinds of part in all, with the screws, the glue and the tools.', '11 tipos de pieza en total, con los tornillos, la cola y las herramientas.'),
    # shop
    ('“I sell wood, tools and materials.”', '«Vendo madera, herramientas y materiales.»'),
    ('<h4>Be on the cut list</h4>', '<h4>Aparece en el plano de corte</h4>'),
    ('List your boards, paint, flooring and mouldings with their price and the page where people buy them. When a piece is cut from your board, your board is on its cut plan and on the shopping list of everyone who builds it.',
     'Publica tus tableros, pinturas, suelos y molduras con su precio y la página donde se compran. Cuando un mueble se corta de tu tablero, tu tablero sale en su plano de corte y en la lista de la compra de todo el que lo construye.'),
    ('<span class="tag">Today</span> Shops list products in Kobo’s catalogue, with a 3D model if they have one.',
     '<span class="tag">Hoy</span> Las tiendas publican productos en el catálogo de Kobo, con su modelo 3D si lo tienen.'),
    ('<b>Pine board, 18 mm</b><small>Your shop · ', '<b>Tablero de pino, 18 mm</b><small>Tu tienda · '),
    ('<span class="num clay">1 sheet</span>', '<span class="num clay">1 tablero</span>'),
    ('aria-label="One board with the bedside table’s fourteen parts laid out on it to be cut."', 'aria-label="Un tablero con las catorce piezas de la mesita colocadas para cortarlas."'),
    ('The cut plan Kobo draws for the bedside table: fourteen parts from one of your boards.', 'El plano de corte que Kobo dibuja para la mesita: catorce piezas de uno de tus tableros.'),
    ('<h4>Put Kobo on your own site</h4>', '<h4>Pon Kobo en tu web</h4>'),
    ('A button beside your product: <i>See it in your home</i>. Your customer’s home is already in their account, so previewing is only a matter of importing your product into it.',
     'Un botón junto a tu producto: <i>Verlo en tu casa</i>. La casa de tu cliente ya está en su cuenta, así que previsualizar es solo cuestión de importar tu producto a ella.'),
    ('<span class="tag soon">Coming</span> The widget isn’t built yet. What you see here is how it will work.',
     '<span class="tag soon">Pronto</span> El widget aún no está hecho. Lo que ves aquí es cómo funcionará.'),
    ('your-shop.example/honey-oak', 'tu-tienda.example/roble-miel'),
    ('<span class="tag soon">Preview</span>', '<span class="tag soon">Vista previa</span>'),
    ('<b>Honey oak flooring</b><small>Your product page</small>', '<b>Suelo de roble miel</b><small>La página de tu producto</small>'),
    ('<span id="widget-go-t">See it in your home</span>', '<span id="widget-go-t">Verlo en tu casa</span>'),
    ('alt="The customer’s own bedroom with the honey oak floor laid in it."', 'alt="El dormitorio del cliente con el suelo de roble miel puesto."'),
    ('<b>Their bedroom, your floor.</b> It needs <span class="num" data-u="order 15.1">15.1 m²</span>.', '<b>Su dormitorio, tu suelo.</b> Necesita <span class="num" data-u="order 15.1">15,1 m²</span>.'),
    ('>List your products</a>', '>Publica tus productos</a>'),
    # today / next
    ('What works today, and what’s next.', 'Lo que funciona hoy y lo que viene.'),
    ('<h3 class="sec-h">Today</h3>', '<h3 class="sec-h">Hoy</h3>'),
    ('Rooms and whole flats, drawn from measurements', 'Habitaciones y pisos enteros, dibujados a partir de sus medidas'),
    ('Your homes in your account, shared with others, with versions', 'Tus casas en tu cuenta, compartidas con otras personas y con versiones'),
    ('A catalogue with shops’ own products and their prices', 'Un catálogo con productos de tiendas y sus precios'),
    ('How it’s made: parts, cut plan, fixings and cost', 'Cómo se hace: piezas, plano de corte, herrajes y coste'),
    ('Pieces published as projects, sold made or as a kit from the maker’s own shop', 'Muebles publicados como proyectos, vendidos hechos o en kit desde la tienda de quien los hace'),
    ('<h3 class="sec-h">Next</h3>', '<h3 class="sec-h">Pronto</h3>'),
    ('<li>Makers’ own designs, drawn from scratch</li>', '<li>Diseños propios de los artesanos, dibujados desde cero</li>'),
    ('<li>The widget for shops’ websites</li>', '<li>El widget para las webs de las tiendas</li>'),
    ('<li>Buildings: several floors in one project</li>', '<li>Edificios: varias plantas en un proyecto</li>\n        <li>Kobo en español: hoy la aplicación está en inglés</li>'),
    # questions
    ('Questions and answers.', 'Preguntas y respuestas.'),
    ('What is Kobo?', '¿Qué es Kobo?'),
    ('Is Kobo free?', '¿Kobo es gratis?'),
    ('Yes, for one private home with all its rooms, and for everything you publish: publish as many projects as you like. Plans for more private homes are coming. Selling, by listing products or linking a piece to your own shop, needs a seller account.',
     'Sí, para una casa privada con todas sus habitaciones, y para todo lo que publiques: puedes publicar tantos proyectos como quieras. Pronto habrá planes para más casas privadas. Para vender, publicando productos o enlazando un mueble a tu propia tienda, hace falta una cuenta de vendedor.'),
    ('Free: one private home with all its rooms, and unlimited published projects.',
     'Gratis: una casa privada con todas sus habitaciones y proyectos publicados sin límite.'),
    ('Kobo is a 3D home planner that runs in the browser. You draw a room or a whole flat from its measurements, to the centimetre, then furnish and decorate it, and try furniture, paint and flooring in it before you buy or build anything.',
     'Kobo es un planificador de casas en 3D que funciona en el navegador. Dibujas una habitación o un piso entero a partir de sus medidas, al centímetro, lo amueblas y lo decoras, y pruebas muebles, pintura y suelos en él antes de comprar o construir nada.'),
    ('Do I need an account to use Kobo?', '¿Necesito una cuenta para usar Kobo?'),
    ('No. You can draw and furnish a room without one, and your homes then stay in the browser you drew them in. Sign in to keep them in your account, share them with other people and publish them.',
     'No. Puedes dibujar y amueblar una habitación sin cuenta, y tus casas se quedan entonces en el navegador donde las dibujaste. Inicia sesión para guardarlas en tu cuenta, compartirlas con otras personas y publicarlas.'),
    ('What does Kobo work out for me?', '¿Qué calcula Kobo por mí?'),
    ('From the room’s real measurements Kobo works out a shopping list: how many litres and tins of paint, how many rolls of wallpaper, and what each product costs. For a piece of furniture it works out the parts, a cut plan on standard boards, the fixings and the cost to make it.',
     'A partir de las medidas reales de la habitación, Kobo calcula una lista de la compra: cuántos litros y botes de pintura, cuántos rollos de papel pintado y lo que cuesta cada producto. Para un mueble calcula las piezas, un plano de corte sobre tableros estándar, los herrajes y lo que cuesta hacerlo.'),
    ('Can I see a piece of furniture in my own room before I buy it?', '¿Puedo ver un mueble en mi propia habitación antes de comprarlo?'),
    ('Yes. A piece published in Kobo can be placed in your own room, where it arrives at its real size and you move it by the centimetre. You see whether it fits before you pay for it or build it.',
     'Sí. Un mueble publicado en Kobo se puede colocar en tu habitación, donde llega a su tamaño real y lo mueves centímetro a centímetro. Ves si cabe antes de pagarlo o de construirlo.'),
    ('I make furniture. Can I sell my pieces through Kobo?', 'Hago muebles. ¿Puedo vender mis piezas a través de Kobo?'),
    ('You can publish a piece as a project, with its parts, cut plan and cost, and offer it made or as a kit, each with your price and a link to your own shop. The sale happens in your shop and Kobo takes no part in it. Today this covers the pieces Kobo can take apart: a bedside table, a chest of drawers and a bookcase. Your own designs drawn from scratch are coming.',
     'Puedes publicar un mueble como proyecto, con sus piezas, su plano de corte y su coste, y ofrecerlo hecho o en kit, cada opción con tu precio y un enlace a tu propia tienda. La venta se hace en tu tienda y Kobo no interviene. Hoy esto vale para los muebles que Kobo sabe desmontar: una mesita de noche, una cómoda y una estantería. Tus propios diseños dibujados desde cero llegarán pronto.'),
    ('I run a shop. How do my products get into Kobo?', 'Tengo una tienda. ¿Cómo llegan mis productos a Kobo?'),
    ('Shops list their boards, paint, wallpaper, flooring, mouldings and furniture in Kobo’s catalogue, each with its sizes, a photo or a 3D model, its price and the page where people buy it. People then place those products in their own rooms, and they appear on shopping lists and cut plans.',
     'Las tiendas publican sus tableros, pinturas, papeles pintados, suelos, molduras y muebles en el catálogo de Kobo, cada uno con sus medidas, una foto o un modelo 3D, su precio y la página donde se compra. La gente coloca esos productos en sus habitaciones, y aparecen en las listas de la compra y en los planos de corte.'),
    ('Is there a Kobo widget for my shop’s website?', '¿Hay un widget de Kobo para la web de mi tienda?'),
    ('Not yet. It is planned: a button beside a product that says See it in your home and opens the customer’s own room with the product imported into it.',
     'Todavía no. Está previsto: un botón junto a un producto que dice Verlo en tu casa y abre la habitación del cliente con el producto importado.'),
    ('<a href="#questions">Questions</a>', '<a href="#questions">Preguntas</a>'),
    ('<a href="tools/">Tool comparisons</a>', '<a href="herramientas/">Comparativas de herramientas</a>'),
    # close + footer
    ('Start with one room.', 'Empieza por una habitación.'),
    ('Free for one private home and everything you publish. Plans for more homes are coming. You don’t need an account to look around: your homes stay in this browser until you sign in.',
     'Gratis para una casa privada y para todo lo que publiques. Pronto habrá planes para más casas. No necesitas cuenta para echar un vistazo: tus casas se quedan en este navegador hasta que inicias sesión.'),
    ('<p>Your home, measured to the centimetre.</p>', '<p>Tu casa, medida al centímetro.</p>'),
    ('<a href="es/" hreflang="es" lang="es">Español</a>', '<a href="../" hreflang="en" lang="en">English</a>'),
]
for a, b in PAIRS:
    if a not in s:
        sys.exit('NOT FOUND: ' + a[:90])
    s = s.replace(a, b)

# files one folder up
s = s.replace('href="img/', 'href="../img/').replace('src="img/', 'src="../img/')
s = s.replace('href="landing.css"', 'href="../landing.css"').replace('src="landing.js"', 'src="../landing.js"')

# the structured data: this page and its questions are the Spanish ones; the app itself stays in English
m = re.search(r'(<script type="application/ld\+json">\n)(.*?)(\n</script>)', s, re.S)
ld = json.loads(m.group(2))
for g in ld['@graph']:
    if g['@type'] == 'WebPage':
        g.update({'@id': 'https://kobo.design/es/#page', 'url': 'https://kobo.design/es/', 'inLanguage': 'es'})
    if g['@type'] == 'FAQPage':
        g.update({'@id': 'https://kobo.design/es/#faq', 'inLanguage': 'es'})
s = s[:m.start(2)] + json.dumps(ld, ensure_ascii=False, indent=1) + s[m.end(2):]

os.makedirs(os.path.join(root, 'es'), exist_ok=True)
io.open(os.path.join(root, 'es', 'index.html'), 'w', encoding='utf-8', newline='\n').write(s)

# what a reader sees, to check nothing was left in English
body = s[s.index('<a class="skip"'):]
body = re.sub(r'<script.*?</script>', '', body, flags=re.S)
txt = re.sub(r'<[^>]+>', '\n', body)
print('\n'.join(l.strip() for l in txt.splitlines() if l.strip()))
