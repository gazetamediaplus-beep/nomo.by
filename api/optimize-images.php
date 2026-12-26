<?php
/** Создаёт .webp для всех JPG/PNG в images/ (порциями, чтобы не упереться в лимит времени). */
require __DIR__ . '/_init.php';
require __DIR__ . '/_auth.php';
require_admin();
if ($_SERVER['REQUEST_METHOD'] !== 'POST') bm_json_exit(['ok' => false, 'error' => 'Метод не разрешён'], 405);
if (!function_exists('imagewebp')) bm_json_exit(['ok' => false, 'error' => 'На сервере PHP без поддержки WebP (GD)'], 500);

$start = microtime(true);
$done = 0; $left = 0; $skipped = 0;
$it = new RecursiveIteratorIterator(new RecursiveDirectoryIterator(__DIR__ . '/../images', FilesystemIterator::SKIP_DOTS));
foreach ($it as $f) {
    $path = $f->getPathname();
    if (!preg_match('/\.(jpe?g|png)$/i', $path)) continue;
    $webp = preg_replace('/\.(jpe?g|png)$/i', '.webp', $path);
    if (is_file($webp) && filesize($webp) > 0) continue;
    if (microtime(true) - $start > 12) { $left++; continue; }
    $info = @getimagesize($path);
    if (!$info || $info[0] * $info[1] > 16000000) { $skipped++; continue; }
    $img = $info[2] === IMAGETYPE_PNG ? @imagecreatefrompng($path) : ($info[2] === IMAGETYPE_JPEG ? @imagecreatefromjpeg($path) : false);
    if (!$img) { $skipped++; continue; }
    imagepalettetotruecolor($img);
    imagealphablending($img, false);
    imagesavealpha($img, true);
    if (@imagewebp($img, $webp, 82)) $done++; else $skipped++;
    imagedestroy($img);
}
bm_json_exit(['ok' => true, 'converted' => $done, 'left' => $left, 'skipped' => $skipped]);
