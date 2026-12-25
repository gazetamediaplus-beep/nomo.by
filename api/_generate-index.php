<?php
/**
 * api/_generate-index.php
 * Общая функция генерации index.html из data/products.json + data/categories.json.
 * Используется:
 *   - api/generate-static.php  (кнопка в админке)
 *   - api/save-products.php    (авто после сохранения товаров)
 *   - api/save-categories.php  (авто после сохранения категорий)
 *   - api/save-stamp-catalog.php (авто после сохранения каталога оснасток)
 *
 * Возвращает массив:
 *   ['ok' => true, 'catalog_count' => N, 'products_count' => M, 'size' => bytes]
 * или
 *   ['ok' => false, 'error' => 'текст']
 */

if (!function_exists('generateIndexHtml')) {

function generateIndexHtml(string $root): array
{
    $dataDir   = $root . '/data';
    $tplDir    = $root . '/templates';

    $productsFile   = $dataDir . '/products.json';
    $categoriesFile = $dataDir . '/categories.json';

    if (!is_file($productsFile))   return ['ok' => false, 'error' => 'data/products.json не найден'];
    if (!is_file($categoriesFile)) return ['ok' => false, 'error' => 'data/categories.json не найден'];

    $products   = json_decode(file_get_contents($productsFile), true);
    $categories = json_decode(file_get_contents($categoriesFile), true);

    if (!is_array($products))   return ['ok' => false, 'error' => 'products.json — невалидный JSON'];
    if (!is_array($categories)) return ['ok' => false, 'error' => 'categories.json — невалидный JSON'];

    /* ===== Хелперы ===== */

    if (!function_exists('_genIdx_esc')) {
        function _genIdx_esc($s) {
            return htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8');
        }
    }

    if (!function_exists('_genIdx_productUrl')) {
        function _genIdx_productUrl(array $p): string {
            $map = [
                'stamp'    => 'product.php?type=stamp',
                'seal'     => 'product.php?type=seal',
                'card'     => 'product.php?type=card',
                'print'    => 'product.php?type=print',
                'booklet'  => 'product.php?type=booklet',
                'brochure' => 'product.php?type=brochure',
                'chip'     => 'product.php?type=chip',
                'paint'    => 'product.php?type=paint',
                'photo'    => 'product.php?type=photo',
                'flyer'    => 'product.php?type=flyer',
            ];
            $base = $map[$p['productType'] ?? 'card'] ?? 'product.php?type=card';
            return $base . '&prod=' . urlencode($p['id'] ?? '');
        }
    }

    if (!function_exists('_genIdx_renderProductCard')) {
        function _genIdx_renderProductCard(array $p): string {
            $url = _genIdx_esc(_genIdx_productUrl($p));
            $name = _genIdx_esc($p['name'] ?? 'Товар');
            $desc = _genIdx_esc($p['description'] ?? '');
            $image = _genIdx_esc($p['image'] ?? '');
            $type = $p['productType'] ?? '';
            $basePrice = (float)($p['basePrice'] ?? 0);
            $showPrice = in_array($type, ['stamp','seal','chip','paint'], true);
            $priceLabel = $showPrice
                ? 'от ' . number_format($basePrice, 2, '.', '') . ' BYN'
                : 'Рассчитать →';

            $imgHtml = $image !== ''
                ? '<img src="' . $image . '" alt="' . $name . '">'
                : '<div class="product-img-placeholder">Нет фото</div>';

            return '<a class="product-card" href="' . $url . '">'
                . '<div class="product-img">' . $imgHtml . '</div>'
                . '<div class="product-body">'
                . '<h3>' . $name . '</h3>'
                . '<p>' . $desc . '</p>'
                . '<span class="product-price">' . _genIdx_esc($priceLabel) . '</span>'
                . '</div></a>';
        }
    }

    if (!function_exists('_genIdx_renderCatalogCard')) {
        function _genIdx_renderCatalogCard(array $cat): string {
            $id = _genIdx_esc($cat['id'] ?? '');
            $name = _genIdx_esc($cat['name'] ?? '');
            $subs = '';
            foreach (($cat['subcategories'] ?? []) as $s) {
                $subs .= '<li>' . _genIdx_esc($s['name'] ?? '') . '</li>';
            }
            return '<a href="category.html?cat=' . $id . '" class="cat-card">'
                . '<h3>' . $name . '</h3>'
                . '<ul>' . $subs . '</ul>'
                . '<span class="cat-link">Смотреть →</span>'
                . '</a>';
        }
    }

    /* ===== Каталог категорий ===== */

    $catalogHtml = '';
    foreach ($categories as $cat) {
        $catalogHtml .= _genIdx_renderCatalogCard($cat);
    }

    /* ===== Товары (до 8, по одному из каждой категории) ===== */

    $HOME_LIMIT = 8;
    $byCat = [];
    foreach ($products as $p) {
        $cid = $p['categoryId'] ?? 'other';
        if (!isset($byCat[$cid])) $byCat[$cid] = [];
        $byCat[$cid][] = $p;
    }
    $selected = [];
    $catIds = array_keys($byCat);
    $i = 0;
    while (count($selected) < $HOME_LIMIT && count($selected) < count($products)) {
        $added = false;
        foreach ($catIds as $cid) {
            if (isset($byCat[$cid][$i]) && count($selected) < $HOME_LIMIT) {
                $selected[] = $byCat[$cid][$i];
                $added = true;
            }
        }
        if (!$added) break;
        $i++;
    }
    if (count($selected) < $HOME_LIMIT) {
        foreach ($products as $p) {
            if (count($selected) >= $HOME_LIMIT) break;
            if (!in_array($p, $selected, true)) $selected[] = $p;
        }
    }

    $productsHtml = '';
    foreach ($selected as $p) {
        $productsHtml .= _genIdx_renderProductCard($p);
    }

    /* ===== Шаблон ===== */

    $tplPath = $tplDir . '/index.tpl.html';
    if (!is_file($tplPath)) return ['ok' => false, 'error' => 'templates/index.tpl.html не найден'];

    $tpl = file_get_contents($tplPath);
    if ($tpl === false) return ['ok' => false, 'error' => 'Не удалось прочитать templates/index.tpl.html'];

    $out = str_replace(
        ['{{CATALOG_HTML}}', '{{PRODUCTS_HTML}}'],
        [$catalogHtml, $productsHtml],
        $tpl
    );

    /* ===== Атомарная запись ===== */

    $targetPath = $root . '/index.html';
    $tmpPath    = $targetPath . '.tmp';

    if (@file_put_contents($tmpPath, $out) === false) {
        return ['ok' => false, 'error' => 'Не удалось записать временный index.html.tmp'];
    }
    if (!@rename($tmpPath, $targetPath)) {
        @unlink($tmpPath);
        return ['ok' => false, 'error' => 'Не удалось перезаписать index.html'];
    }

    return [
        'ok' => true,
        'catalog_count' => count($categories),
        'products_count' => count($selected),
        'size' => strlen($out),
    ];
}

}