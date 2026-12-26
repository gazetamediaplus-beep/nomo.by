<?php
require __DIR__ . '/_init.php';
require __DIR__ . '/_security.php';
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

if ($_SERVER['REQUEST_METHOD'] !== 'POST') bm_json_exit(['ok' => false, 'error' => 'Метод не разрешён'], 405);
if (!bm_rate_limit('order:' . bm_client_ip(), 8, 600)) {
    bm_json_exit(['ok' => false, 'error' => 'Слишком много заявок. Позвоните нам: +375 (29) 224-32-43'], 429);
}

// ===== Читаем JSON =====
$raw = file_get_contents('php://input', false, null, 0, 32768);
$data = json_decode($raw, true);
if (!is_array($data)) {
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
$field = function ($key, $max) use ($data) {
    return isset($data[$key]) && is_string($data[$key]) ? mb_substr(trim($data[$key]), 0, $max) : '';
};
$name = $field('name', 100);
$phone = $field('phone', 40);
$comment = $field('comment', 1000);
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
$tgOk = !empty($tgData['ok']);

// ===== Копия на e-mail =====
$to = !empty($ORDER_EMAIL) ? $ORDER_EMAIL : 'gazeta_media@mail.ru';
$headers = "From: nomo.by <noreply@nomo.by>\r\n"
    . "MIME-Version: 1.0\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: base64";
$subject = '=?UTF-8?B?' . base64_encode('Заявка с сайта nomo.by ' . date('d.m.Y H:i')) . '?=';
$mailBody = $text . ($tgOk ? '' : "\n\n(!) В Telegram эта заявка НЕ доставлена.");
$mailOk = function_exists('mail') && @mail($to, $subject, chunk_split(base64_encode($mailBody)), $headers);

// Журнал заявок: пишем в data/leads.json. Ошибка журнала не влияет на отправку заявки.
require_once __DIR__ . '/_lead-journal.php';
bm_lead_journal_append([
    'name'        => $name,
    'phone'       => $phone,
    'contactType' => 'form',
    'service'     => (string)($data['service'] ?? ''),
    'message'     => $comment,
    'sourcePage'  => (string)($data['page'] ?? ($_SERVER['HTTP_REFERER'] ?? '')),
    'status'      => 'new',
]);

if (!$tgOk && !$mailOk) {
    bm_json_exit(['ok' => false, 'error' => 'Не удалось отправить заявку. Позвоните нам: +375 (29) 224-32-43'], 500);
}
if (!$tgOk) error_log('send-order: Telegram failed, sent by e-mail only');

echo json_encode(['ok' => true]);
