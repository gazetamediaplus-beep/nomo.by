<?php
/**
 * api/get-admin-token.php
 * Отдаёт токен администратора (только после успешной авторизации).
 * Требует заголовок X-Admin-Token (валидный).
 * Ответ: {ok: true, token: "..."}
 */

require __DIR__ . '/_init.php';
require __DIR__ . '/_auth.php';
require_admin();

header('Content-Type: application/json; charset=utf-8');

$token = admin_token_expected();
if ($token === '') {
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => 'Токен не настроен на сервере']);
    exit;
}

echo json_encode(['ok' => true, 'token' => $token], JSON_UNESCAPED_UNICODE);