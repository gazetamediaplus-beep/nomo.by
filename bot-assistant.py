# -*- coding: utf-8 -*-
"""
Telegram-ассистент подбора для nomo.by («Бренд Медиа плюс», г. Берёза).

Запуск:  python bot-assistant.py        (нужен только модуль requests)
Остановка: Ctrl+C

Что делает:
  1. Сначала выясняет, ЧТО нужно клиенту: печать/штамп, только клише,
     оснастка, подушка, краска или полиграфия (визитки и т.д.).
  2. Задаёт несколько уточняющих вопросов кнопками; принимает и
     свободный текст (разбор ключевых слов без ИИ).
  3. Выдаёт решение: размер клише, оснастку, цвет (чёрный/красный +15 BYN),
     цену, срок и список документов.
  4. Обязательно сообщает, что макет предварительный: эскиз по точным
     документам согласуем до изготовления.

Настройки — переменные окружения (или правьте значения в коде):
  TELEGRAM_BOT_TOKEN   обязательно, токен от @BotFather
  SITE_URL             страница ассистента на сайте
  SAMPLES_URL          адрес папки images/escizy на сайте

Позже можно включить ИИ-модель: в функции free_parse() добавить запрос
к DeepSeek/Qwen (как в веб-версии), сохранив этот разбор как запасной.
"""

import os
import re
import time

try:
    import requests
except ImportError:
    raise SystemExit("Установите requests:  pip install requests")

TOKEN = os.environ.get("TELEGRAM_BOT_TOKEN", "").strip()
SITE_URL = os.environ.get("SITE_URL", "https://nomo.by/assistant.html").strip()
API = "https://api.telegram.org/bot" + TOKEN

if not TOKEN:
    raise SystemExit("Задайте TELEGRAM_BOT_TOKEN (токен бота от @BotFather)")

PHONE = "+375 (29) 224-32-43"
VIBER = "viber://chat?number=%2B375292243243"
TG = "https://t.me/brendmedia"
EMAIL = "gazeta_media@mail.ru"
ADDRESS = "Берёза, ул. В. Ленина, 66, ТЦ «7Небо», оф. 334"

INK_SURCHARGE = 15
PRICES = {
    "seal": "от 85 BYN",
    "kopia": "от 40 BYN",
    "stamps": {"38×14 мм": "35 BYN", "47×18 мм": "40 BYN", "59×23 мм": "45 BYN",
               "60×40 мм": "72 BYN", "75×37 мм": "75 BYN"},
    "clishe": "от 25 BYN",
    "tooling": "от 20 BYN",
    "pad": "от 15 BYN",
    "ink": "от 15 BYN",
    "poly": {"card": "от 23 BYN", "flyer": "от 5 BYN", "booklet": "от 5 BYN",
             "photo": "от 0.50 BYN/шт", "print": "от 0.20 BYN/стр."},
}
PROCESS = [
    "Вы описываете задачу — бот определяет, что нужно: печать, штамп, клише, оснастка, краска или полиграфия.",
    "Вы приносите документы в офис или присылаете их сюда / на " + EMAIL + " (фото свидетельства, юридический адрес).",
    "Мы готовим эскиз по точным данным и показываем его на согласование и проверку.",
    "Только после согласования — изготовление, обычно 1 рабочий день.",
]
DISCLAIMER = ("Показанный макет и расчёт — предварительные. Точный эскиз подготовим по вашим документам "
              "и пришлём на согласование. Печать или штамп изготавливаем только после вашего согласия.")

SAMPLES = [
    ("org-round-40", "Круглая печать организации, Ø40 мм", "Ø40 мм", "seal"),
    ("org-round-45", "Круглая печать для длинного наименования", "Ø45 мм", "seal"),
    ("org-round-logo", "Круглая печать с логотипом в центре", "Ø40 мм", "seal"),
    ("ip-round-38", "Печать ИП, Ø38 мм", "Ø38 мм", "seal"),
    ("doctor-round-38", "Печать врача, Ø38 мм", "Ø38 мм", "doctor"),
    ("corner-60x40", "Угловой штамп с реквизитами", "60×40 мм", "corner"),
    ("corner-47x18", "Короткий штамп", "47×18 мм", "corner"),
    ("kopia-verna", "Штамп «Копия верна»", "38×14 мм", "kopia"),
    ("datter", "Штамп-датер", "47×18 мм", "datter"),
    ("facsimile", "Факсимиле подписи", "по образцу", "facsimile"),
    ("oval-55x35", "Овальный штамп / экслибрис", "55×35 мм", "oval"),
    ("triangle-45", "Треугольный штамп", "Ø45 мм", "triangle"),
]


def api_call(method, payload):
    try:
        return requests.post(API + "/" + method, json=payload, timeout=30).json()
    except Exception as e:  # noqa: BLE001
        print("API error:", method, e)
        return {}


def send(chat_id, text, keyboard=None, inline=None):
    payload = {"chat_id": chat_id, "text": text, "disable_web_page_preview": True}
    if keyboard:
        payload["reply_markup"] = {"keyboard": [[{"text": b}] for b in keyboard], "resize_keyboard": True}
    if inline:
        payload["reply_markup"] = {"inline_keyboard": inline}
    api_call("sendMessage", payload)


INTENTS = [
    ("Печать или штамп — изготовить", "make"),
    ("Только клише (резину)", "clishe"),
    ("Только новую оснастку", "tooling"),
    ("Подушку / восстановление", "pad"),
    ("Краску или заправку", "ink"),
    ("Визитки или полиграфию", "polygraphy"),
    ("Не знаю — помогите выбрать", "help"),
]
KINDS = [
    ("Печать (круглая)", "seal"), ("Штамп документов и реквизитов", "corner"),
    ("Штамп «Копия верна»", "kopia"), ("Штамп с датой (датер)", "datter"),
    ("Факсимиле подписи", "facsimile"), ("Печать врача", "doctor"),
    ("Треугольный штамп", "triangle"), ("Овальный / экслибрис", "oval"),
    ("Не знаю — подскажете?", "help"),
]
WHO = [("Организация (ООО, ОАО…)", "org"), ("Индивидуальный предприниматель", "ip"),
       ("Врач", "doctor"), ("Частное лицо", "person")]
PURPOSE = [("Договоры, счета, акты", "contracts"), ("Накладные и реквизиты", "invoices"),
           ("Заверение копий", "copies"), ("Приказы, письма, даты", "orders"),
           ("Рецепты и мед. документы", "prescriptions"), ("Для личных нужд", "personal")]
DATAWAYS = [("Напишу данные сейчас", "here"), ("Пришлю фото свидетельства", "photo"),
            ("Принесу документы в офис", "office"), ("Покажите образец эскиза", "sample")]
TOOLINGS = [("Автоматическая оснастка", "auto"), ("Премиум / металлическая", "premium"),
            ("Ручная деревянная (бюджет)", "wood")]
INKS = [("Синяя (входит в цену)", "blue"),
        ("Чёрная (+" + str(INK_SURCHARGE) + " BYN)", "black"),
        ("Красная (+" + str(INK_SURCHARGE) + " BYN)", "red")]
POLY = [("Визитки 90×50 мм", "card"), ("Листовки и флаеры", "flyer"),
        ("Буклеты, евробуклеты", "booklet"), ("Фото, фотомагниты", "photo"),
        ("Печать документов, копии", "print")]
URGENCY = [("Как можно скорее", "urgent"), ("Не срочно", "normal")]

MAKE = ("make", "help")
PARTS = ("clishe", "tooling", "pad", "ink")

# (ключ, вопрос, варианты, признак «можно пропустить», применимо к intents)
FLOW = [
    ("intent", "Что вам нужно? Выберите самое близкое — остальное подскажу.\nМожно написать и своими словами.", INTENTS, False, None),
    ("polyKind", "Какая полиграфия нужна?", POLY, False, ("polygraphy",)),
    ("kind", "Какое изделие делаем?\nЕсли не уверены — выберите «Не знаю», определим по назначению.", KINDS, False, MAKE + PARTS),
    ("forWho", "Для кого делаем?", WHO, False, MAKE + PARTS),
    ("purpose", "Для чего будете использовать?\nОт этого зависят размер клише, формат и оснастка.", PURPOSE, False, MAKE),
    ("dataWay", "Как удобнее передать точные данные для эскиза?\nМакет сейчас — предварительный: название и адрес внесём по документам и пришлём эскиз на согласование.", DATAWAYS, False, MAKE + PARTS),
    ("name", "Напишите название полностью — как оно должно стоять на печати.\nДля организации — как в уставе, для ИП и врача — ФИО.", None, False, MAKE),
    ("city", "Укажите населённый пункт — он ставится на круглой печати.", None, False, MAKE),
    ("unp", "УНП, если хотите видеть его на оттиске.\nНапишите «пропустить», если не нужно.", None, True, MAKE),
    ("tooling", "Какая оснастка удобнее?\nАвтоматическая — нажал и готово.", TOOLINGS, False, MAKE + ("clishe", "pad", "ink")),
    ("inkColor", "Цвет оттиска?\nСиний входит в цену, чёрный или красный — +" + str(INK_SURCHARGE) + " BYN.", INKS, False, MAKE + PARTS),
    ("urgency", "Насколько срочно?", URGENCY, False, None),
]

LABELS = {}
for group in (INTENTS, KINDS, WHO, PURPOSE, DATAWAYS, TOOLINGS, INKS, POLY, URGENCY):
    for label, value in group:
        LABELS[label] = value

CITIES = ["Берёза", "Белоозёрск", "Брест", "Кобрин", "Пружаны", "Ивацевичи", "Дрогичин",
          "Минск", "Слуцк", "Барановичи", "Пинск", "Гродно", "Гомель"]

KIND_LABELS = {"seal": "Круглая печать", "corner": "Угловой штамп", "kopia": "Штамп «Копия верна»",
               "datter": "Штамп-датер", "facsimile": "Факсимиле", "doctor": "Печать врача",
               "triangle": "Треугольный штамп", "oval": "Овальный штамп"}
INTENT_LABELS = {"make": "Изготовление печати или штампа", "clishe": "Клише (штемпельная резина)",
                 "tooling": "Новая оснастка", "pad": "Подушка / восстановление",
                 "ink": "Краска или заправка", "polygraphy": "Полиграфия", "help": "Подбор решения"}
POLY_LABELS = {"card": "Визитки 90×50 мм", "flyer": "Листовки и флаеры", "booklet": "Буклеты",
               "photo": "Печать фотографий", "print": "Печать документов и копии"}

sessions = {}


def next_step(ans):
    for key, q, opts, skip, applies in FLOW:
        if key in ans and ans[key] is not None:
            continue
        if applies and ans.get("intent") and ans["intent"] not in applies:
            continue
        if key == "forWho" and (ans.get("kind") == "doctor" or ans.get("intent") == "polygraphy"):
            continue
        if key in ("name", "city", "unp") and ans.get("dataWay") and ans["dataWay"] != "here":
            continue
        if key == "name" and ans.get("intent") == "polygraphy":
            continue
        if key == "city" and (ans.get("kind") == "facsimile" or ans.get("purpose") == "personal"):
            continue
        if key == "unp" and ans.get("forWho") not in ("org", "ip"):
            continue
        if key in ("tooling", "inkColor") and ans.get("intent") == "polygraphy":
            continue
        return (key, q, opts, skip, applies)
    return None


def infer_kind(ans):
    if ans.get("kind") and ans["kind"] != "help":
        return ans["kind"]
    p = ans.get("purpose")
    return {"copies": "kopia", "invoices": "corner", "orders": "datter",
            "prescriptions": "doctor", "personal": "oval"}.get(
        p, "doctor" if ans.get("forWho") == "doctor" else "oval" if ans.get("forWho") == "person" else "seal")


def tooling_text(ans, intent):
    if intent == "clishe":
        return "ваша оснастка (клише под неё)"
    if intent == "tooling":
        return "новая оснастка (клише переставим)"
    return {"premium": "премиум-оснастка (композит / металл)",
            "wood": "ручная деревянная оснастка"}.get(ans.get("tooling"),
                                                      "автоматическая пластиковая оснастка")


def ink_label(ans):
    return {"black": "чёрная", "red": "красная"}.get(ans.get("inkColor"), "синяя")


def has_color_surcharge(ans):
    return ans.get("inkColor") in ("black", "red")


def price_str(base, ans):
    return base + (" + " + str(INK_SURCHARGE) + " BYN за цвет" if has_color_surcharge(ans) else "")


def documents(ans, kind):
    who = ans.get("forWho")
    if kind == "facsimile":
        return ["Образец подписи в хорошем качестве (фото на белом листе)",
                "Документ о полномочиях подписанта", "Согласование эскиза"]
    if who == "ip":
        return ["Заявление", "Копия свидетельства о регистрации ИП", "Паспорт при получении"]
    if who == "doctor":
        return ["Заявление", "Документ о врачебной специальности", "Паспорт при получении"]
    if who == "person":
        return ["Заявление", "Текст и пожелания по оформлению", "Паспорт при получении"]
    if kind in ("corner", "kopia", "datter"):
        return ["Заявление с оттиском круглой печати организации",
                "Реквизиты для штампа (можно фото)", "Паспорт, представителю — доверенность"]
    return ["Заявление на изготовление печати",
            "Копия устава со штампом регистрации или свидетельства",
            "Паспорт, представителю — доверенность"]


def find_sample(kind):
    for sid, label, size, k in SAMPLES:
        if k == kind:
            return label, size
    return None, None


def build_solution(ans):
    intent = ans.get("intent", "make")
    name = (ans.get("name") or "").strip()
    city = (ans.get("city") or "").strip()
    unp = (ans.get("unp") or "").strip()
    out = ["Что подобрано: " + INTENT_LABELS.get(intent, intent)]

    if intent == "polygraphy":
        pk = ans.get("polyKind", "card")
        why = {
            "card": "Визитки 90×50 мм на бумаге от 300 г/м², одно- и двусторонние, можно с матовой ламинацией. Тираж от 24 шт.",
            "booklet": "Евробуклет в развёрнутом виде А6, А5 или А4, печать 4+4, один или два сгиба.",
            "photo": "6-цветная струйная печать на глянцевой бумаге 230 г/м² — подходит для альбомного хранения.",
            "print": "Печать документов и копий на лазере, ч/б и цвет, формат до А4.",
            "flyer": "Листовки и флаеры — печать 4+0 или 4+4, форматы А6–А4, бумага от 130 г/м².",
        }[pk]
        tl = {"card": "1–2 рабочих дня", "booklet": "2–3 рабочих дня",
              "photo": "10–20 минут", "print": "1–2 рабочих дня"}.get(pk, "1–2 рабочих дня")
        out += ["Изделие: " + POLY_LABELS[pk],
                "Цена: " + PRICES["poly"][pk] + " (без НДС, точно — по тиражу)",
                "Срок: " + tl + " после согласования макета",
                "Оплата: наличный и безналичный расчёт",
                "", why,
                "", "На сайте есть калькулятор — цена считается по формату, бумаге и тиражу.",
                "", "Нужно от вас:", "• Готовый макет (PDF/JPG) или описание, что разместить",
                "• Тираж, бумага и стороны печати"]
        return "\n".join(out)

    kind = infer_kind(ans)
    if intent in PARTS:
        base = PRICES[intent]
        label, size = find_sample(kind)
        out += ["Изделие: " + KIND_LABELS.get(kind, "Изделие") + " — " + {
            "clishe": "клише", "tooling": "оснастка", "pad": "подушка", "ink": "краска"}[intent]]
        if size:
            out.append("Под ваш размер: " + size + (" (образец: " + label + ")" if label else ""))
        out += ["Оснастка: " + tooling_text(ans, intent),
                "Цвет оттиска: " + ink_label(ans),
                "Цена: " + price_str(base, ans) + " (без НДС)",
                "Срок: " + ("20–40 минут в офисе" if intent in ("pad", "ink") else "обычно 1 рабочий день") + ", от согласования"]
        out += ["", "Пришлите фото оснастки и текущего оттиска — точно определим размер, крепление и тип краски."]
        if intent == "clishe":
            out.append("Если корпус целый, только клише заметно дешевле новой печати, а оснастка остаётся ваша.")
        if has_color_surcharge(ans):
            out.append("Чёрный или красный цвет: меняем краску и подушку, это +" + str(INK_SURCHARGE) + " BYN.")
    else:
        if kind in ("seal", "doctor"):
            size = "Ø38 мм" if kind == "doctor" or ans.get("forWho") == "ip" else ("Ø45 мм" if len(name) > 44 else "Ø40 мм")
            price = PRICES["seal"]
        elif kind == "corner":
            cnt = 2 + (1 if city else 0) + (1 if unp else 0)
            size = "60×40 мм" if cnt >= 4 else "47×18 мм"
            price = PRICES["stamps"][size]
        elif kind == "kopia":
            size, price = "38×14 мм", PRICES["kopia"]
        elif kind == "datter":
            size, price = "47×18 мм", PRICES["stamps"]["47×18 мм"]
        elif kind == "facsimile":
            size, price = "по образцу подписи", PRICES["kopia"]
        else:
            size, price = ("55×35 мм", PRICES["seal"]) if kind == "oval" else ("вписан в Ø45 мм", PRICES["seal"])
        label, _ = find_sample(kind)
        out += ["Изделие: " + KIND_LABELS.get(kind, "Печать или штамп"),
                "Размер клише: " + size,
                "Оснастка: " + tooling_text(ans, intent),
                "Цвет оттиска: " + ink_label(ans),
                "Цена: " + price_str(price, ans) + " (без НДС)",
                "Срок: " + ("обычно 1 рабочий день, стараемся и в день обращения"
                           if ans.get("urgency") == "urgent" else "обычно 1 рабочий день") + " — от согласования эскиза"]
        if label:
            out.append("Ближайший образец эскиза: " + label)
        why = []
        if kind == "seal" and ans.get("forWho") == "org":
            why.append("Круглая печать организации обязательна: полное наименование, организационно-правовая форма и местонахождение (город или район).")
        if kind == "seal" and ans.get("forWho") == "ip":
            out.append("", "⚠️ Для ИП печать по закону необязательна, но банки и контрагенты часто просят её для договоров и счетов.")
        if kind in ("seal", "doctor"):
            why.append("Диаметр подобран так, чтобы весь текст читался без мельчения.")
        if kind == "corner":
            why.append("Угловой штамп по форме не регламентирован — набор строк выбираете вы; на накладных и счетах реквизиты не нужно перепечатывать.")
        if kind == "kopia":
            why.append("Компактный штамп заверяет копию одним нажатием и не закрывает текст.")
        if kind == "datter":
            why.append("Датер сам набирает текущую дату.")
        if kind == "facsimile":
            out.append("", "⚠️ На договорах и финансовых документах, где нужна собственноручная подпись, факсимиле рискованно — документ могут оспорить.")
        if why:
            out.append("")
            out += ["• " + w for w in why]
    if ans.get("dataWay") in ("photo", "office", "sample"):
        out.append("", "Точные наименование и адрес внесём сами по документам — сейчас показан образец компоновки.")
    out += ["", "Нужно для заказа:"] + ["• " + d for d in documents(ans, kind)]
    out += ["", "Как пройдёт заказ:"] + ["%d. %s" % (i + 1, p) for i, p in enumerate(PROCESS)]
    out += ["", "⚠️ " + DISCLAIMER]
    out += ["", "Фото свидетельства и адрес можно прислать сюда, на " + EMAIL + " или в Telegram.",
            "Офис: " + ADDRESS + " · тел. " + PHONE]
    return "\n".join(out)


def free_parse(text):
    t = text.lower()
    out, heard = {}, []

    def has(r):
        return re.search(r, t) is not None

    if has(r"визитк|листовк|флаер|буклет|брошюр|фотограф|магнит|наклейк|распечата|копии документ"):
        out["intent"] = "polygraphy"
        out["polyKind"] = "card" if has(r"визитк") else "flyer" if has(r"листовк|флаер") else \
            "booklet" if has(r"буклет|брошюр") else "photo" if has(r"фото|магнит") else "print"
        heard.append("полиграфию")
    elif has(r"только клише|лишь клише|одно клише|резин|штемпельн|новое клише"):
        out["intent"] = "clishe"; heard.append("только клише")
    elif has(r"только оснастк|новая оснастк|лишь оснастк|корпус|переставить"):
        out["intent"] = "tooling"; heard.append("только оснастку")
    elif has(r"подушк"):
        out["intent"] = "pad"; heard.append("подушку")
    elif has(r"краск|заправ|чернил"):
        out["intent"] = "ink"; heard.append("краску или заправку")
    elif has(r"печать|штамп|клише|оснастк|экслибрис|факсимиле|датер"):
        out["intent"] = "make"; heard.append("изготовление печати или штампа")

    if has(r"копия верна|завер.*копи"):
        out["kind"] = "kopia"
    elif has(r"факсимиле|моя подпись"):
        out["kind"] = "facsimile"
    elif has(r"датер|штамп.*дат"):
        out["kind"] = "datter"
    elif has(r"треугольн"):
        out["kind"] = "triangle"
    elif has(r"овал|экслибрис|библиотек"):
        out["kind"] = "oval"
    elif has(r"углов|прямоугольн|накладных|реквизиты"):
        out["kind"] = "corner"
    elif has(r"врач|специальност|рецепт"):
        out["kind"] = "doctor"; out["forWho"] = "doctor"
    elif has(r"кругл") or re.search(r"(?:^|\s)печать(?:\s|,|\.|$)", t):
        out["kind"] = "seal"

    if "forWho" not in out:
        if re.search(r"(^|\s)ип([\s,.;:]|$)", t) or has(r"индивидуальн"):
            out["forWho"] = "ip"; heard.append("вы ИП")
        elif re.search(r"(^|[^а-яё])(ооо|оао|зао|чтуп|чуп|суз)([^а-яё]|$)", t):
            out["forWho"] = "org"; heard.append("вы организация")
        elif has(r"для себя|частное лицо"):
            out["forWho"] = "person"

    if has(r"договор|сч[её]т|акт|банк|тендер"):
        out["purpose"] = "contracts"; heard.append("для договоров и счетов")
    elif has(r"накладн|реквизит"):
        out["purpose"] = "invoices"
    elif has(r"копи|архив"):
        out["purpose"] = "copies"
    elif has(r"приказ|писем|входящ|дат"):
        out["purpose"] = "orders"
    elif has(r"рецепт|медицин|пациент"):
        out["purpose"] = "prescriptions"
    elif has(r"книг|подарок|себе|личн"):
        out["purpose"] = "personal"

    if has(r"пришлю фото|фото свидет|скину фото|вышлю фото"):
        out["dataWay"] = "photo"; heard.append("фото документов")
    elif has(r"принесу|подъеду|заеду|в офис|приду"):
        out["dataWay"] = "office"
    elif has(r"покажите пример|покажите образец|просто образец|данные потом"):
        out["dataWay"] = "sample"; heard.append("образец эскиза")

    if has(r"деревян|бюджет|эконом|подешев"):
        out["tooling"] = "wood"
    elif has(r"металл|премиум"):
        out["tooling"] = "premium"
    elif has(r"автомат"):
        out["tooling"] = "auto"

    if re.search(r"черн(ый|ое|ую)", t):
        out["inkColor"] = "black"; heard.append("чёрный (+" + str(INK_SURCHARGE) + " BYN)")
    elif re.search(r"красн(ый|ое|ую)", t):
        out["inkColor"] = "red"; heard.append("красный (+" + str(INK_SURCHARGE) + " BYN)")
    elif re.search(r"син(ий|яя|им)", t):
        out["inkColor"] = "blue"

    if has(r"срочно|сегодня|завтра|как можно скорее"):
        out["urgency"] = "urgent"; heard.append("срочно")

    m = re.search(r"\b(\d{9})\b", text)
    if m:
        out["unp"] = m.group(1); heard.append("УНП " + m.group(1))

    for c in CITIES:
        if c.lower() in t:
            out["city"] = c; heard.append("город " + c); break

    q = re.search(r"[«\"]([^«\"]{3,80})[\"»]", text)
    if q:
        out["name"] = q.group(1).strip()
        out["dataWay"] = out.get("dataWay", "here")
        heard.append("название «%s»" % out["name"])
    else:
        m2 = re.search(r"(ООО|ОАО|ЗАО|ЧУП|ЧТУП|ИП)\s*[«\"]?([А-ЯЁ][а-яё]+[^,.;\n]{1,40})", text)
        if m2:
            out["name"] = m2.group(1) + " «" + m2.group(2).replace("»", "").strip() + "»"
            out["forWho"] = out.get("forWho", "ip" if m2.group(1) == "ИП" else "org")
    return out, heard


def ask(chat_id, ans):
    step = next_step(ans)
    if step is None:
        send(
            chat_id,
            build_solution(ans),
            inline=[[{"text": "Открыть подбор с макетами на сайте", "url": SITE_URL}],
                    [{"text": "Написать в Viber", "url": VIBER},
                     {"text": "Начать заново", "callback_data": "restart"}]],
        )
        return
    key, q, opts, _skip, _ap = step
    send(chat_id, q, keyboard=[o[0] for o in opts] if opts else None)


def handle(chat_id, text):
    if text.startswith("/start") or text.startswith("/restart"):
        sessions[chat_id] = {}
        send(chat_id, GREETING)
        ask(chat_id, {})
        return
    if text.startswith("/help"):
        send(chat_id, "Бот определяет, что вам нужно (печать, штамп, клише, оснастка, подушка, краска, полиграфия), "
                      "и подбирает размер, оснастку, цвет, цену и срок.\n\n"
                      "Отвечайте кнопками или свободным текстом. Можно спросить: «Обязательна ли печать для ИП?», "
                      "«Сколько стоит чёрная краска?».\n\n/samples — образцы эскизов, /start — заново.")
        return
    if text.startswith("/samples"):
        send(chat_id, "Образцы эскизов (папка images/escizy на сайте):\n\n" +
                      "\n".join("%d. %s — %s" % (i + 1, s[1], s[2]) for i, s in enumerate(SAMPLES)) +
                      "\n\nЭто примеры компоновки. Точные данные внесём по вашим документам и согласуем эскиз до изготовления.")
        return

    ans = sessions.setdefault(chat_id, {})
    step = next_step(ans)

    if step is not None and step[2] and text in LABELS:
        ans[step[0]] = LABELS[text]
        ask(chat_id, ans)
        return

    if step is not None and not step[2]:
        ans[step[0]] = " " if (step[3] and "пропуст" in text.lower()) else text.strip()
        ask(chat_id, ans)
        return

    parsed, heard = free_parse(text)
    ans.update(parsed)
    if heard:
        send(chat_id, "Понял: " + ", ".join(heard) + ".")
    ask(chat_id, ans)


GREETING = (
    "Здравствуйте! Я ассистент «Бренд Медиа плюс» по подбору печатей, штампов и оснастки.\n\n"
    "Сначала выясню, что именно нужно: изготовить печать или штамп, только клише, новую оснастку, "
    "подушку, краску — или визитки и полиграфию.\n\n"
    "Отвечайте кнопками или пишите своими словами. В конце покажу предварительный макет, ближайший "
    "образец эскиза, цену и срок.\n\nКоманды: /start — заново, /samples — образцы, /help — справка."
)


def main():
    print("Бот-ассистент подбора запущен. Остановка: Ctrl+C")
    offset = 0
    while True:
        try:
            data = requests.get(API + "/getUpdates",
                                params={"offset": offset, "timeout": 30}, timeout=40).json()
        except Exception as e:  # noqa: BLE001
            print("getUpdates error:", e)
            time.sleep(3)
            continue
        for upd in data.get("result", []):
            offset = upd["update_id"] + 1
            msg = upd.get("message") or {}
            chat = (msg.get("chat") or {}).get("id")
            text = (msg.get("text") or "").strip()
            if chat is not None and text:
                try:
                    handle(chat, text)
                except Exception as e:  # noqa: BLE001
                    print("handle error:", e)
                    send(chat, "Что-то пошло не так. Позвоните: " + PHONE)


if __name__ == "__main__":
    main()
