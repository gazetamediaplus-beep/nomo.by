<?php
/**
 * Вход в админку. POST {"password":"...", "code":"123456"}
 * Ответ: {ok, token} | {ok:false, need2fa:true}
 */
require __DIR__ . '/_init.php';
require __DIR__ . '/_security.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') bm_json_exit(['ok' => false, 'error' => 'Метод не разрешён'], 405);

$data = json_decode(file_get_contents('php://input'), true);
$password = isset($data['password']) && is_string($data['password']) ? $data['password'] : '';
if ($password === '' || strlen($password) > 200) bm_json_exit(['ok' => false, 'error' => 'Не передан пароль'], 400);

$bucket = 'login:' . bm_client_ip();
if (!bm_rate_limit($bucket, 5, 900, false) || !bm_rate_limit('login:all', 100, 900, false)) {
    bm_json_exit(['ok' => false, 'error' => 'Слишком много попыток. Подождите 15 минут.'], 429);
}
function bm_login_fail($msg, $bucket, $extra = []) {
    bm_rate_limit($bucket, 1000, 900);
    bm_rate_limit('login:all', 1000, 900);
    usleep(400000);
    bm_json_exit(['ok' => false, 'error' => $msg] + $extra, 403);
}

if (!bm_password_verify($password)) bm_login_fail('Неверный пароль', $bucket);

$totp = bm_read_json('totp.json');
if (!empty($totp['enabled'])) {
    $code = (string)($data['code'] ?? '');
    if ($code === '') bm_json_exit(['ok' => false, 'need2fa' => true, 'error' => 'Введите код из приложения-аутентификатора'], 401);
    $slot = bm_totp_match($totp['secret'], $code);
    if (!$slot || $slot <= (int)($totp['lastSlot'] ?? 0)) bm_login_fail('Неверный или уже использованный код', $bucket, ['need2fa' => true]);
    $totp['lastSlot'] = $slot;
    bm_write_json('totp.json', $totp);
}

bm_json_exit(['ok' => true, 'token' => bm_session_create()]);
