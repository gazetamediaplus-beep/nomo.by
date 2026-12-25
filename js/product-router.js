function getProductUrl(product) {
  const map = {
    stamp:    'product.php?type=stamp',
    seal:     'product.php?type=seal',
    card:     'product.php?type=card',
    print:    'product.php?type=print',
    booklet:  'product.php?type=booklet',
    brochure: 'product.php?type=brochure',
    chip:     'product.php?type=chip',
    paint:    'product.php?type=paint',
    photo:    'product.php?type=photo',
    flyer:    'product.php?type=flyer'
  };
  const base = map[product.productType] || 'product.php?type=card';
  return `${base}&prod=${encodeURIComponent(product.id)}`;
}

function redirectToProduct() {
  const params = new URLSearchParams(location.search);
  const prodId = params.get('prod');
  if (!prodId) { location.replace('index.html'); return; }

  const prods = DB.getProducts();
  const p = prods.find(x => x.id === prodId);
  if (!p) { location.replace('index.html'); return; }

  location.replace(getProductUrl(p));
}