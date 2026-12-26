<?php
/** Управление 2FA. GET — статус; POST {"action":"setup|enable|disable","code":"..."} */
require __DIR__ . '/_init.php';
require __DIR__ . '/_auth.php';
require_admin();

$totp = bm_read_json('totp.json');
if ($_SERVER['REQUEST_METHOD'] !== 'POST') bm_json_exit(['ok' => true, 'enabled' => !empty($totp['enabled'])]);
if (!bm_rate_limit('totp:' . bm_client_ip(), 20, 900)) bm_json_exit(['ok' => false, 'error' => 'Слишком много попыток'], 429);

$data = json_decode(file_get_contents('php://input'), true);
$action = $data['action'] ?? '';
$code = (string)($data['code'] ?? '');

if ($action === 'setup') {
    if (!empty($totp['enabled'])) bm_json_exit(['ok' => false, 'error' => '2FA уже включена'], 400);
    $secret = bm_base32_random();
    bm_write_json('totp.json', ['enabled' => false, 'secret' => $secret]);
    bm_json_exit(['ok' => true, 'secret' => $secret,
        'uri' => 'otpauth://totp/nomo.by:admin?secret=' . $secret . '&issuer=nomo.by']);
}
if ($action === 'enable' || $action === 'disable') {
    if (empty($totp['secret']) || !bm_totp_match($totp['secret'], $code)) {
        bm_json_exit(['ok' => false, 'error' => 'Неверный код. Проверьте время на телефоне.'], 400);
    }
    if ($action === 'enable') { $totp['enabled'] = true; bm_write_json('totp.json', $totp); }
    else { @unlink(BM_DATA . '/totp.json'); }
    bm_json_exit(['ok' => true, 'enabled' => $action === 'enable']);
}
bm_json_exit(['ok' => false, 'error' => 'Неизвестное действие'], 400);
