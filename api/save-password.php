<?php
/**
 * api/save-password.php
 * Меняет пароль администратора (сохраняет хеш в data/admin-password.txt).
 * Требует X-Admin-Token.
 * POST body: {"password": "..."}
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

if ($_SERVER['REQUEST_METHOD'] !== 'POST') fail('Метод не разрешён', 405);

$raw = file_get_contents('php://input');
$data = json_decode($raw, true);
if (!$data || !isset($data['password']) || !is_string($data['password'])) {
    fail('Не передан пароль');
}

$password = $data['password'];
if (strlen($password) < 4) fail('Пароль слишком короткий (мин. 4 символа)');

$root = realpath(__DIR__ . '/..');
if ($root === false) fail('Не удалось определить корень сайта', 500);

$dataDir = $root . '/data';
if (!is_dir($dataDir)) {
    if (!@mkdir($dataDir, 0755, true)) fail('Не удалось создать папку data/', 500);
}

$filePath = $dataDir . '/admin-password.txt';
$tmpPath  = $filePath . '.tmp';

$hash = hash('sha256', $password);

if (@file_put_contents($tmpPath, $hash) === false) fail('Не удалось записать временный файл', 500);
if (!@rename($tmpPath, $filePath)) {
    @unlink($tmpPath);
    fail('Не удалось перезаписать admin-password.txt', 500);
}

echo json_encode(['ok' => true], JSON_UNESCAPED_UNICODE);