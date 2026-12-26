<?php
// Отзывы (data/reviews.json) и фото офиса/производства (images/office/).
require __DIR__ . '/_init.php';
require __DIR__ . '/_cache.php';
$reviews = json_decode((string)@file_get_contents(__DIR__ . '/../data/reviews.json'), true);
$photos = [];
foreach (glob(__DIR__ . '/../images/office/*.{jpg,jpeg,png,webp,JPG,JPEG,PNG}', GLOB_BRACE) ?: [] as $f) {
    $url = bm_webp('images/office/' . basename($f));
    $photos[$url] = $url;
}
bm_cached_json(['ok' => true, 'reviews' => is_array($reviews) ? array_values($reviews) : [], 'photos' => array_values($photos)]);
