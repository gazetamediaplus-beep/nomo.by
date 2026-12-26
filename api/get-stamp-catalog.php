<?php
// Публичный эндпоинт: data/stamp-catalog.json (ETag, кэш 60 с)
require __DIR__ . '/_init.php';
require __DIR__ . '/_cache.php';
bm_send_data('stamp-catalog.json', 'catalog');
