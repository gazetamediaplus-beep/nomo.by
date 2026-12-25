<?php
/**
 * Отдаёт содержимое data/products.json (если есть).
 * Публичный (используется на страницах сайта).
 */

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-cache, must-revalidate');

$filePath = realpath(__DIR__ . '/..') . '/data/products.json';

if (!file_exists($filePath)) {
    echo json_encode(['ok' => true, 'products' => null], JSON_UNESCAPED_UNICODE);
    exit;
}

$raw = file_get_contents($filePath);
if ($raw === false) {
    echo json_encode(['ok' => false, 'error' => 'Не удалось прочитать products.json']);
    exit;
}

$data = json_decode($raw, true);
if ($data === null) {
    echo json_encode(['ok' => false, 'error' => 'products.json содержит невалидный JSON']);
    exit;
}

echo json_encode(['ok' => true, 'products' => $data], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);