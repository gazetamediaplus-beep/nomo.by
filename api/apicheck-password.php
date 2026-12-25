<?php
/**
 * api/check-password.php
 * Проверяет пароль администратора на сервере.
 * POST body: {"password": "..."}
 * Ответ: {ok: true, token: "..."} или {ok: false, error: "Неверный пароль"}
 */

require __DIR__ . '/_init.php';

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
if (!$data || !isset($data['password']) || !is_string($data['password'])) {
    fail('Не передан пароль');
}

$password = $data['password'];
if (strlen($password) < 1) fail('Пустой пароль');

// Путь к файлу с хешем пароля
$root = realpath(__DIR__ . '/..');
if ($root === false) fail('Не удалось определить корень сайта', 500);

$dataDir = $root . '/data';
$passwordFile = $dataDir . '/admin-password.txt';

// Дефолтный пароль (если файла нет)
$DEFAULT_PASSWORD = 'brend2026';

// Если файл не существует — создаём с хешем дефолтного пароля
if (!file_exists($passwordFile)) {
    if (!is_dir($dataDir)) {
        if (!@mkdir($dataDir, 0755, true)) fail('Не удалось создать папку data/', 500);
    }
    $defaultHash = hash('sha256', $DEFAULT_PASSWORD);
    @file_put_contents($passwordFile, $defaultHash);
}

// Читаем хеш
$storedHash = trim(@file_get_contents($passwordFile));
if ($storedHash === '') fail('Ошибка чтения файла пароля', 500);

// Сверяем
$inputHash = hash('sha256', $password);
if (!hash_equals($storedHash, $inputHash)) {
    fail('Неверный пароль', 403);
}

// Читаем токен (для ответа)
$tokenFile = $dataDir . '/admin-token.txt';
$token = '';
if (file_exists($tokenFile)) {
    $token = trim(@file_get_contents($tokenFile));
}

echo json_encode([
    'ok' => true,
    'token' => $token
], JSON_UNESCAPED_UNICODE);