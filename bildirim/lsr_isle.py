# LSR "Акт-предписание" PDF'ini okur: sayfa görüntüleri + tablo sütunları (нарушение / мероприятие / срок).
# Kullanım: python3 lsr_isle.py <pdf> <çıktı_klasörü> <dosya_adı>   → stdout'a JSON yazar (içerik loglanmaz, sadece JSON)
import sys, os, re, io, csv, json, subprocess, glob
import numpy as np
from PIL import Image

pdf, out, ad = sys.argv[1], sys.argv[2], sys.argv[3]
os.makedirs(out, exist_ok=True)
subprocess.run(["pdftoppm", "-r", "150", "-l", "8", "-jpeg", pdf, out + "/p"], check=True, capture_output=True)
pages = sorted(glob.glob(out + "/p*.jpg"))

def vlines(a):
    d = a < 150; H, W = a.shape
    cs = d.sum(axis=0); idx = np.where(cs > H * 0.08)[0]; vs = []
    for x in idx:
        if vs and x - vs[-1][-1] <= 8: vs[-1].append(x)
        else: vs.append([x])
    return [int(g[int(np.argmax(cs[g]))]) for g in vs]

def near(vs, x, t=45):
    c = [v for v in vs if abs(v - x) <= t]
    return min(c, key=lambda v: abs(v - x)) if c else None

def words(path):
    o = subprocess.run(["tesseract", path, "-", "-l", "rus", "--psm", "3", "tsv"], capture_output=True, text=True).stdout
    rows = list(csv.DictReader(io.StringIO(o), delimiter="\t", quoting=csv.QUOTE_NONE))
    return [r for r in rows if r.get("text") and r["text"].strip() and float(r["conf"] or -1) >= 0]

def col_text(ws, x0, x1, y0, y1):
    sel = [w for w in ws if x0 - 5 <= int(w["left"]) and int(w["left"]) + int(w["width"]) <= x1 + 15 and y0 <= int(w["top"]) < y1]
    lines = {}
    for w in sel: lines.setdefault((w["block_num"], w["par_num"], w["line_num"]), []).append(w)
    L = sorted(lines.values(), key=lambda l: int(l[0]["top"]))
    return "\n".join(" ".join(x["text"] for x in sorted(l, key=lambda x: int(x["left"]))) for l in L)

cols = {"nar": [], "mer": [], "srok": []}
full = []
for k, p in enumerate(pages[:3]):
    a = np.array(Image.open(p).convert("L")); H, W = a.shape
    vs = vlines(a)
    xs = [near(vs, r * W) or int(r * W) for r in (0.159, 0.604, 0.813, 0.966)]
    ws = words(p)
    full.append(" ".join(w["text"] for w in ws))
    if k == 0:
        hdr = [w for w in ws if w["text"].startswith("Мероприят")]
        if not hdr: break
        hy = int(hdr[0]["top"])
        three = [w for w in ws if w["text"].strip() == "3" and xs[1] < int(w["left"]) < xs[2] and int(w["top"]) > hy]
        y0 = int(three[0]["top"]) + int(three[0]["height"]) + 4 if three else hy + 190
    else:
        if not any(abs(v - xs[1]) < 45 for v in vs): break
        y0 = 0
    stop = [w for w in ws if re.match(r"^(\*Обязательн|Предписание|Подпись)", w["text"]) and int(w["top"]) > y0 + 30 and int(w["left"]) < xs[1]]
    y1 = min([int(w["top"]) for w in stop]) if stop else 10 ** 9
    cols["nar"].append(col_text(ws, xs[0], xs[1], y0, y1))
    cols["mer"].append(col_text(ws, xs[1], xs[2], y0, y1))
    cols["srok"].append(col_text(ws, xs[2], xs[3], y0, y1))

def clean(t):
    ls = [l.strip(" |") for l in t.split("\n")]
    ls = [l for l in ls if len(re.sub(r"[^А-Яа-яЁё]", "", l)) >= 3]
    t = " ".join(ls)
    t = re.sub(r"\s+", " ", t).strip()
    return re.sub(r"\s+([,.;:])", r"\1", t)

nar = clean("\n".join(cols["nar"]))
merraw = clean("\n".join(cols["mer"]))
V = r"(Выполни|Устрани|Произве|Предостав|Обеспеч|Убра|Установ|Демонтир|Восстанов|Привест|Организ|Провест|Замени|Очист|Разработ|Согласов|Исключ|Зачист|Огрунт|Заделат|Переделат|Смонтир|Принять|Не допуска|Запрет|Прекратить|Вывез|Нанести|Уложить|Укрыть|Выровнять|Закрепить|Внести|Оформить|Предъявить|Усилить|Вести|Соблюдать|Удалить)"
m = re.search(V, merraw)
onlem = merraw[m.start():] if m else ""
norm_txt = merraw[: m.start()] if m else merraw
onlem = re.split(r"каждый выявленный|\(подпись|ФИО", onlem)[0].strip()

# normlar
NAMES = {"СП 70.13330.2012": "«Несущие и ограждающие конструкции»", "СП 48.13330.2019": "«Организация строительства»", "СП 63.13330.2018": "«Бетонные и железобетонные конструкции»",
         "СП 71.13330.2017": "«Изоляционные и отделочные покрытия»", "СП 17.13330.2017": "«Кровли»", "СП 76.13330.2016": "«Электротехнические устройства»",
         "СП 73.13330.2016": "«Внутренние санитарно-технические системы зданий»", "СП 60.13330.2020": "«Отопление, вентиляция и кондиционирование воздуха»",
         "СП 30.13330.2020": "«Внутренний водопровод и канализация зданий»", "СП 15.13330.2020": "«Каменные и армокаменные конструкции»",
         "СНиП 12-03-2001": "«Безопасность труда в строительстве. Часть 1»", "СНиП 12-04-2002": "«Безопасность труда в строительстве. Часть 2»"}
alltxt = " ".join(full) + " " + norm_txt
nr = []
for mm in re.finditer(r"(СП|ГОСТ\s?Р?|СНиП)\s*(\d{1,3}(?:[.\-]\d{1,6}){1,3})", alltxt.replace("С11", "СП")):
    k = re.sub(r"\s+", " ", mm.group(1)).strip() + " " + mm.group(2)
    if k.startswith("СП") and not re.match(r"СП \d+\.\d{5}\.\d{4}$", k): continue
    if k not in nr: nr.append(k)
if re.search(r"883\s?н", alltxt): nr.append("Приказ Минтруда № 883н")
normatif = "\n".join(f"{i + 1}. {x}" + (f" {NAMES[x]}" if x in NAMES else "") for i, x in enumerate(nr[:6]))

# numara / tarih: önce dosya adından, sonra metinden
src = ad + " " + " ".join(full[:1])
mm = re.search(r"№\s*([0-9A-Za-zА-Яа-я./\-]+)\s+от\s+(\d{1,2})\.(\d{1,2})\.(\d{4})", src)
dis_no = mm.group(1).strip(".") if mm else ""
dis_tarih = f"{mm.group(4)}-{int(mm.group(3)):02d}-{int(mm.group(2)):02d}" if mm else ""
sr = re.findall(r"(\d{1,2})\.(\d{1,2})\.(\d{2,4})", "\n".join(cols["srok"]))
termin = ""
if sr:
    d, mo, y = sr[-1]; y = ("20" + y) if len(y) == 2 else y
    termin = f"{y}-{int(mo):02d}-{int(d):02d}"

print(json.dumps({"disNo": dis_no, "disTarih": dis_tarih, "termin": termin or dis_tarih, "aciklama": nar, "onlem": onlem,
                  "normatif": normatif, "pages": pages}, ensure_ascii=False))
