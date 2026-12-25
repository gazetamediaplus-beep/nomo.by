<?php
/**
 * api/restore-backup.php
 * Восстанавливает data/products.json, categories.json, stamp-catalog.json из бэкапа.
 *
 * POST body: {"folder": "2026-11-06_11-13-17-manual"}
 * Заголовок: X-Admin-Token
 */

require __DIR__ . '/_init.php';
require __DIR__ . '/_auth.php';
require_admin();

header('Content-Type: application/json; charset=utf-8');

function fail($msg, $code = 400) {
    http_response_code($code);
    echo json_encode(['ok' => false, 'error' => $msg], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    fail('Метод не разрешён', 405);
}

$raw = file_get_contents('php://input');
$data = json_decode($raw, true);
if (!$data || !isset($data['folder']) || !is_string($data['folder'])) {
    fail('Не передан folder');
}

$folder = preg_replace('/[^a-zA-Z0-9_\-]/', '', $data['folder']);
if ($folder === '') fail('Некорректный folder');

$root = realpath(__DIR__ . '/..');
if ($root === false) fail('Не удалось определить корень сайта', 500);

$backupDir = $root . '/data/backups/' . $folder;
if (!is_dir($backupDir)) fail('Бэкап не найден: ' . $folder, 404);

$filesToRestore = ['products.json', 'categories.json', 'stamp-catalog.json'];
$restored = [];
$errors = [];

foreach ($filesToRestore as $f) {
    $src = $backupDir . '/' . $f;
    if (!is_file($src)) {
        $errors[] = 'Нет в бэкапе: ' . $f;
        continue;
    }
    $dst = $root . '/data/' . $f;
    if (@copy($src, $dst)) {
        $restored[] = $f;
    } else {
        $errors[] = 'Не удалось восстановить: ' . $f;
    }
}

/* ===== Автогенерация index.html после восстановления ===== */
if ($restored) {
    require_once __DIR__ . '/_generate-index.php';
    $gen = generateIndexHtml($root);
    if (empty($gen['ok'])) {
        error_log('restore-backup: index.html generation failed: ' . ($gen['error'] ?? 'unknown'));
    }
}

if ($errors) {
    http_response_code(500);
    echo json_encode([
        'ok' => false,
        'error' => implode('; ', $errors),
        'restored' => $restored
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

echo json_encode([
    'ok' => true,
    'restored' => $restored,
    'folder' => $folder
], JSON_UNESCAPED_UNICODE);