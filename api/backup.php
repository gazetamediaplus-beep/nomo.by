<?php
/**
 * api/backup.php
 * Создаёт бэкап data/products.json, data/categories.json, data/stamp-catalog.json
 * в data/backups/YYYY-MM-DD_HH-MM-SS[-label]/
 *
 * POST body (опционально): {"label": "del-cat"}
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

$root = realpath(__DIR__ . '/..');
if ($root === false) {
    fail('Не удалось определить корень сайта', 500);
}

$dataDir = $root . '/data';
if (!is_dir($dataDir)) {
    fail('Папка data/ не найдена', 500);
}

$filesToBackup = [
    'products.json',
    'categories.json',
    'stamp-catalog.json'
];

$existing = [];
foreach ($filesToBackup as $f) {
    $p = $dataDir . '/' . $f;
    if (is_file($p)) $existing[] = $f;
}

if (!$existing) {
    fail('Нет файлов для бэкапа (products.json / categories.json / stamp-catalog.json)');
}

$label = '';
$raw = file_get_contents('php://input');
if ($raw !== false && $raw !== '') {
    $payload = json_decode($raw, true);
    if (is_array($payload) && isset($payload['label'])) {
        $label = preg_replace('/[^a-zA-Z0-9_\-]/', '', (string)$payload['label']);
        $label = substr($label, 0, 40);
    }
}

$stamp = date('Y-m-d_H-i-s');
$suffix = $label !== '' ? '-' . $label : '';
$backupDir = $dataDir . '/backups/' . $stamp . $suffix;

if (!is_dir($dataDir . '/backups')) {
    if (!@mkdir($dataDir . '/backups', 0755, true)) {
        fail('Не удалось создать data/backups/', 500);
    }
}

if (!@mkdir($backupDir, 0755, true)) {
    fail('Не удалось создать папку бэкапа: ' . $stamp, 500);
}

$copied = [];
$errors = [];

foreach ($existing as $f) {
    $src = $dataDir . '/' . $f;
    $dst = $backupDir . '/' . $f;
    if (@copy($src, $dst)) {
        $copied[] = $f;
    } else {
        $errors[] = 'Не удалось скопировать ' . $f;
    }
}

$meta = [
    'created_at' => date('c'),
    'reason' => $label !== '' ? $label : 'manual',
    'files' => $copied,
    'server' => $_SERVER['HTTP_HOST'] ?? '',
    'admin_ip' => $_SERVER['REMOTE_ADDR'] ?? ''
];
@file_put_contents($backupDir . '/backup-meta.json', json_encode($meta, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT));

if ($errors) {
    http_response_code(500);
    echo json_encode([
        'ok' => false,
        'error' => implode('; ', $errors),
        'copied' => $copied,
        'path' => 'data/backups/' . $stamp . $suffix
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

echo json_encode([
    'ok' => true,
    'copied' => $copied,
    'path' => 'data/backups/' . $stamp . $suffix,
    'label' => $label !== '' ? $label : 'manual'
], JSON_UNESCAPED_UNICODE);