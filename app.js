// Progresso Utilidades Domésticas - Catálogo Online
// Frontend com busca, filtros, carrinho, checkout WhatsApp, dark mode

(function() {
  'use strict';

  // === Estado ===
  const WHATSAPP_NUMBER = '5531991199050';
  const PRODUCTS_PER_PAGE = 24;

  let allProducts = [];
  let categories = [];
  let filteredProducts = [];
  let activeCategory = null;
  let searchQuery = '';
  let sortBy = 'relevance';
  let currentPage = 1;
  let cart = [];

  // === Elementos DOM ===
  const $ = (id) => document.getElementById(id);
  const elements = {};

  function initElements() {
    const ids = [
      'menuToggle', 'searchInput', 'cartToggle', 'cartBadge', 'sidebar', 'sidebarClose',
      'categoryList', 'sidebarOverlay', 'resultsCount', 'activeCategoryChip',
      'sortSelect', 'productGrid', 'emptyState', 'clearFiltersBtn', 'pagination',
      'productModal', 'modalImg', 'modalCategory', 'modalTitle', 'modalBrand',
      'modalFeatures', 'modalPrice', 'modalCode', 'modalQty', 'modalQtyMinus',
      'modalQtyPlus', 'modalAddToCart', 'modalWhatsApp', 'modalClose', 'modalBackdrop',
      'cartDrawer', 'cartView', 'checkoutView', 'cartItems', 'cartEmpty', 'cartEmptyBtn',
      'cartFooter', 'cartTotal', 'cartCheckoutBtn', 'cartClose', 'cartBackdrop',
      'checkoutForm', 'checkoutName', 'checkoutEmail', 'checkoutPhone', 'checkoutTotal',
      'checkoutBack', 'checkoutClose', 'backToTop', 'toast', 'year'
    ];
    ids.forEach(id => elements[id] = $(id));
  }

  // === Tema (dark/light) ===
  function initTheme() {
    const saved = localStorage.getItem('progresso_theme');
    if (saved) {
      document.documentElement.setAttribute('data-theme', saved);
    }
  }

  function toggleTheme() {
    const current = document.documentElement.getAttribute('data-theme');
    const next = current === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem('progresso_theme', next);
  }

  // === Formatação ===
  function formatPrice(price) {
    return price.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  }

  function formatProductName(title) {
    // Remove código do início (ex: "1006-Jogo..." -> "Jogo...")
    return title.replace(/^\d+\s*[-–]\s*/, '').trim();
  }

  function extractBrand(title) {
    const idx = title.lastIndexOf(' - ');
    if (idx === -1) return null;
    const brand = title.slice(idx + 3).trim();
    if (brand.length > 0 && brand.length <= 25 && !/^\d+([.,]\d+)?$/.test(brand)) {
      return brand;
    }
    return null;
  }

  function extractFeatures(title) {
    const feats = [];
    const patterns = [
      /antiaderente/i, /esmaltad[oa]/i, /craquead[oa]/i, /inox/i,
      /aluminio batido|alumínio batido/i, /tampa de vidro/i,
      /\d+\s*(l|lts|litros)\b/i, /\d+\s*p[çc]s\b/i, /\d+\s*pe[çc]as\b/i,
      /n[º°o]\s*\d+/i, /100%?\s*algod[ãa]o/i,
      /queen|casal|solteiro|king/i, /\d+\s*velocidades/i, /turbo/i
    ];
    for (const re of patterns) {
      const m = title.match(re);
      if (m) feats.push(m[0].trim());
    }
    return [...new Set(feats)];
  }

  // === Carregamento de dados ===
  async function loadProducts() {
    try {
      const res = await fetch('data/products.json');
      if (res.ok) {
        allProducts = await res.json();
      } else {
        throw new Error('Não foi possível carregar products.json');
      }
    } catch (e) {
      console.error('Erro ao carregar produtos:', e);
      // Fallback: dados mínimos
      allProducts = [];
    }
    buildCategories();
    applyFilters();
  }

  function buildCategories() {
    const catCount = {};
    for (const p of allProducts) {
      const cat = p.category || 'Outros';
      catCount[cat] = (catCount[cat] || 0) + 1;
    }
    categories = Object.entries(catCount)
      .map(([key, count]) => ({
        key,
        label: p_categoryLabel(allProducts.find(p => (p.category || 'Outros') === key)) || key,
        count
      }))
      .sort((a, b) => b.count - a.count);
    renderCategories();
  }

  function p_categoryLabel(product) {
    if (!product) return null;
    return product.categoryLabel || product.category || 'Outros';
  }

  function renderCategories() {
    const list = elements.categoryList;
    list.innerHTML = '';

    // Botão "Todos"
    const allBtn = document.createElement('button');
    allBtn.className = 'category-btn';
    allBtn.setAttribute('aria-current', activeCategory === null ? 'true' : 'false');
    allBtn.innerHTML = `<span>🏪 Todos os produtos</span><span class="count">${allProducts.length}</span>`;
    allBtn.onclick = () => setCategory(null);
    list.appendChild(allBtn);

    // Categorias
    for (const cat of categories) {
      const btn = document.createElement('button');
      btn.className = 'category-btn';
      btn.setAttribute('aria-current', activeCategory === cat.key ? 'true' : 'false');
      btn.innerHTML = `<span>${escapeHtml(cat.label)}</span><span class="count">${cat.count}</span>`;
      btn.onclick = () => setCategory(cat.key);
      list.appendChild(btn);
    }
  }

  function setCategory(cat) {
    activeCategory = cat;
    currentPage = 1;
    renderCategories();
    applyFilters();
    closeSidebar();
  }

  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  // === Filtros e ordenação ===
  function applyFilters() {
    let products = [...allProducts];

    // Filtro de categoria
    if (activeCategory) {
      products = products.filter(p => (p.category || 'Outros') === activeCategory);
    }

    // Busca
    if (searchQuery.trim()) {
      const terms = searchQuery.toLowerCase().trim().split(/\s+/);
      products = products.filter(p => {
        const haystack = `${p.title || ''} ${p.name || ''} ${p.brand || ''} ${p.category || ''} ${p.code || ''}`.toLowerCase();
        return terms.every(t => haystack.includes(t));
      });
    }

    // Ordenação
    if (sortBy === 'price-asc') {
      products.sort((a, b) => (a.price || 0) - (b.price || 0));
    } else if (sortBy === 'price-desc') {
      products.sort((a, b) => (b.price || 0) - (a.price || 0));
    } else if (sortBy === 'name-asc') {
      products.sort((a, b) => formatProductName(a.title || '').localeCompare(formatProductName(b.title || '')));
    }

    filteredProducts = products;
    currentPage = Math.min(currentPage, Math.max(1, Math.ceil(products.length / PRODUCTS_PER_PAGE)));
    renderProducts();
    renderToolbar();
  }

  function renderToolbar() {
    const total = filteredProducts.length;
    elements.resultsCount.textContent = total === 0
      ? 'Nenhum produto encontrado'
      : total === 1
        ? '1 produto'
        : `${total} produtos`;

    const chip = elements.activeCategoryChip;
    if (activeCategory) {
      const cat = categories.find(c => c.key === activeCategory);
      chip.hidden = false;
      chip.innerHTML = `${escapeHtml(cat ? cat.label : activeCategory)} <button aria-label="Remover filtro">✕</button>`;
      chip.querySelector('button').onclick = () => setCategory(null);
    } else {
      chip.hidden = true;
    }
  }

  // === Renderização de produtos ===
  function renderProducts() {
    const grid = elements.productGrid;
    const empty = elements.emptyState;
    const total = filteredProducts.length;
    const totalPages = Math.ceil(total / PRODUCTS_PER_PAGE);
    const start = (currentPage - 1) * PRODUCTS_PER_PAGE;
    const pageProducts = filteredProducts.slice(start, start + PRODUCTS_PER_PAGE);

    grid.innerHTML = '';

    if (total === 0) {
      empty.hidden = false;
      grid.style.display = 'none';
    } else {
      empty.hidden = true;
      grid.style.display = '';
      for (const p of pageProducts) {
        grid.appendChild(createProductCard(p));
      }
    }

    renderPagination(totalPages);
  }

  function createProductCard(p) {
    const card = document.createElement('article');
    card.className = 'product-card';

    const imgHtml = p.img
      ? `<img src="${escapeHtml(p.img)}" alt="${escapeHtml(formatProductName(p.title))}" loading="lazy" onerror="this.onerror=null;this.parentElement.innerHTML='<span class=\\'placeholder\\'>📦</span>';">`
      : `<span class="placeholder">📦</span>`;

    const features = p.features
      ? (Array.isArray(p.features) ? p.features : []).slice(0, 3)
      : extractFeatures(p.title || '').slice(0, 3);

    const price = formatPrice(p.price || 0);

    card.innerHTML = `
      <div class="product-card__img">${imgHtml}</div>
      <div class="product-card__body">
        <span class="product-card__category">${escapeHtml(p.categoryLabel || p.category || 'Outros')}</span>
        <h3 class="product-card__title">${escapeHtml(formatProductName(p.title))}</h3>
        ${p.brand ? `<p class="product-card__brand">${escapeHtml(p.brand)}</p>` : ''}
        ${features.length ? `<div class="product-card__features">${features.map(f => `<span class="chip">${escapeHtml(f)}</span>`).join('')}</div>` : ''}
        <div class="product-card__price-row">
          <span class="product-card__price">${price}</span>
          <button class="product-card__btn" type="button">Ver</button>
        </div>
      </div>
    `;

    card.querySelector('.product-card__img').onclick = () => openModal(p);
    card.querySelector('.product-card__btn').onclick = (e) => {
      e.stopPropagation();
      openModal(p);
    };
    card.style.cursor = 'pointer';
    card.onclick = () => openModal(p);

    return card;
  }

  function renderPagination(totalPages) {
    const pag = elements.pagination;
    pag.innerHTML = '';

    if (totalPages <= 1) return;

    const prevBtn = document.createElement('button');
    prevBtn.textContent = '‹';
    prevBtn.disabled = currentPage === 1;
    prevBtn.setAttribute('aria-label', 'Página anterior');
    prevBtn.onclick = () => {
      if (currentPage > 1) {
        currentPage--;
        renderProducts();
        document.getElementById('produtos').scrollIntoView({ behavior: 'smooth' });
      }
    };
    pag.appendChild(prevBtn);

    // Números de página (com ellipsis)
    const pages = getPageNumbers(currentPage, totalPages);
    for (const p of pages) {
      if (p === '...') {
        const span = document.createElement('span');
        span.className = 'ellipsis';
        span.textContent = '...';
        pag.appendChild(span);
      } else {
        const btn = document.createElement('button');
        btn.textContent = p;
        btn.setAttribute('aria-current', p === currentPage ? 'true' : 'false');
        btn.onclick = () => {
          currentPage = p;
          renderProducts();
          document.getElementById('produtos').scrollIntoView({ behavior: 'smooth' });
        };
        pag.appendChild(btn);
      }
    }

    const nextBtn = document.createElement('button');
    nextBtn.textContent = '›';
    nextBtn.disabled = currentPage === totalPages;
    nextBtn.setAttribute('aria-label', 'Próxima página');
    nextBtn.onclick = () => {
      if (currentPage < totalPages) {
        currentPage++;
        renderProducts();
        document.getElementById('produtos').scrollIntoView({ behavior: 'smooth' });
      }
    };
    pag.appendChild(nextBtn);
  }

  function getPageNumbers(current, total) {
    if (total <= 7) {
      return Array.from({ length: total }, (_, i) => i + 1);
    }
    if (current <= 3) {
      return [1, 2, 3, 4, '...', total];
    }
    if (current >= total - 2) {
      return [1, '...', total - 3, total - 2, total - 1, total];
    }
    return [1, '...', current - 1, current, current + 1, '...', total];
  }

  // === Modal do produto ===
  let modalProduct = null;

  function openModal(p) {
    modalProduct = p;
    elements.modalQty.value = 1;

    if (p.img) {
      elements.modalImg.src = p.img;
      elements.modalImg.alt = formatProductName(p.title);
      elements.modalImg.onerror = () => {
        elements.modalImg.parentElement.innerHTML = '<span style="font-size:64px;">📦</span>';
      };
    } else {
      elements.modalImg.parentElement.innerHTML = '<span style="font-size:64px;">📦</span>';
    }

    elements.modalCategory.textContent = p.categoryLabel || p.category || 'Outros';
    elements.modalTitle.textContent = formatProductName(p.title);
    elements.modalBrand.textContent = p.brand ? `Marca: ${p.brand}` : `Código: ${p.code}`;
    elements.modalPrice.textContent = formatPrice(p.price || 0);
    elements.modalCode.textContent = p.code || '';

    const features = p.features
      ? (Array.isArray(p.features) ? p.features : [])
      : extractFeatures(p.title || '');
    elements.modalFeatures.innerHTML = features.map(f => `<span class="chip">${escapeHtml(f)}</span>`).join('');

    const waMsg = `Olá! Vim do site e queria saber mais sobre: ${formatProductName(p.title)} (código ${p.code}) — ${formatPrice(p.price || 0)}`;
    elements.modalWhatsApp.href = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(waMsg)}`;

    elements.productModal.hidden = false;
    document.body.style.overflow = 'hidden';
  }

  function closeModal() {
    elements.productModal.hidden = true;
    document.body.style.overflow = '';
    modalProduct = null;
  }

  // === Carrinho ===
  function loadCart() {
    try {
      const saved = localStorage.getItem('progresso_cart');
      cart = saved ? JSON.parse(saved) : [];
    } catch {
      cart = [];
    }
    updateCartBadge();
  }

  function saveCart() {
    try {
      localStorage.setItem('progresso_cart', JSON.stringify(cart));
    } catch {}
    updateCartBadge();
    renderCart();
  }

  function updateCartBadge() {
    const total = cart.reduce((sum, item) => sum + item.qty, 0);
    elements.cartBadge.hidden = total === 0;
    elements.cartBadge.textContent = total;
  }

  function addToCart(product, qty) {
    const existing = cart.find(item => item.code === product.code);
    if (existing) {
      existing.qty += qty;
    } else {
      cart.push({
        code: product.code,
        title: formatProductName(product.title),
        price: product.price || 0,
        img: product.img || '',
        qty: qty
      });
    }
    saveCart();
    showToast(`✅ ${qty} item(ns) adicionado(s) ao carrinho`);
  }

  function removeFromCart(code) {
    cart = cart.filter(item => item.code !== code);
    saveCart();
  }

  function updateQty(code, delta) {
    const item = cart.find(i => i.code === code);
    if (item) {
      item.qty += delta;
      if (item.qty <= 0) {
        removeFromCart(code);
      } else {
        saveCart();
      }
    }
  }

  function getCartTotal() {
    return cart.reduce((sum, item) => sum + (item.price * item.qty), 0);
  }

  function renderCart() {
    const itemsEl = elements.cartItems;
    itemsEl.innerHTML = '';

    if (cart.length === 0) {
      elements.cartEmpty.hidden = false;
      elements.cartFooter.hidden = true;
    } else {
      elements.cartEmpty.hidden = true;
      elements.cartFooter.hidden = false;

      for (const item of cart) {
        const div = document.createElement('div');
        div.className = 'cart-item';
        div.innerHTML = `
          <div class="cart-item__img">
            ${item.img ? `<img src="${escapeHtml(item.img)}" alt="${escapeHtml(item.title)}" loading="lazy">` : '📦'}
          </div>
          <div class="cart-item__info">
            <div class="cart-item__title">${escapeHtml(item.title)}</div>
            <div class="cart-item__price">${formatPrice(item.price)} cada</div>
            <div class="cart-item__qty">
              <button type="button" aria-label="Diminuir">−</button>
              <span>${item.qty}</span>
              <button type="button" aria-label="Aumentar">+</button>
            </div>
            <button type="button" class="cart-item__remove">Remover</button>
          </div>
        `;
        const [minusBtn, plusBtn] = div.querySelectorAll('.cart-item__qty button');
        minusBtn.onclick = () => updateQty(item.code, -1);
        plusBtn.onclick = () => updateQty(item.code, 1);
        div.querySelector('.cart-item__remove').onclick = () => removeFromCart(item.code);
        itemsEl.appendChild(div);
      }

      elements.cartTotal.textContent = formatPrice(getCartTotal());
    }
  }

  function openCart() {
    renderCart();
    showCartView();
    elements.cartDrawer.hidden = false;
    document.body.style.overflow = 'hidden';
  }

  function closeCart() {
    elements.cartDrawer.hidden = true;
    document.body.style.overflow = '';
  }

  function showCartView() {
    elements.cartView.classList.add('active');
    elements.checkoutView.classList.remove('active');
  }

  function showCheckoutView() {
    elements.cartView.classList.remove('active');
    elements.checkoutView.classList.add('active');
    elements.checkoutTotal.textContent = formatPrice(getCartTotal());
  }

  // === Checkout ===
  function handleCheckout(e) {
    e.preventDefault();

    const name = elements.checkoutName.value.trim();
    const email = elements.checkoutEmail.value.trim();
    const phone = elements.checkoutPhone.value.trim();

    if (!name || !email) {
      showToast('❌ Preencha nome e email', 'error');
      return;
    }

    const delivery = document.querySelector('input[name="delivery"]:checked').value;
    const total = formatPrice(getCartTotal());

    const lines = cart.map(item =>
      `• ${item.qty}x ${item.title} — ${formatPrice(item.price * item.qty)}`
    ).join('\n');

    const msg = `Olá! Fiz um pedido pelo site:\n\n${lines}\n\nTotal: ${total}\n\nNome: ${name}\nEmail: ${email}${phone ? `\nWhatsApp: ${phone}` : ''}\nEntrega: ${delivery === 'entrega' ? 'Entrega (frete grátis)' : 'Retirada no local (grátis)'}`;

    const waLink = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(msg)}`;
    window.open(waLink, '_blank');

    // Limpa carrinho após enviar
    cart = [];
    saveCart();
    closeCart();
    showToast('✅ Pedido enviado! Confirmamos no WhatsApp.');
  }

  // === Toast ===
  let toastTimer = null;
  function showToast(message, type) {
    elements.toast.textContent = message;
    elements.toast.className = `toast visible ${type || 'success'}`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      elements.toast.className = 'toast';
    }, 3000);
  }

  // === Sidebar mobile ===
  function openSidebar() {
    elements.sidebar.classList.add('open');
    elements.sidebarOverlay.classList.add('visible');
    elements.menuToggle.setAttribute('aria-expanded', 'true');
  }

  function closeSidebar() {
    elements.sidebar.classList.remove('open');
    elements.sidebarOverlay.classList.remove('visible');
    elements.menuToggle.setAttribute('aria-expanded', 'false');
  }

  // === Back to top ===
  function initBackToTop() {
    window.addEventListener('scroll', () => {
      const visible = window.scrollY > 400;
      elements.backToTop.hidden = !visible;
      elements.backToTop.classList.toggle('visible', visible);
    }, { passive: true });
    elements.backToTop.onclick = () => {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
  }

  // === Busca com debounce ===
  let searchTimer = null;
  function initSearch() {
    elements.searchInput.addEventListener('input', (e) => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        searchQuery = e.target.value;
        currentPage = 1;
        applyFilters();
      }, 300);
    });
  }

  // === Event listeners ===
  function initEvents() {
    // Menu
    elements.menuToggle.onclick = openSidebar;
    elements.sidebarClose.onclick = closeSidebar;
    elements.sidebarOverlay.onclick = closeSidebar;

    // Busca
    initSearch();

    // Ordenação
    elements.sortSelect.onchange = (e) => {
      sortBy = e.target.value;
      currentPage = 1;
      applyFilters();
    };

    // Limpar filtros
    elements.clearFiltersBtn.onclick = () => {
      searchQuery = '';
      elements.searchInput.value = '';
      setCategory(null);
    };

    // Modal
    elements.modalClose.onclick = closeModal;
    elements.modalBackdrop.onclick = closeModal;
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (!elements.productModal.hidden) closeModal();
        if (!elements.cartDrawer.hidden) closeCart();
      }
    });

    elements.modalQtyMinus.onclick = () => {
      const v = parseInt(elements.modalQty.value) || 1;
      if (v > 1) elements.modalQty.value = v - 1;
    };
    elements.modalQtyPlus.onclick = () => {
      const v = parseInt(elements.modalQty.value) || 1;
      elements.modalQty.value = v + 1;
    };
    elements.modalAddToCart.onclick = () => {
      if (modalProduct) {
        const qty = Math.max(1, parseInt(elements.modalQty.value) || 1);
        addToCart(modalProduct, qty);
        closeModal();
        openCart();
      }
    };

    // Carrinho
    elements.cartToggle.onclick = openCart;
    elements.cartClose.onclick = closeCart;
    elements.cartBackdrop.onclick = closeCart;
    elements.cartEmptyBtn.onclick = () => {
      closeCart();
      document.getElementById('produtos').scrollIntoView({ behavior: 'smooth' });
    };
    elements.cartCheckoutBtn.onclick = () => {
      if (cart.length === 0) {
        showToast('❌ Carrinho vazio', 'error');
        return;
      }
      showCheckoutView();
    };

    // Checkout
    elements.checkoutForm.onsubmit = handleCheckout;
    elements.checkoutBack.onclick = showCartView;
    elements.checkoutClose.onclick = closeCart;

    // Back to top
    initBackToTop();

    // Ano no rodapé
    elements.year.textContent = new Date().getFullYear();
  }

  // === Init ===
  function init() {
    initElements();
    initTheme();
    initEvents();
    loadCart();
    loadProducts();
  }

  // Inicia quando DOM estiver pronto
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
