{
  // menu no celular
  const head = document.querySelector('.site-head');
  const mb = document.getElementById('menu-btn');
  if (mb) mb.addEventListener('click', () => {
    const open = head.classList.toggle('open');
    mb.setAttribute('aria-expanded', open ? 'true' : 'false');
    mb.setAttribute('aria-label', open ? 'Fechar menu' : 'Abrir menu');
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && head && head.classList.contains('open')) { head.classList.remove('open'); mb.setAttribute('aria-expanded', 'false'); mb.focus(); }
  });

  // obras: filtros + foto ampliada
  const gal = document.getElementById('gallery');
  if (gal) {
    const figs = [...gal.querySelectorAll('figure')];
    const btns = [...document.querySelectorAll('.filters button')];
    const setFilter = f => {
      if (!btns.some(b => b.dataset.f === f)) f = 'todos';
      btns.forEach(b => b.setAttribute('aria-pressed', b.dataset.f === f ? 'true' : 'false'));
      figs.forEach(fg => { fg.hidden = !(f === 'todos' || fg.dataset.c === f); });
    };
    btns.forEach(b => b.addEventListener('click', () => {
      setFilter(b.dataset.f);
      try { history.replaceState(null, '', b.dataset.f === 'todos' ? location.pathname : '#' + b.dataset.f); } catch (e) {}
    }));
    setFilter(location.hash.slice(1) || 'todos');
    window.addEventListener('hashchange', () => setFilter(location.hash.slice(1) || 'todos'));

    const lb = document.getElementById('lb'), img = document.getElementById('lb-img'), cap = document.getElementById('lb-cap');
    let cur = 0;
    const visible = () => figs.filter(f => !f.hidden);
    const show = fig => {
      const t = fig.querySelector('img');
      img.src = t.dataset.full; img.alt = t.alt;
      cap.textContent = '';
      const b = document.createElement('b'); b.textContent = fig.querySelector('figcaption b').textContent;
      const s = document.createElement('span'); s.textContent = ' ' + fig.querySelector('figcaption span').textContent;
      cap.append(b, document.createElement('br'), s);
      cur = visible().indexOf(fig);
    };
    const step = d => { const v = visible(); show(v[(cur + d + v.length) % v.length]); };
    let opener = null;
    gal.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      opener = b; show(b.closest('figure'));
      if (lb.showModal) lb.showModal(); else lb.setAttribute('open', '');
    });
    document.getElementById('lb-close').addEventListener('click', () => lb.close());
    document.getElementById('lb-prev').addEventListener('click', () => step(-1));
    document.getElementById('lb-next').addEventListener('click', () => step(1));
    lb.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') step(-1); if (e.key === 'ArrowRight') step(1); });
    lb.addEventListener('click', e => { if (e.target === lb || e.target.classList.contains('lb-in')) lb.close(); });
    lb.addEventListener('close', () => { if (opener) opener.focus(); });
  }

  // contato: mensagem pronta para o WhatsApp
  const form = document.getElementById('wa-form');
  if (form) {
    const send = document.getElementById('wa-send');
    const upd = () => {
      const v = n => (form.elements[n].value || '').trim();
      let t = 'Olá, vim pelo site da Pav Stamp.';
      if (v('nome')) t += ' Meu nome é ' + v('nome') + '.';
      t += ' Quero um orçamento de ' + v('servico').toLowerCase() + ' em ' + v('cidade') + '.';
      if (v('local')) t += ' Local: ' + v('local') + '.';
      if (v('msg')) t += ' ' + v('msg');
      send.href = 'https://wa.me/5516997071216?text=' + encodeURIComponent(t);
    };
    form.addEventListener('input', upd); form.addEventListener('change', upd); upd();
    form.addEventListener('submit', e => e.preventDefault());
  }
}
