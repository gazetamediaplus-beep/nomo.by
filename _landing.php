<?php
// Общий шаблон посадочных страниц. Цены берутся из data/products.json.
if (!isset($land)) { http_response_code(404); exit; }
ini_set('display_errors', '0');
require_once __DIR__ . '/api/_cache.php';
function e($s) { return htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8'); }
$all = json_decode((string)@file_get_contents(__DIR__ . '/data/products.json'), true) ?: [];
$items = array_values(array_filter($all, function ($p) use ($land) { return in_array($p['productType'] ?? '', $land['types'], true); }));
$url = 'https://nomo.by/' . $land['file'];
// Примеры работ для этой услуги — из data/works.json
$worksSrc = json_decode((string)@file_get_contents(__DIR__ . '/data/works.json'), true);
$worksAll = (is_array($worksSrc) && isset($worksSrc['items']) && is_array($worksSrc['items'])) ? $worksSrc['items'] : [];
$works = array_values(array_filter($worksAll, function ($w) use ($land) {
    if (empty($w['published'])) return false;
    return (bool)array_intersect((array)($w['types'] ?? []), $land['types']);
}));
$faq = array_merge($land['faq'], [
    ['Где вы находитесь и когда работаете?', 'Берёза, ул. В. Ленина, 66, ТЦ «7Небо», 3-й этаж, офис 334. Пн–Пт 9:00–17:30, обед 13:00–14:00.'],
    ['Как оплатить?', 'Наличными или по безналичному расчёту (100% предоплата). Работаем без НДС.'],
]);
$ld = [
    ['@context' => 'https://schema.org', '@type' => 'BreadcrumbList', 'itemListElement' => [
        ['@type' => 'ListItem', 'position' => 1, 'name' => 'Главная', 'item' => 'https://nomo.by/'],
        ['@type' => 'ListItem', 'position' => 2, 'name' => $land['h1'], 'item' => $url]]],
    ['@context' => 'https://schema.org', '@type' => 'FAQPage', 'mainEntity' => array_map(function ($q) {
        return ['@type' => 'Question', 'name' => $q[0], 'acceptedAnswer' => ['@type' => 'Answer', 'text' => $q[1]]];
    }, $faq)],
];
?><!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="script-src 'self' https://challenges.cloudflare.com https://mc.yandex.ru https://mc.yandex.com; object-src 'none'; base-uri 'self'">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title><?= e($land['title']) ?></title>
<meta name="description" content="<?= e($land['desc']) ?>">
<link rel="canonical" href="<?= e($url) ?>">
<meta property="og:title" content="<?= e($land['title']) ?>">
<meta property="og:description" content="<?= e($land['desc']) ?>">
<meta property="og:url" content="<?= e($url) ?>">
<meta property="og:image" content="https://nomo.by/images/og-cover.jpg">
<link rel="stylesheet" href="css/style.css?v=3">
<link rel="stylesheet" href="css/modern.css?v=3">
<link rel="stylesheet" href="css/works.css?v=1">
<link rel="icon" href="/favicon.ico">
<script src="js/common.js?v=3"></script>
<script src="js/metrika.js?v=4" async></script>
<?php foreach ($ld as $b): ?><script type="application/ld+json"><?= json_encode($b, JSON_UNESCAPED_UNICODE | JSON_HEX_TAG) ?></script>
<?php endforeach; ?></head>
<body>
<header class="header">
  <div class="container header-inner">
    <a href="index.html" class="logo"><i class="logo-mark" aria-hidden="true">БМ</i>Бренд <span>Медиа плюс</span></a>
    <div class="site-search">
      <input type="search" id="siteSearchInput" class="site-search-input" placeholder="Поиск по товарам…" autocomplete="off" aria-label="Поиск по товарам">
      <div id="siteSearchResults" class="site-search-results"></div>
    </div>
    <div class="header-contacts">
      <div class="hc-item"><a href="tel:+375292243243" class="hc-value hc-main">+375 (29) 224-32-43</a></div>
      <div class="hc-item"><a href="tel:+375164334645" class="hc-value">+375 (1643) 3-46-45</a></div>
      <div class="hc-item"><span class="hc-label">Пн–Пт 9:00–17:30</span></div>
      <div class="hc-item hc-mail"><a href="mailto:gazeta_media@mail.ru" class="hc-value">gazeta_media@mail.ru</a></div>
    </div>
    <button class="header-contacts-toggle" id="headerContactsToggle" aria-label="Показать контакты" aria-expanded="false"><svg class="ico" viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/></svg></button>
  </div>
  <nav class="nav" aria-label="Основное меню"><div class="container">
    <a href="index.html#catalog">Каталог</a>
    <a href="pechati-bereza.php">Печати и штампы</a>
    <a href="vizitki-bereza.php">Визитки</a>
    <a href="chip-domofona-bereza.php">Чипы для домофона</a>
    <a href="index.html#calc">Расчёт</a>
    <a href="assistant.html">Подобрать оснастку</a>
    <a href="info.html">Полезно</a>
    <a href="contacts.html">Контакты</a>
  </div></nav>
</header>
<main>
<section class="land-hero"><div class="container">
  <div class="breadcrumbs"><a href="index.html">Главная</a> / <span><?= e($land['h1']) ?></span></div>
  <h1><?= e($land['h1']) ?></h1>
  <p class="hero-lead"><?= e($land['lead']) ?></p>
  <div class="hero-actions"><a class="btn btn-outline btn-large" href="assistant.html" data-assistant="">Подобрать за 1 минуту</a>
    <a class="btn btn-large" href="tel:+375292243243">+375 (29) 224-32-43</a>
    <a class="btn btn-outline btn-large" href="viber://chat?number=%2B375292243243">Viber</a>
    <a class="btn btn-outline btn-large" href="https://t.me/brendmedia" target="_blank" rel="noopener">Telegram</a></div>
</div></section>
<section class="container section">
  <h2>Что заказать и сколько стоит</h2>
  <div class="products-grid">
<?php foreach ($items as $p):
    $price = (float)($p['basePrice'] ?? 0);
    if (!$price) foreach ($p['cardVariants'] ?? [] as $v) { $m = array_filter($v['prices'] ?? []); if ($m) $price = $price ? min($price, min($m)) : min($m); } ?>
    <a class="product-card" href="product.php?type=<?= e($p['productType']) ?>&amp;prod=<?= urlencode($p['id']) ?>">
      <div class="product-img"><?php if (!empty($p['image'])): ?><img src="<?= e(bm_webp($p['image'])) ?>" alt="<?= e($p['name']) ?>" loading="lazy"><?php endif; ?></div>
      <div class="product-body"><h3><?= e($p['name']) ?></h3><span class="product-price"><?= $price ? 'от ' . number_format($price, 2, '.', '') . ' BYN' : 'Рассчитать →' ?></span></div>
    </a>
<?php endforeach; ?>
  </div>
</section>
<section class="container section">
  <h2>Как заказать</h2>
  <p style="margin:-6px 0 14px;font-size:14px;color:#64748b">Не знаете, какой размер клише и оснастка подойдут?
     <a href="assistant.html" data-assistant="" style="color:#2563eb;font-weight:600">Быстрый подбор с макетом →</a></p>
  <ol class="steps">
    <li><b>Выберите вариант</b><p><?= e($land['step1']) ?></p></li>
    <li><b>Отправьте заявку</b><p>Через форму на странице товара, по телефону, в Viber или Telegram.</p></li>
    <li><b>Согласуем детали</b><p>Уточним всё необходимое и назовём срок.</p></li>
    <li><b>Заберите заказ</b><p>ТЦ «7Небо», 3-й этаж, офис 334.</p></li>
  </ol>
</section>
<section class="container section">
  <h2>Примеры работ и сроки</h2>
<?php if ($works): ?>
  <div class="bm-works">
<?php foreach ($works as $w): ?>
    <article class="bm-work">
      <div class="bm-work-top">
        <span class="bm-work-time"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>Срок: <?= e($w['timeline'] ?? '') ?></span>
        <?php if (!empty($w['date'])): ?><span class="bm-work-date"><?= e($w['date']) ?></span><?php endif; ?>
      </div>
      <h3><?= e($w['title']) ?></h3>
      <?php if (!empty($w['client'])): ?><p class="bm-work-client"><?= e($w['client']) ?></p><?php endif; ?>
      <?php if (!empty($w['description'])): ?><p class="bm-work-desc"><?= e($w['description']) ?></p><?php endif; ?>
      <?php if (!empty($w['result'])): ?><p class="bm-work-result"><?= e($w['result']) ?></p><?php endif; ?>
    </article>
<?php endforeach; ?>
  </div>
  <p class="bm-works-note">Сроки указаны по последним выполненным заказам. Точный срок назовём при приёме заявки —
    <a href="tel:+375292243243">+375 (29) 224-32-43</a></p>
<?php endif; ?>
</section>
<section class="container section faq">
  <h2>Частые вопросы</h2>
<?php foreach ($faq as $q): ?>  <details><summary><?= e($q[0]) ?></summary><p><?= e($q[1]) ?></p></details>
<?php endforeach; ?></section>
</main>
<footer class="footer">
  <div class="container footer-grid">
    <div><div class="footer-logo">Бренд Медиа плюс</div><p>Печати, штампы и оперативная полиграфия в Берёзе. Работаем без НДС.</p></div>
    <div><b>Услуги</b><a href="pechati-bereza.php">Печати в Берёзе</a><a href="vizitki-bereza.php">Визитки в Берёзе</a><a href="chip-domofona-bereza.php">Чип для домофона</a><a href="promo.html">Восстановление подушек</a></div>
    <div><b>Клиентам</b><a href="assistant.html">Подобрать печать и оснастку</a><a href="index.html#how">Как заказать</a><a href="info.html">Полезная информация</a><a href="contacts.html">Контакты и реквизиты</a><a href="privacy.html">Политика конфиденциальности</a><a href="https://www.instagram.com/brendmediaplus/" target="_blank" rel="noopener">Instagram</a></div>
    <div><b>Контакты</b><a href="tel:+375292243243">+375 (29) 224-32-43</a><a href="tel:+375164334645">+375 (1643) 3-46-45</a><a href="mailto:gazeta_media@mail.ru">gazeta_media@mail.ru</a><span>Берёза, ул. В. Ленина, 66, ТЦ «7Небо», оф. 334</span></div>
  </div>
  <div class="container footer-bottom">© Бренд Медиа плюс, 2026 · ООО «Бренд Медиа плюс», УНП 291480273</div>
</footer>
<nav class="mbar" aria-label="Быстрая связь">
  <a href="tel:+375292243243"><svg class="ico" viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/></svg><span>Позвонить</span></a>
  <a href="viber://chat?number=%2B375292243243" class="mbar-viber"><svg class="ico" viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5a3 3 0 0 1 3-2h10a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3h-5l-4 4v-4H7a3 3 0 0 1-3-3z"/><path d="M9 7.5c0 3 3 6 6 6l1-1.5-2-1-1 1c-1-.4-2-1.500-2.500-2.500l1-1-1-2z"/></svg><span>Viber</span></a>
  <a href="https://t.me/brendmedia" target="_blank" rel="noopener" class="mbar-tg"><svg class="ico" viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m22 3-3 18-7-5-4 4v-6l10-8-13 7-3-1z"/></svg><span>Telegram</span></a>
  <a href="index.html#catalog"><svg class="ico" viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z"/></svg><span>Каталог</span></a>
  <a href="assistant.html" data-assistant=""><svg class="ico" viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v2M12 19v2M5 12H3M21 12h-2"/><circle cx="12" cy="12" r="4.2"/></svg><span>Подбор</span></a>
</nav>
<script src="js/init-data.js?v=3"></script>
<script src="js/data.js?v=3"></script>
<script src="js/product-router.js?v=3"></script>
<script src="js/search.js?v=3"></script>
<script src="js/assistant-widget.js?v=5" defer></script>
</body>
</html>
