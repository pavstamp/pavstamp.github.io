import json, html, os
OUT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
import hashlib
def ver(f): return hashlib.md5(open(os.path.join(OUT,f),"rb").read()).hexdigest()[:8]
WA_NUM = "5516997071216"
WA = f"https://wa.me/{WA_NUM}?text=Ol%C3%A1%2C%20vim%20pelo%20site%20e%20quero%20um%20or%C3%A7amento"
TEL = "tel:+5516997071216"
IG = "https://www.instagram.com/pavstamp/"
CITIES = ["Araraquara","São Carlos","Américo Brasiliense","Matão","Ibaté","Santa Lúcia","Rincão","Gavião Peixoto","Boa Esperança do Sul","Motuca"]

MARK = '''<svg viewBox="0 0 100 100" aria-hidden="true"><g stroke-linejoin="round" stroke-width="5">
<path d="M2.5 2.5H57.5L52.5 37.5H24.5V54.5H2.5Z" fill="#de5b18" stroke="#de5b18"/>
<path d="M68.5 2.5H97.5V38.5H63.5Z" fill="#5a5a5b" stroke="#5a5a5b"/>
<path d="M2.5 63.5H28.5L33.5 97.5H2.5Z" fill="#8f8f90" stroke="#8f8f90"/>
<path d="M35.5 47.5H97.5V97.5H43Z" fill="#5a5a5b" stroke="#5a5a5b"/></g></svg>'''

ICON = {
 "wa": '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.8 12 12 0 0 0 4.6 4c1.7.7 2.4.8 3.2.7.5-.1 1.5-.6 1.8-1.2.2-.6.2-1.1.1-1.2l-.4-.2Z"/></svg>',
 "ig": '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.8" d="M7 2.5h10A4.5 4.5 0 0 1 21.5 7v10a4.5 4.5 0 0 1-4.5 4.5H7A4.5 4.5 0 0 1 2.5 17V7A4.5 4.5 0 0 1 7 2.5Z"/><circle cx="12" cy="12" r="4.2" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="17.4" cy="6.6" r="1.1" fill="currentColor"/></svg>',
 "tel": '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" d="M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A17 17 0 0 1 3 5a2 2 0 0 1 2-2Z"/></svg>',
 "check": '<svg viewBox="0 0 20 20" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="m4 10.5 4 4 8-9"/></svg>',
 "plus": '<svg viewBox="0 0 20 20" aria-hidden="true"><path stroke="currentColor" stroke-width="1.8" stroke-linecap="round" d="M10 4v12M4 10h12"/></svg>',
 "menu": '<svg viewBox="0 0 20 20" aria-hidden="true"><path stroke="currentColor" stroke-width="1.8" stroke-linecap="round" d="M3 6h14M3 10h14M3 14h14"/></svg>',
 "close": '<svg viewBox="0 0 20 20" aria-hidden="true"><path stroke="currentColor" stroke-width="1.8" stroke-linecap="round" d="m5 5 10 10M15 5 5 15"/></svg>',
 "prev": '<svg viewBox="0 0 20 20" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="m12 4-6 6 6 6"/></svg>',
 "next": '<svg viewBox="0 0 20 20" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="m8 4 6 6-6 6"/></svg>',
}

NAV = [("index.html","Início"),("concreto-estampado.html","Concreto estampado"),("cimento-queimado.html","Cimento queimado"),("techstone-e-pedras.html","Techstone e pedras"),("obras.html","Obras"),("contato.html","Contato")]

def head(title, desc, cur, extra=""):
    links = "".join(f'<a href="{h}"{" aria-current=\"page\"" if h==cur else ""}>{t}</a>' for h,t in NAV)
    return f'''<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title}</title>
<meta name="description" content="{html.escape(desc)}">
<meta property="og:title" content="{title}">
<meta property="og:description" content="{html.escape(desc)}">
<meta property="og:type" content="website">
<meta property="og:locale" content="pt_BR">
<meta name="theme-color" content="#292e31">
<link rel="icon" href="favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@600&family=Barlow:ital,wght@0,400;0,500;0,600;1,600&display=swap" rel="stylesheet">
<link rel="stylesheet" href="styles.css?v={ver("styles.css")}">
{extra}</head>
<body>
<a class="skip" href="#conteudo">Pular para o conteúdo</a>
<header class="site-head" id="topo">
<div class="head-in">
<a class="brand" href="index.html" aria-label="Pav Stamp, página inicial">{MARK}<span class="brand-txt"><span class="wm">PAV <em>stamp</em></span><small class="tag">Pisos arquitetônicos</small></span></a>
<nav class="nav" id="menu" aria-label="Principal">{links}<a class="nav-cta" href="{WA}" target="_blank" rel="noopener">Pedir orçamento</a></nav>
<a class="btn btn-primary head-cta" href="{WA}" target="_blank" rel="noopener">{ICON["wa"]}Orçamento</a>
<button class="menu-btn" type="button" id="menu-btn" aria-expanded="false" aria-controls="menu" aria-label="Abrir menu">{ICON["menu"]}</button>
</div>
</header>
<main id="conteudo">
'''

def foot():
    nav = "".join(f'<li><a href="{h}">{t}</a></li>' for h,t in NAV[1:])
    return f'''</main>
<footer class="site-foot">
<div class="foot-in">
<div><a class="brand" href="index.html" aria-label="Pav Stamp, página inicial">{MARK}<span class="brand-txt"><span class="wm">PAV <em>stamp</em></span><small class="tag">Pisos arquitetônicos</small></span></a>
<p>Concreto estampado, cimento queimado e limpeza e manutenção de Techstone e pedras. 25 anos de experiência em Araraquara e região.</p></div>
<div><h4>Páginas</h4><ul>{nav}</ul></div>
<div><h4>Contato</h4><ul><li><a href="{WA}" target="_blank" rel="noopener">WhatsApp (16) 99707-1216</a></li><li><a href="{TEL}">Telefone (16) 99707-1216</a></li><li><a href="{IG}" target="_blank" rel="noopener">Instagram @pavstamp</a></li></ul></div>
<div><h4>Onde atendemos</h4><p>{", ".join(CITIES[:-1])} e {CITIES[-1]}.</p></div>
</div>
<div class="foot-base"><span>© Pav Stamp. Araraquara, SP.</span><span>(16) 99707-1216</span></div>
</footer>
<script src="main.js?v={ver("main.js")}"></script>
</body>
</html>
'''

def cta_band(title="Conte o que você precisa e receba seu orçamento", text="Mande pelo WhatsApp uma foto do local e as medidas aproximadas. Respondemos com os próximos passos e marcamos a visita."):
    return f'''<section class="band-dark section">
<div class="page cta-band">
<div><h2>{title}</h2><p>{text}</p></div>
<div><div class="actions"><a class="btn btn-primary" href="{WA}" target="_blank" rel="noopener">{ICON["wa"]}Pedir orçamento pelo WhatsApp</a></div>
<p class="cta-phone">Prefere ligar? <a href="{TEL}">(16) 99707-1216</a></p></div>
</div>
</section>
'''

def faq(items):
    return "".join(f'<details><summary>{q}{ICON["plus"]}</summary><p>{a}</p></details>' for q,a in items)

def checks(items):
    return '<ul class="checks">' + "".join(f'<li>{ICON["check"]}<span>{i}</span></li>' for i in items) + '</ul>'

def steps(items, cls=""):
    return f'<ol class="steps {cls}">' + "".join(f'<li><h3>{t}</h3><p>{d}</p></li>' for t,d in items) + '</ol>'

# ---------- obras (dados) ----------
WORKS = [
 ("garagem-cinza","Garagem","Pedra retangular, cinza","retangular"),
 ("piscina-irregular","Área de piscina","Pedra irregular em dois tons","irregular"),
 ("madeira-jardim","Caminho no jardim","Madeira, placas soltas no gramado","madeira"),
 ("leque-cinza","Pátio","Leque, cinza","leque"),
 ("garagem-areia","Garagem","Pedra retangular, areia","retangular"),
 ("varanda-madeira","Varanda","Madeira com faixa de tijolo e pedra","madeira"),
 ("churrasqueira","Área de churrasqueira","Pedra retangular cinza e pedra irregular areia","irregular"),
 ("tijolo-espinha","Piso de tijolo","Tijolo em espinha de peixe, amarelo","leque"),
 ("corredor-cinza","Corredor lateral","Pedra retangular, cinza","retangular"),
 ("irregular-cinza","Calçada","Pedra irregular, cinza","irregular"),
 ("calcada-areia","Calçada","Pedra retangular na diagonal, areia","retangular"),
 ("madeira-pedriscos","Caminho","Madeira, cinza envelhecido","madeira"),
 ("entrada-jardim","Entrada com jardim","Pedra retangular, areia","retangular"),
 ("leque-claro","Área externa","Leque, cinza claro","leque"),
 ("placas-ardosia","Área coberta","Placas com textura de ardósia","retangular"),
]
CATS = [("todos","Todos"),("retangular","Pedra retangular"),("irregular","Pedra irregular"),("madeira","Madeira"),("leque","Leque e tijolo")]

# ---------- início ----------
def mosaic():
    return f'''<div class="mosaic">
<svg viewBox="0 0 100 100" role="img" aria-label="Fotos de obras da Pav Stamp no formato da logo">
<defs>
<mask id="m1"><path d="M68.5 2.5H97.5V38.5H63.5Z" fill="#fff" stroke="#fff" stroke-width="5" stroke-linejoin="round"/></mask>
<mask id="m2"><path d="M2.5 63.5H28.5L33.5 97.5H2.5Z" fill="#fff" stroke="#fff" stroke-width="5" stroke-linejoin="round"/></mask>
<mask id="m3"><path d="M35.5 47.5H97.5V97.5H43Z" fill="#fff" stroke="#fff" stroke-width="5" stroke-linejoin="round"/></mask>
</defs>
<path d="M2.5 2.5H57.5L52.5 37.5H24.5V54.5H2.5Z" fill="#de5b18" stroke="#de5b18" stroke-width="5" stroke-linejoin="round"/>
<image href="img/leque-cinza-p.jpg" x="60" y="0" width="40" height="41" preserveAspectRatio="xMidYMid slice" mask="url(#m1)"/>
<image href="img/madeira-jardim-p.jpg" x="0" y="60" width="37" height="40" preserveAspectRatio="xMidYMid slice" mask="url(#m2)"/>
<image href="img/garagem-cinza.jpg" x="32" y="44" width="68" height="56" preserveAspectRatio="xMidYMid slice" mask="url(#m3)"/>
</svg>
<p class="mosaic-label">25 anos fazendo pisos em Araraquara e região</p>
</div>'''

def home():
    ld = {"@context":"https://schema.org","@type":"HomeAndConstructionBusiness","name":"Pav Stamp","description":"Concreto estampado, cimento queimado, limpeza e manutenção de Techstone e pedras.","telephone":"+55-16-99707-1216","address":{"@type":"PostalAddress","addressLocality":"Araraquara","addressRegion":"SP","addressCountry":"BR"},"areaServed":CITIES,"sameAs":[IG]}
    s = head("Pav Stamp | Concreto estampado em Araraquara","Concreto estampado, cimento queimado e limpeza e manutenção de Techstone e pedras em Araraquara e região. 25 anos de experiência. Orçamento pelo WhatsApp (16) 99707-1216.","index.html",f'<script type="application/ld+json">{json.dumps(ld,ensure_ascii=False)}</script>\n')
    works = [w for w in WORKS if w[0] in ("piscina-irregular","garagem-areia","varanda-madeira","irregular-cinza")]
    s += f'''<div class="page hero">
<div>
<h1>Concreto estampado, cimento queimado, concreto vassourado e bloquetes intertravados</h1>
<p class="lead">Concreto estampado, cimento queimado e limpeza de Techstone e pedras para casas, condomínios e comércios de Araraquara e região.</p>
<div class="actions"><a class="btn btn-primary" href="{WA}" target="_blank" rel="noopener">{ICON["wa"]}Pedir orçamento pelo WhatsApp</a><a class="btn btn-secondary" href="obras.html">Ver obras</a></div>
<p class="hero-note">Atendemos Araraquara, São Carlos, Matão, Américo Brasiliense e cidades vizinhas.</p>
</div>
{mosaic()}
</div>

<section class="band-stone section">
<div class="page">
<div class="head-row"><div><h2>O que fazemos</h2><p>Três serviços, todos com equipe própria do preparo ao acabamento.</p></div></div>
<div class="svc-grid">
<article class="svc-main">
<img src="img/garagem-areia.jpg" alt="Garagem em concreto estampado padrão pedra retangular, cor areia" loading="lazy" width="1200" height="1600">
<h3>Concreto estampado</h3>
<p>Piso de concreto feito no local que recebe cor e o desenho de pedras, madeira ou tijolos. Por ser uma peça inteira, não tem pedras soltas e aguenta o peso de carros. Ideal para garagens, calçadas e áreas de piscina.</p>
<a class="textlink" href="concreto-estampado.html">Conhecer o concreto estampado</a>
</article>
<div class="svc-side">
<article><h3>Cimento queimado</h3>
<p>Revestimento liso e contínuo, com o efeito manchado que deixa cada piso único. Combina com salas, cozinhas, varandas e lojas.</p>
<a class="textlink" href="cimento-queimado.html">Conhecer o cimento queimado</a></article>
<article><h3>Limpeza e manutenção de Techstone e pedras</h3>
<p>Removemos limo, fungos e encardido sem agredir a pedra e aplicamos proteção impermeabilizante. O piso volta a ficar bonito sem obra nem troca.</p>
<a class="textlink" href="techstone-e-pedras.html">Conhecer a limpeza de pedras</a></article>
</div>
</div>
</div>
</section>

<section class="section">
<div class="page">
<div class="head-row"><div><h2>Obras recentes</h2><p>Garagens, calçadas e áreas de lazer feitas pela nossa equipe.</p></div><a class="btn btn-secondary" href="obras.html">Ver todas as obras</a></div>
<div class="works">{"".join(f'<figure><a href="obras.html"><img src="img/{w[0]}-p.jpg" alt="{w[1]}: {w[2].lower()}" loading="lazy"></a><figcaption>{w[1]}</figcaption></figure>' for w in works)}</div>
</div>
</section>

<section class="section band-stone">
<div class="page">
<div class="head-row"><div><h2>Como funciona</h2><p>Do primeiro contato até a entrega do piso pronto.</p></div></div>
{steps([("Mande uma mensagem","Pelo WhatsApp, com uma foto do local e as medidas aproximadas."),("Receba a visita","Avaliamos a base, mostramos cores e desenhos e passamos o orçamento."),("Acompanhe a obra","Nossa equipe faz tudo, do preparo da base ao acabamento."),("Receba o piso pronto","Explicamos os cuidados e avisamos quando for hora da manutenção.")])}
</div>
</section>
'''
    s += cta_band() + foot()
    return s

# ---------- serviços ----------
def service(file, title, h1, lead, desc, right, what_title, what, why, how, use_title, uses, care, faqs, extra=""):
    s = head(title, desc, file)
    s += f'''<div class="page svc-hero">
<div>
<p class="crumb"><a href="index.html">Início</a> / {h1}</p>
<h1>{h1}</h1>
<p class="lead" style="margin-top:24px">{lead}</p>
<div class="actions"><a class="btn btn-primary" href="{WA}" target="_blank" rel="noopener">{ICON["wa"]}Pedir orçamento pelo WhatsApp</a></div>
</div>
{right}
</div>

<section class="section band-stone">
<div class="page two">
<div class="prose"><h2>{what_title}</h2>{"".join(f"<p>{p}</p>" for p in what)}</div>
<div class="panel"><h2>Por que escolher</h2>{checks(why)}</div>
</div>
</section>

<section class="section">
<div class="page">
<div class="head-row"><div><h2>Como fazemos</h2><p>As etapas do serviço, na ordem em que acontecem.</p></div></div>
{steps(how, "five")}
</div>
</section>
{extra}
<section class="section band-stone">
<div class="page two">
<div><h2>{use_title}</h2>{checks(uses)}<h2 style="margin-top:48px">Cuidados depois de pronto</h2><p>{care}</p></div>
<div><h2>Dúvidas frequentes</h2><div class="faq">{faq(faqs)}</div></div>
</div>
</section>
'''
    s += cta_band() + foot()
    return s

def estampado():
    right = '<img src="img/piscina-irregular.jpg" alt="Área de piscina em concreto estampado padrão pedra irregular, em dois tons" width="1600" height="1200">'
    pats = [("corredor-cinza","retangular","Pedra retangular","Garagens e calçadas"),("irregular-cinza","irregular","Pedra irregular","Quintais e piscinas"),("madeira-pedriscos","madeira","Madeira","Caminhos e varandas"),("leque-cinza","leque","Leque","Pátios e entradas"),("tijolo-espinha","leque","Tijolo","Áreas cobertas")]
    extra = f'''<section class="section-tight" style="padding-top:0">
<div class="page">
<div class="head-row"><div><h2>Desenhos que fazemos</h2><p>Escolha o desenho e a cor na visita. Toque em um padrão para ver as obras.</p></div></div>
<div class="patterns">{"".join(f'<a href="obras.html#{c}"><img src="img/{i}-p.jpg" alt="Concreto estampado padrão {n.lower()}" loading="lazy"><span>{n}</span><small>{u}</small></a>' for i,c,n,u in pats)}</div>
</div>
</section>
'''
    return service("concreto-estampado.html","Concreto estampado em Araraquara | Pav Stamp","Concreto estampado",
      "Um piso de concreto moldado no local, com a cor e o desenho de pedra, madeira ou tijolo. Bonito como pedra natural e resistente o bastante para carros.",
      "Concreto estampado em Araraquara e região: garagens, calçadas e áreas de piscina com desenho de pedra, madeira ou tijolo. 25 anos de experiência. Orçamento pelo WhatsApp.",
      right,"O que é concreto estampado",
      ["É um piso de concreto feito direto na obra. Enquanto o concreto ainda está fresco, aplicamos um endurecedor colorido na superfície e pressionamos fôrmas especiais que imprimem o desenho escolhido: pedras retangulares, pedras irregulares, madeira, leque ou tijolo.",
       "Depois de curado, o piso é lavado e recebe uma resina que protege, realça a cor e facilita a limpeza. O resultado é uma placa única, sem peças soltas, que não afunda nem se mexe com o tempo.",
       "Pode ser feito direto sobre o solo compactado ou sobre uma base de concreto que já existe, desde que esteja firme."],
      ["Aguenta tráfego de pessoas e de carros","Não tem peças soltas para afundar ou quebrar","Muitas opções de cor e desenho","Execução mais rápida do que assentar pedra por pedra","Pede pouca manutenção"],
      [("Preparo da base","Nivelamento e compactação do solo ou avaliação da base existente."),("Concretagem","Concreto com tela de aço, nivelado na altura certa."),("Cor","Aplicação do endurecedor colorido na superfície ainda fresca."),("Estampa","Fôrmas pressionadas no concreto para imprimir o desenho."),("Proteção","Lavagem e aplicação da resina que protege e dá acabamento.")],
      "Onde fica bom",["Garagens e entradas de carro","Calçadas e passeios","Quintais e áreas de churrasqueira","Entorno de piscinas","Condomínios, clubes e áreas comerciais"],
      "No dia a dia, basta lavar com água e sabão neutro e evitar produtos ácidos. A resina protetora se desgasta com sol, chuva e uso, por isso deve ser renovada de tempos em tempos. Fazemos essa manutenção e avisamos quando chegar a hora.",
      [("Concreto estampado aguenta carro?","Sim. É uma placa de concreto armado com tela de aço, por isso é muito usado em garagens e entradas de veículos. A espessura é definida de acordo com o uso."),
       ("Fica escorregadio perto da piscina?","A textura da estampa já ajuda na aderência. Em áreas molhadas, a resina pode receber aditivo antiderrapante."),
       ("Dá para fazer em cima do piso que já existe?","Em muitos casos, sim, quando a base de concreto está firme. Avaliamos isso na visita."),
       ("Posso misturar cores e desenhos?","Pode. Fazemos faixas, bordas e combinações de desenhos e cores no mesmo piso.")], extra)

def queimado():
    right = f'<div class="panel"><h2>Indicado para</h2>{checks(["Salas, cozinhas e quartos","Varandas e áreas gourmet","Lojas, escritórios e restaurantes","Paredes e bancadas"])}</div>'
    return service("cimento-queimado.html","Cimento queimado em Araraquara | Pav Stamp","Cimento queimado",
      "Um revestimento liso e contínuo, com o efeito manchado que deixa cada piso único. Clássico das casas brasileiras e muito usado em projetos modernos.",
      "Piso e parede de cimento queimado em Araraquara e região. Acabamento liso, contínuo e fácil de limpar. 25 anos de experiência. Orçamento pelo WhatsApp.",
      right,"O que é cimento queimado",
      ["É um revestimento feito com cimento, areia e água, aplicado sobre uma base bem nivelada e alisado com desempenadeira enquanto ainda está úmido.",
       "No acabamento, espalhamos cimento em pó sobre a massa fresca e “queimamos” a superfície com a desempenadeira. É isso que cria o efeito manchado, liso e uniforme. Como depende da mão de quem aplica, nenhum piso fica igual a outro.",
       "Também pode ser colorido com pigmentos e aplicado em paredes e bancadas."],
      ["Piso contínuo, sem rejunte para acumular sujeira","Fácil de limpar","Fresco nos dias quentes","Combina com estilo moderno, industrial e rústico","Bom custo-benefício em áreas grandes"],
      [("Preparo da base","A base precisa estar nivelada, limpa, firme e áspera para dar aderência."),("Aplicação","Argamassa espalhada e nivelada sobre toda a área."),("Queima","Cimento em pó sobre a massa úmida, alisado com desempenadeira."),("Juntas","Juntas de dilatação no lugar certo para evitar trincas."),("Proteção","Cura e selagem com resina ou cera.")],
      "Onde fica bom",["Pisos internos de casas e apartamentos","Varandas cobertas e áreas gourmet","Comércios com bastante circulação","Paredes de destaque e bancadas"],
      "Limpe com pano úmido e produto neutro. Evite ácidos, água sanitária e esponjas abrasivas. Renovar a resina ou a cera de tempos em tempos mantém o piso protegido e com o mesmo aspecto.",
      [("Cimento queimado trinca?","Trincas aparecem quando a base não foi bem preparada ou faltam juntas de dilatação. Por isso cuidamos da base e fazemos as juntas no lugar certo."),
       ("Pode ser usado em área molhada?","Com aditivos e resina adequada, pode ser usado em cozinhas e lavanderias. Em áreas muito úmidas, avaliamos a melhor opção na visita."),
       ("Dá para fazer colorido?","Sim. Além do cinza clássico, existem versões branca e com pigmentos.")])

def pedras():
    right = f'<div class="panel"><h2>Atendemos</h2>{checks(["Bordas e áreas de piscina","Revestimentos Techstone","Pedra São Tomé, miracema, ardósia e outras","Pisos e fachadas de pedra"])}</div>'
    return service("techstone-e-pedras.html","Limpeza de Techstone e pedras em Araraquara | Pav Stamp","Limpeza e manutenção de Techstone e pedras",
      "Removemos limo, fungos, manchas e encardido sem agredir a pedra e aplicamos uma proteção que mantém o piso bonito por mais tempo.",
      "Limpeza, impermeabilização e manutenção de Techstone e pedras em Araraquara e região. Bordas de piscina, pisos e fachadas. Orçamento pelo WhatsApp.",
      right,"Por que a pedra escurece",
      ["Pedras e revestimentos como o Techstone têm poros. Com sol, chuva, cloro da piscina e o uso do dia a dia, a sujeira, o limo e os fungos entram nesses poros e o piso vai ficando escuro e escorregadio.",
       "Lavar com o produto errado piora o problema: água sanitária, ácidos e palha de aço abrem ainda mais os poros e tiram o acabamento. Cada tipo de pedra pede um produto e uma técnica.",
       "Nossa limpeza técnica remove a sujeira impregnada e, depois da secagem, aplicamos um impermeabilizante que fecha os poros. A sujeira passa a ficar na superfície, onde sai com facilidade."],
      ["Recupera a aparência sem quebrar nem trocar o piso","Reduz o piso escorregadio causado pelo limo","Protege e prolonga a vida do revestimento","Valoriza o imóvel"],
      [("Avaliação","Identificamos o tipo de pedra e a origem das manchas."),("Limpeza","Produto e técnica adequados a cada material."),("Remoção","Tiramos limo, fungos e encardido impregnados."),("Secagem","A pedra precisa secar por completo antes da proteção."),("Impermeabilização","Aplicação da proteção que fecha os poros.")],
      "Quando chamar",["A pedra está escura ou manchada","Tem limo ou fungo perto da piscina ou em áreas de sombra","O piso ficou escorregadio","A última impermeabilização foi há muito tempo"],
      "Use detergente neutro e vassoura de cerdas macias na limpeza do dia a dia. A impermeabilização perde efeito com o tempo e o uso. Fazer a manutenção periódica sai bem mais barato do que recuperar uma pedra muito desgastada.",
      [("A limpeza estraga a pedra?","Não. Usamos produtos específicos para cada tipo de pedra, sem ácidos agressivos nem abrasivos."),
       ("Quanto tempo dura a impermeabilização?","Depende do sol, da chuva e do uso no local. Na visita indicamos o intervalo certo para o seu caso."),
       ("Precisa esvaziar a piscina para limpar a borda?","Na maioria dos casos, não. Protegemos a água durante o serviço.")])

# ---------- obras ----------
def obras():
    s = head("Obras | Pav Stamp","Fotos de obras de concreto estampado da Pav Stamp em Araraquara e região: garagens, calçadas, áreas de piscina e varandas.","obras.html")
    counts = {c: sum(1 for w in WORKS if c=="todos" or w[3]==c) for c,_ in CATS}
    btns = "".join(f'<button type="button" id="f-{c}" data-f="{c}" aria-pressed="{"true" if c=="todos" else "false"}">{n} <span>{counts[c]}</span></button>' for c,n in CATS)
    items = "".join(f'<figure data-c="{w[3]}"><button type="button" data-i="{i}" aria-label="Ampliar foto: {w[1]}, {w[2].lower()}"><img src="img/{w[0]}-p.jpg" data-full="img/{w[0]}.jpg" alt="{w[1]} em concreto estampado: {w[2].lower()}" loading="lazy"></button><figcaption><b>{w[1]}</b><span>{w[2]}</span></figcaption></figure>' for i,w in enumerate(WORKS))
    s += f'''<section class="section" style="padding-top:56px">
<div class="page">
<h1>Obras</h1>
<p class="lead" style="margin-top:16px">Pisos feitos pela nossa equipe em casas, condomínios e comércios. Filtre pelo desenho para ver as opções.</p>
<div class="filters" role="group" aria-label="Filtrar obras por desenho">{btns}</div>
<div class="gallery" id="gallery">{items}</div>
<div class="actions"><a class="btn btn-secondary" href="{IG}" target="_blank" rel="noopener">{ICON["ig"]}Ver mais obras no Instagram</a></div>
</div>
</section>
<dialog class="lightbox" id="lb" aria-label="Foto ampliada">
<div class="lb-in"><img id="lb-img" alt=""><p class="lb-cap" id="lb-cap"></p>
<button class="lb-btn lb-close" type="button" id="lb-close" aria-label="Fechar">{ICON["close"]}</button>
<button class="lb-btn lb-prev" type="button" id="lb-prev" aria-label="Foto anterior">{ICON["prev"]}</button>
<button class="lb-btn lb-next" type="button" id="lb-next" aria-label="Próxima foto">{ICON["next"]}</button></div>
</dialog>
'''
    s += cta_band("Gostou de algum desses pisos?","Mande a foto do desenho que você gostou e uma foto do seu espaço. A gente diz se dá para fazer e quanto fica.") + foot()
    return s

# ---------- contato ----------
def contato():
    s = head("Contato | Pav Stamp","Fale com a Pav Stamp pelo WhatsApp ou telefone (16) 99707-1216. Atendemos Araraquara, São Carlos, Matão e região.","contato.html")
    opts = "".join(f"<option>{c}</option>" for c in CITIES) + "<option>Outra cidade</option>"
    s += f'''<section class="section" style="padding-top:56px">
<div class="page">
<h1>Contato</h1>
<p class="lead" style="margin-top:16px">O jeito mais rápido de pedir um orçamento é pelo WhatsApp. Se puder, mande uma foto do local e as medidas aproximadas.</p>
<div class="contact-grid" style="margin-top:48px">
<div>
<ul class="contact-list">
<li><a href="{WA}" target="_blank" rel="noopener">{ICON["wa"]}<span><b>WhatsApp</b><span>(16) 99707-1216</span></span></a></li>
<li><a href="{TEL}">{ICON["tel"]}<span><b>Telefone</b><span>(16) 99707-1216</span></span></a></li>
<li><a href="{IG}" target="_blank" rel="noopener">{ICON["ig"]}<span><b>Instagram</b><span>@pavstamp</span></span></a></li>
</ul>
<h2 style="margin:48px 0 16px;font-size:var(--t-h3)">Onde atendemos</h2>
<ul class="cities">{"".join(f"<li>{c}</li>" for c in CITIES)}</ul>
<p class="sec" style="margin-top:16px">Sua cidade não está na lista? Pergunte pelo WhatsApp.</p>
</div>
<div class="panel">
<h2 style="font-size:var(--t-h3)">Monte sua mensagem</h2>
<p class="sec">Preencha e toque no botão: o WhatsApp abre com a mensagem pronta para enviar.</p>
<form class="form" id="wa-form" novalidate>
<div class="row2">
<div class="field"><label for="f-nome">Seu nome</label><input id="f-nome" name="nome" autocomplete="name"></div>
<div class="field"><label for="f-cidade">Cidade</label><select id="f-cidade" name="cidade">{opts}</select></div>
</div>
<div class="field"><label for="f-servico">Serviço</label><select id="f-servico" name="servico"><option>Concreto estampado</option><option>Cimento queimado</option><option>Limpeza e manutenção de Techstone e pedras</option><option>Ainda não sei</option></select></div>
<div class="field"><label for="f-local">Onde será o serviço</label><input id="f-local" name="local" placeholder="Ex.: garagem de 40 m²"><small>Tamanho aproximado ajuda no orçamento.</small></div>
<div class="field"><label for="f-msg">Mais detalhes (opcional)</label><textarea id="f-msg" name="msg"></textarea></div>
<a class="btn btn-primary" id="wa-send" href="{WA}" target="_blank" rel="noopener">{ICON["wa"]}Enviar pelo WhatsApp</a>
</form>
</div>
</div>
</div>
</section>
<section class="section band-stone">
<div class="page two">
<div><h2>Dúvidas frequentes</h2><p class="sec">Respostas rápidas para o que mais nos perguntam.</p></div>
<div class="faq">{faq([
 ("Vocês fazem visita para o orçamento?","Sim. Depois da primeira conversa pelo WhatsApp, marcamos uma visita para avaliar o local, mostrar cores e desenhos e passar o orçamento."),
 ("Quanto tempo leva uma obra?","Depende do tamanho da área e do serviço. Na visita passamos o prazo previsto para o seu caso."),
 ("Preciso comprar algum material?","Não. Levamos todo o material e as ferramentas necessárias."),
 ("Vocês fazem manutenção de pisos feitos por outras empresas?","Fazemos. Avaliamos o estado do piso e indicamos a limpeza ou a renovação da proteção.")])}</div>
</div>
</section>
'''
    s += foot()
    return s

pages = {"index.html":home(),"concreto-estampado.html":estampado(),"cimento-queimado.html":queimado(),"techstone-e-pedras.html":pedras(),"obras.html":obras(),"contato.html":contato()}
for f,c in pages.items():
    open(os.path.join(OUT,f),"w").write(c)
open(os.path.join(OUT,"favicon.svg"),"w").write(MARK.replace(' aria-hidden="true"',' xmlns="http://www.w3.org/2000/svg"'))
print("ok", list(pages))
