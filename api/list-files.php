<?php
require __DIR__ . '/_auth.php';
require_admin();

header('Content-Type: application/json; charset=utf-8');

$ALLOWED_FOLDERS = ['products', 'bodies', 'cliches', 'pads', 'cards', 'photos', 'chips', 'brand'];
$folder = isset($_GET['folder']) ? trim($_GET['folder']) : '';

if (!in_array($folder, $ALLOWED_FOLDERS, true)) {
    echo json_encode(['ok' => false, 'error' => 'Неверная папка']);
    exit;
}

$baseDir = realpath(__DIR__ . '/..') . '/images';
$targetDir = $baseDir . '/' . $folder;

if (!is_dir($targetDir)) {
    echo json_encode(['ok' => true, 'files' => []]);
    exit;
}

$allowedExt = ['jpg', 'jpeg', 'png', 'webp', 'gif']; // SVG убран
$files = [];

foreach (scandir($targetDir) as $name) {
    if ($name === '.' || $name === '..') continue;
    $ext = strtolower(pathinfo($name, PATHINFO_EXTENSION));
    if (!in_array($ext, $allowedExt, true)) continue;
    $full = $targetDir . '/' . $name;
    if (!is_file($full)) continue;
    $files[] = [
        'name' => $name,
        'url'  => 'images/' . $folder . '/' . $name,
        'size' => @filesize($full) ?: 0
    ];
}

usort($files, function($a, $b) { return strcmp($a['name'], $b['name']); });

echo json_encode(['ok' => true, 'files' => $files], JSON_UNESCAPED_UNICODE);