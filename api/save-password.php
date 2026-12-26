<?php
/** Смена пароля администратора. POST {"password":"..."} */
require __DIR__ . '/_init.php';
require __DIR__ . '/_auth.php';
require_admin();

if ($_SERVER['REQUEST_METHOD'] !== 'POST') bm_json_exit(['ok' => false, 'error' => 'Метод не разрешён'], 405);
$data = json_decode(file_get_contents('php://input'), true);
$password = isset($data['password']) && is_string($data['password']) ? $data['password'] : '';
if (strlen($password) < 8) bm_json_exit(['ok' => false, 'error' => 'Пароль слишком короткий (мин. 8 символов)'], 400);

if (!bm_put(BM_DATA . '/admin-password.txt', password_hash($password, PASSWORD_DEFAULT))) {
    bm_json_exit(['ok' => false, 'error' => 'Не удалось сохранить пароль'], 500);
}
// завершаем все остальные сессии
$mine = hash('sha256', admin_token_provided());
bm_write_json('sessions.json', array_intersect_key(bm_sessions(), [$mine => 1]));
bm_json_exit(['ok' => true]);
