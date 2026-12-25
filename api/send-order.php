<?php
require __DIR__ . '/_init.php';
header('Content-Type: application/json; charset=utf-8');

// ===== Конфиг =====
// 1) Локально (OSPanel, php -S): api/telegram-config.php
// 2) На хостинге: /home/твой_аккаунт/telegram-config.php (вне public_html)
$configLocal = __DIR__ . '/telegram-config.php';
$configHost  = '/home/твой_аккаунт/telegram-config.php';

if (file_exists($configLocal)) {
    require $configLocal;
} elseif (file_exists($configHost)) {
    require $configHost;
} else {
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => 'Конфиг Telegram не найден (telegram-config.php)'], JSON_UNESCAPED_UNICODE);
    exit;
}

// В telegram-config.php должно быть:
//   $TELEGRAM_TOKEN   = '...';
//   $TELEGRAM_CHAT_ID = '...';
//   $TURNSTILE_SECRET = '...';

// ===== Читаем JSON =====
$raw = file_get_contents('php://input');
$data = json_decode($raw, true);
if (!$data) {
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => 'Невалидный JSON']);
    exit;
}

// ===== Honeypot =====
if (!empty($data['hp'])) {
    echo json_encode(['ok' => true]);
    exit;
}

// ===== Turnstile =====
$token = $data['turnstile'] ?? '';
if (!$token) {
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => 'Подтвердите, что вы не робот']);
    exit;
}

$ch = curl_init('https://challenges.cloudflare.com/turnstile/v0/siteverify');
curl_setopt_array($ch, [
    CURLOPT_POST => true,
    CURLOPT_POSTFIELDS => http_build_query([
        'secret' => $TURNSTILE_SECRET,
        'response' => $token,
        'remoteip' => $_SERVER['REMOTE_ADDR'] ?? ''
    ]),
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_TIMEOUT => 10,
    CURLOPT_SSL_VERIFYPEER => true,
    CURLOPT_SSL_VERIFYHOST => 2
]);
$verify = curl_exec($ch);
curl_close($ch);

$verifyData = json_decode($verify, true);
if (empty($verifyData['success'])) {
    http_response_code(403);
    echo json_encode(['ok' => false, 'error' => 'Проверка Turnstile не пройдена']);
    exit;
}

// ===== Формируем текст =====
$text = '';
if (!empty($data['text']) && is_string($data['text'])) {
    $text = $data['text'];
} else {
    $text = "🆕 Заявка с сайта";
}

// Всегда добавляем имя, телефон и комментарий в конец
$name = trim($data['name'] ?? '');
$phone = trim($data['phone'] ?? '');
$comment = trim($data['comment'] ?? '');
if ($name || $phone || $comment) {
    $text .= "\n\n— — —\n";
    if ($name) $text .= "Имя: $name\n";
    if ($phone) $text .= "Телефон: $phone\n";
    if ($comment) $text .= "Комментарий: $comment";
}

if (mb_strlen($text) > 4000) {
    $text = mb_substr($text, 0, 3990) . '…';
}

// ===== Telegram =====
$tgUrl = "https://api.telegram.org/bot{$TELEGRAM_TOKEN}/sendMessage";
$ch = curl_init($tgUrl);
curl_setopt_array($ch, [
    CURLOPT_POST => true,
    CURLOPT_POSTFIELDS => http_build_query([
        'chat_id' => $TELEGRAM_CHAT_ID,
        'text' => $text
    ]),
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_TIMEOUT => 10,
    CURLOPT_SSL_VERIFYPEER => true,
    CURLOPT_SSL_VERIFYHOST => 2
]);
$tgResult = curl_exec($ch);
curl_close($ch);

$tgData = json_decode($tgResult, true);
if (empty($tgData['ok'])) {
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => 'Ошибка отправки в Telegram']);
    exit;
}

echo json_encode(['ok' => true]);