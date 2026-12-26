<?php
/**
 * Общие функции безопасности: сессии админа, лимит попыток, TOTP (2FA).
 * Совместимо с PHP 7.4+.
 */
if (!defined('BM_DATA')) define('BM_DATA', __DIR__ . '/../data');
define('BM_SESSION_TTL', 12 * 3600);

function bm_read_json($name) {
    $p = BM_DATA . '/' . $name;
    if (!is_file($p)) return [];
    $d = json_decode((string)@file_get_contents($p), true);
    return is_array($d) ? $d : [];
}

function bm_put($path, $content) {
    // с блокировкой; если файловая система её не поддерживает — без неё
    return @file_put_contents($path, $content, LOCK_EX) !== false || @file_put_contents($path, $content) !== false;
}

function bm_write_json($name, $data) {
    return bm_put(BM_DATA . '/' . $name, json_encode($data));
}

function bm_json_exit($payload, $code = 200) {
    http_response_code($code);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($payload, JSON_UNESCAPED_UNICODE);
    exit;
}

function bm_client_ip() {
    $cf = $_SERVER['HTTP_CF_CONNECTING_IP'] ?? '';
    if (filter_var($cf, FILTER_VALIDATE_IP)) return $cf;
    return $_SERVER['REMOTE_ADDR'] ?? '0.0.0.0';
}

/** true — лимит НЕ превышен. $record=false: только проверить. */
function bm_rate_limit($bucket, $max, $window, $record = true) {
    $all = bm_read_json('rate-limit.json');
    $now = time();
    foreach ($all as $k => $times) {
        $times = array_values(array_filter((array)$times, function ($t) use ($now) { return $t > $now - 3600; }));
        if ($times) $all[$k] = $times; else unset($all[$k]);
    }
    $recent = array_filter($all[$bucket] ?? [], function ($t) use ($now, $window) { return $t > $now - $window; });
    $ok = count($recent) < $max;
    if ($ok && $record) $all[$bucket][] = $now;
    bm_write_json('rate-limit.json', $all);
    return $ok;
}

/* ---------- Сессии ---------- */
function bm_sessions() {
    $now = time();
    return array_filter(bm_read_json('sessions.json'), function ($exp) use ($now) { return $exp > $now; });
}
function bm_session_create() {
    $token = bin2hex(random_bytes(32));
    $s = bm_sessions();
    $s[hash('sha256', $token)] = time() + BM_SESSION_TTL;
    if (!bm_write_json('sessions.json', $s)) bm_json_exit(['ok' => false, 'error' => 'Нет прав на запись в папку data/'], 500);
    return $token;
}
function bm_session_valid($token) {
    return is_string($token) && $token !== '' && isset(bm_sessions()[hash('sha256', $token)]);
}
function bm_session_destroy($token) {
    $s = bm_sessions();
    unset($s[hash('sha256', (string)$token)]);
    bm_write_json('sessions.json', $s);
}

/* ---------- Пароль ---------- */
function bm_password_verify($password) {
    $stored = trim((string)@file_get_contents(BM_DATA . '/admin-password.txt'));
    if ($stored === '') return false;
    // старый формат: sha256 без соли → при успешном входе заменяется на bcrypt
    if (preg_match('/^[a-f0-9]{64}$/i', $stored)) {
        if (!hash_equals(strtolower($stored), hash('sha256', $password))) return false;
        bm_put(BM_DATA . '/admin-password.txt', password_hash($password, PASSWORD_DEFAULT));
        return true;
    }
    return password_verify($password, $stored);
}

/* ---------- TOTP (RFC 6238) ---------- */
function bm_base32_decode($s) {
    $abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
    $bits = ''; $out = '';
    foreach (str_split(strtoupper($s)) as $c) {
        $v = strpos($abc, $c);
        if ($v !== false) $bits .= str_pad(decbin($v), 5, '0', STR_PAD_LEFT);
    }
    foreach (str_split($bits, 8) as $b) if (strlen($b) === 8) $out .= chr(bindec($b));
    return $out;
}
function bm_base32_random($len = 32) {
    $abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'; $s = '';
    for ($i = 0; $i < $len; $i++) $s .= $abc[random_int(0, 31)];
    return $s;
}
function bm_totp_code($secret, $slot) {
    $hash = hash_hmac('sha1', pack('N*', 0, $slot), bm_base32_decode($secret), true);
    $o = ord($hash[19]) & 0xf;
    $n = unpack('N', substr($hash, $o, 4))[1] & 0x7fffffff;
    return str_pad((string)($n % 1000000), 6, '0', STR_PAD_LEFT);
}
/** Возвращает номер временного слота при совпадении, иначе 0. */
function bm_totp_match($secret, $code) {
    $code = preg_replace('/\D/', '', (string)$code);
    $slot = (int)floor(time() / 30);
    for ($i = -1; $i <= 1; $i++) if (hash_equals(bm_totp_code($secret, $slot + $i), $code)) return $slot + $i;
    return 0;
}
