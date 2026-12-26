<?php
/** JSON-ответ с ETag и кэшем на 60 секунд + подмена картинок на WebP. */

function bm_webp($path) {
    if (!is_string($path) || !preg_match('#^/?images/[^?]+\.(jpe?g|png)$#i', $path) || strpos($path, '..') !== false) return $path;
    $root = __DIR__ . '/../';
    $webp = preg_replace('/\.(jpe?g|png)$/i', '.webp', $path);
    $w = $root . ltrim($webp, '/');
    $o = $root . ltrim($path, '/');
    return (is_file($w) && filesize($w) > 0 && (!is_file($o) || filesize($w) <= filesize($o))) ? $webp : $path;
}

function bm_webp_deep($data) {
    if (is_array($data)) { foreach ($data as $k => $v) $data[$k] = bm_webp_deep($v); return $data; }
    return is_string($data) ? bm_webp($data) : $data;
}

function bm_cached_json(array $payload) {
    $body = json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    $etag = '"' . md5($body) . '"';
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: public, max-age=60, must-revalidate');
    header('ETag: ' . $etag);
    $inm = isset($_SERVER['HTTP_IF_NONE_MATCH']) ? str_replace('W/', '', trim($_SERVER['HTTP_IF_NONE_MATCH'])) : '';
    if ($inm === $etag) { http_response_code(304); exit; }
    echo $body;
    exit;
}

/** Читает data/<file> с сохранением различия {} и []. */
function bm_send_data($file, $key) {
    $p = __DIR__ . '/../data/' . $file;
    if (!is_file($p)) bm_cached_json(['ok' => true, $key => null]);
    $data = json_decode((string)file_get_contents($p));
    if ($data === null) { http_response_code(500); bm_cached_json(['ok' => false, 'error' => $file . ' содержит невалидный JSON']); }
    $walk = function ($v) use (&$walk) {
        if (is_array($v)) return array_map($walk, $v);
        if (is_object($v)) { foreach (get_object_vars($v) as $k => $x) $v->$k = $walk($x); return $v; }
        return is_string($v) ? bm_webp($v) : $v;
    };
    bm_cached_json(['ok' => true, $key => $walk($data)]);
}
