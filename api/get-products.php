<?php
// Публичный эндпоинт: data/products.json (ETag, кэш 60 с)
require __DIR__ . '/_init.php';
require __DIR__ . '/_cache.php';
bm_send_data('products.json', 'products');
