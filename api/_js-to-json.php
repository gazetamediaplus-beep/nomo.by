<?php
/**
 * api/_js-to-json.php
 * Конвертирует JS-объект (из data.js) в валидный JSON.
 *
 * Используется:
 *   - product.php
 *   - debug.php
 *   - api/generate-sitemap.php
 *
 * Что делает:
 *   1. Удаляет однострочные комментарии // (но НЕ внутри строк и НЕ в URL https://)
 *   2. Удаляет многострочные комментарии /* ... *\/
 *   3. Защищает экранированные двойные кавычки
 *   4. Одинарные кавычки → двойные
 *   5. Оборачивает ключи в кавычки: word: → "word":
 *   6. Убирает запятые перед ] или }
 *
 * Возвращает строку, готовую для json_decode().
 */

if (!function_exists('jsToJson')) {

function jsToJson(string $js): string
{
    // 1. Удаляем многострочные комментарии /* ... */ (не трогая строки)
    //    Простая реализация: ищем /* ... */ только вне строк.
    $js = _jsToJson_strip_block_comments($js);

    // 2. Удаляем однострочные комментарии //, но НЕ:
    //    - внутри строк ('...' или "...")
    //    - в URL (://)
    $js = _jsToJson_strip_line_comments($js);

    // 3. Защищаем экранированные двойные кавычки
    $js = str_replace('\\"', '___DQ___', $js);

    // 4. Одинарные кавычки → двойные
    $js = str_replace("'", '"', $js);

    // 5. Возвращаем экранированные двойные
    $js = str_replace('___DQ___', '\\"', $js);

    // 6. Оборачиваем ключи в кавычки: {word: → {"word":
    //    Только после { [ , и пробелов
    $js = preg_replace('/([{\[,]\s*)([a-zA-Z_][a-zA-Z0-9_]*)\s*:/', '$1"$2":', $js);

    // 7. Убираем запятые перед ] или }
    $js = preg_replace('/,\s*([\]}])/', '$1', $js);

    return $js;
}

/**
 * Удаляет блочные комментарии /* ... *\/, не трогая строки.
 * Простая реализация: проходим по строке, отслеживаем "в строке или нет".
 */
function _jsToJson_strip_block_comments(string $js): string
{
    $out = '';
    $len = strlen($js);
    $i = 0;
    $inString = false;
    $stringChar = '';
    $escape = false;

    while ($i < $len) {
        $ch = $js[$i];

        if ($inString) {
            $out .= $ch;
            if ($escape) {
                $escape = false;
            } elseif ($ch === '\\') {
                $escape = true;
            } elseif ($ch === $stringChar) {
                $inString = false;
            }
            $i++;
            continue;
        }

        // Не в строке
        if ($ch === '"' || $ch === "'") {
            $inString = true;
            $stringChar = $ch;
            $out .= $ch;
            $i++;
            continue;
        }

        // Начало блочного комментария
        if ($ch === '/' && $i + 1 < $len && $js[$i + 1] === '*') {
            $i += 2;
            // Ищем закрывающий */
            while ($i + 1 < $len) {
                if ($js[$i] === '*' && $js[$i + 1] === '/') {
                    $i += 2;
                    break;
                }
                $i++;
            }
            continue;
        }

        $out .= $ch;
        $i++;
    }

    return $out;
}

/**
 * Удаляет однострочные комментарии //, не трогая:
 *   - строки ('...' и "...")
 *   - URL (://)
 */
function _jsToJson_strip_line_comments(string $js): string
{
    $out = '';
    $len = strlen($js);
    $i = 0;
    $inString = false;
    $stringChar = '';
    $escape = false;

    while ($i < $len) {
        $ch = $js[$i];

        if ($inString) {
            $out .= $ch;
            if ($escape) {
                $escape = false;
            } elseif ($ch === '\\') {
                $escape = true;
            } elseif ($ch === $stringChar) {
                $inString = false;
            }
            $i++;
            continue;
        }

        // Не в строке
        if ($ch === '"' || $ch === "'") {
            $inString = true;
            $stringChar = $ch;
            $out .= $ch;
            $i++;
            continue;
        }

        // Начало однострочного комментария //
        if ($ch === '/' && $i + 1 < $len && $js[$i + 1] === '/') {
            // Проверяем, что это не URL (://)
            // Смотрим назад: если перед // стоит :, то это URL
            $prevChar = ($i > 0) ? $js[$i - 1] : '';
            if ($prevChar === ':') {
                // URL — не трогаем
                $out .= '//';
                $i += 2;
                continue;
            }
            // Это комментарий — пропускаем до конца строки
            while ($i < $len && $js[$i] !== "\n" && $js[$i] !== "\r") {
                $i++;
            }
            continue;
        }

        $out .= $ch;
        $i++;
    }

    return $out;
}

}