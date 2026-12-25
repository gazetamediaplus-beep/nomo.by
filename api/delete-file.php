<?php
require __DIR__ . '/_auth.php';
require_admin();

header('Content-Type: application/json; charset=utf-8');

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    echo json_encode(['ok' => false, 'error' => 'Метод не разрешён']);
    exit;
}

$ALLOWED_FOLDERS = ['products', 'bodies', 'cliches', 'pads', 'cards', 'photos', 'chips', 'brand'];
$folder = isset($_POST['folder']) ? trim($_POST['folder']) : '';
$name   = isset($_POST['name'])   ? trim($_POST['name'])   : '';

if (!in_array($folder, $ALLOWED_FOLDERS, true)) {
    echo json_encode(['ok' => false, 'error' => 'Неверная папка']);
    exit;
}

$name = basename($name);
if ($name === '' || $name === '.' || $name === '..') {
    echo json_encode(['ok' => false, 'error' => 'Неверное имя файла']);
    exit;
}

$baseDir = realpath(__DIR__ . '/..') . '/images';
$fullPath = $baseDir . '/' . $folder . '/' . $name;

$realFull = realpath($fullPath);
$realDir  = realpath($baseDir . '/' . $folder);

if (!$realFull || !$realDir || strpos($realFull, $realDir . '/') !== 0) {
    echo json_encode(['ok' => false, 'error' => 'Файл не найден']);
    exit;
}

if (!is_file($realFull)) {
    echo json_encode(['ok' => false, 'error' => 'Файл не найден']);
    exit;
}

if (!@unlink($realFull)) {
    echo json_encode(['ok' => false, 'error' => 'Не удалось удалить файл']);
    exit;
}

echo json_encode(['ok' => true], JSON_UNESCAPED_UNICODE);