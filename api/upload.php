<?php
ini_set('display_errors', 0);
ini_set('log_errors', 1);
ini_set('error_log', __DIR__ . '/../data/php-errors.log');
error_reporting(E_ALL);

require __DIR__ . '/_auth.php';
require_admin();

header('Content-Type: application/json; charset=utf-8');

$ALLOWED_TOP_FOLDERS = ['products', 'bodies', 'cliches', 'pads', 'cards', 'photos', 'chips', 'brand'];
$ALLOWED_EXT = ['jpg', 'jpeg', 'png', 'webp', 'gif']; // SVG убран
$MAX_SIZE = 5 * 1024 * 1024;

function fail($msg) {
    echo json_encode(['ok' => false, 'error' => $msg], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    fail('Метод не разрешён');
}

$folder = isset($_POST['folder']) ? trim($_POST['folder']) : '';
if ($folder === '') fail('Не указана папка');

$folder = preg_replace('#/+#', '/', $folder);
$folder = trim($folder, '/');
$parts = explode('/', $folder);

if (empty($parts)) fail('Недопустимый путь');

$top = $parts[0];
if (!in_array($top, $ALLOWED_TOP_FOLDERS, true) && $top !== 'catalog') {
    fail('Неверная папка: ' . htmlspecialchars($folder));
}

foreach ($parts as $seg) {
    if ($seg === '' || $seg === '.' || $seg === '..') fail('Недопустимый сегмент пути');
    if (!preg_match('/^[a-zA-Z0-9_-]+$/', $seg)) fail('Недопустимые символы в пути');
}

if (!isset($_FILES['file'])) fail('Файл не передан');
if ($_FILES['file']['error'] !== UPLOAD_ERR_OK) {
    $errCode = $_FILES['file']['error'];
    $errMap = [
        UPLOAD_ERR_INI_SIZE   => 'Файл больше upload_max_filesize',
        UPLOAD_ERR_FORM_SIZE  => 'Файл больше MAX_FILE_SIZE',
        UPLOAD_ERR_PARTIAL    => 'Файл загружен частично',
        UPLOAD_ERR_NO_FILE    => 'Файл не загружен',
        UPLOAD_ERR_NO_TMP_DIR => 'Нет временной папки',
        UPLOAD_ERR_CANT_WRITE => 'Не удалось записать файл',
        UPLOAD_ERR_EXTENSION  => 'Загрузка остановлена расширением'
    ];
    fail('Ошибка загрузки: ' . ($errMap[$errCode] ?? ('код ' . $errCode)));
}

$file = $_FILES['file'];
if ($file['size'] > $MAX_SIZE) fail('Файл больше 5 МБ');

$ext = strtolower(pathinfo($file['name'], PATHINFO_EXTENSION));
if (!in_array($ext, $ALLOWED_EXT, true)) fail('Недопустимый формат: ' . htmlspecialchars($ext));

if (class_exists('finfo')) {
    $finfo = new finfo(FILEINFO_MIME_TYPE);
    $mime = $finfo->file($file['tmp_name']);
    $allowedMime = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    if (!in_array($mime, $allowedMime, true)) {
        fail('Файл не является изображением допустимого типа (MIME: ' . htmlspecialchars($mime) . ')');
    }
}

$baseDir = realpath(__DIR__ . '/..') . '/images';
if (!is_dir($baseDir)) {
    if (!@mkdir($baseDir, 0755, true)) fail('Не удалось создать images/');
}

$targetDir = $baseDir;
foreach ($parts as $seg) {
    $targetDir .= '/' . $seg;
    if (!is_dir($targetDir)) {
        if (!@mkdir($targetDir, 0755, true)) fail('Не удалось создать папку: ' . $folder);
    }
}

if (!is_writable($targetDir)) fail('Папка недоступна для записи: ' . $folder);

function translit($s) {
    $map = [
        'а'=>'a','б'=>'b','в'=>'v','г'=>'g','д'=>'d','е'=>'e','ё'=>'e','ж'=>'zh','з'=>'z',
        'и'=>'i','й'=>'y','к'=>'k','л'=>'l','м'=>'m','н'=>'n','о'=>'o','п'=>'p','р'=>'r',
        'с'=>'s','т'=>'t','у'=>'u','ф'=>'f','х'=>'h','ц'=>'c','ч'=>'ch','ш'=>'sh','щ'=>'shch',
        'ъ'=>'','ы'=>'y','ь'=>'','э'=>'e','ю'=>'yu','я'=>'ya',
        'А'=>'A','Б'=>'B','В'=>'V','Г'=>'G','Д'=>'D','Е'=>'E','Ё'=>'E','Ж'=>'Zh','З'=>'Z',
        'И'=>'I','Й'=>'Y','К'=>'K','Л'=>'L','М'=>'M','Н'=>'N','О'=>'O','П'=>'P','Р'=>'R',
        'С'=>'S','Т'=>'T','У'=>'U','Ф'=>'F','Х'=>'H','Ц'=>'C','Ч'=>'Ch','Ш'=>'Sh','Щ'=>'Shch',
        'Ъ'=>'','Ы'=>'Y','Ь'=>'','Э'=>'E','Ю'=>'Yu','Я'=>'Ya'
    ];
    $s = strtr($s, $map);
    $s = preg_replace('/[^A-Za-z0-9._-]+/', '-', $s);
    $s = preg_replace('/-+/', '-', $s);
    return trim($s, '-');
}

$baseName = pathinfo($file['name'], PATHINFO_FILENAME);
$safeBase = translit($baseName);
if ($safeBase === '') $safeBase = 'file';

$safeName = $safeBase . '.' . $ext;
$fullPath = $targetDir . '/' . $safeName;

$i = 1;
while (file_exists($fullPath)) {
    $safeName = $safeBase . '-' . $i . '.' . $ext;
    $fullPath = $targetDir . '/' . $safeName;
    $i++;
}

if (!move_uploaded_file($file['tmp_name'], $fullPath)) {
    fail('Не удалось сохранить файл в ' . $folder);
}
// ===== Автоматическая конвертация в WebP =====
$webpPath = preg_replace('/\.(jpe?g|png)$/i', '.webp', $fullPath);
if (function_exists('imagewebp') && $webpPath !== $fullPath) {
    $ext = strtolower(pathinfo($fullPath, PATHINFO_EXTENSION));
    $image = null;
    
    if ($ext === 'jpg' || $ext === 'jpeg') {
        $image = @imagecreatefromjpeg($fullPath);
    } elseif ($ext === 'png') {
        $image = @imagecreatefrompng($fullPath);
        if ($image) {
            imagepalettetotruecolor($image);
            imagealphablending($image, true);
            imagesavealpha($image, true);
        }
    }
    
    if ($image) {
        // Качество 80 — оптимальный баланс
        @imagewebp($image, $webpPath, 80);
        imagedestroy($image);
    }
}
echo json_encode([
    'ok' => true,
    'url' => 'images/' . $folder . '/' . $safeName,
    'filename' => $safeName,
    'folder' => $folder
], JSON_UNESCAPED_UNICODE);